import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    addDoc,
    limit,
    onSnapshot,
    orderBy,
    query,
    runTransaction,
    serverTimestamp,
    setDoc,
    Timestamp,
    updateDoc,
    where
} from "firebase/firestore";
import { db } from "@/lib/firebase";

export interface Classroom {
    id: string;
    title: string;
    ownerId: string;
    ownerName: string;
    joinCode: string;
}

export interface ClassroomMember {
    id: string;
    classId: string;
    userId: string;
    displayName: string;
    email?: string;
    joinedAt?: Timestamp;
}

export interface ClassroomPresence {
    id: string;
    classId: string;
    userId: string;
    displayName: string;
    activityType: "quiz" | "practice" | "voice" | "app";
    activityTitle: string | null;
    quizId: string | null;
    quizTitle: string | null;
    isActive: boolean;
    lastActive?: Timestamp;
    mascotStyle?: "lustio" | "anonymous";
    equippedMascotCostume?: "crown" | "scarf" | "wizard" | "ninja" | null;
}

export interface PresenceActivity {
    activityType: ClassroomPresence["activityType"];
    activityTitle: string | null;
    quizId: string | null;
    quizTitle: string | null;
}

export interface ClassAssignment {
    id: string;
    classId: string;
    ownerId: string;
    quizId: string;
    quizTitle: string;
    title: string;
    dueAt: Timestamp | null;
    createdAt?: Timestamp;
}

export interface AssignmentSubmission {
    id: string;
    assignmentId: string;
    classId: string;
    quizId: string;
    userId: string;
    userName: string;
    score: number;
    totalQuestions: number;
    timeTakenMs: number;
    submittedAt?: Timestamp;
}

export interface StudySession {
    id: string;
    classId: string;
    ownerId: string;
    ownerName: string;
    roomType?: "quiz" | "voice";
    roomTitle?: string;
    quizId: string | null;
    quizTitle: string | null;
    shareAccess: "link";
    status: "active" | "ended";
    currentQuestionIndex: number;
    answerRevealed: boolean;
    answererUserId?: string | null;
    answererName?: string | null;
    currentAnswer?: string | string[] | null;
    createdAt?: Timestamp;
    updatedAt?: Timestamp;
    expiresAt?: Timestamp;
}

export interface StudyParticipant {
    id: string;
    userId: string;
    userName: string;
    lastActive?: Timestamp;
}

export type StudySessionUpdate = Partial<Pick<
    StudySession,
    "currentQuestionIndex" | "answerRevealed" | "status" | "answererUserId" | "answererName" | "currentAnswer"
>>;

export interface StudyMessage {
    id: string;
    userId: string;
    userName: string;
    text: string;
    createdAt?: Timestamp;
}

export async function createClassroom(ownerId: string, ownerName: string, title: string): Promise<Classroom> {
    for (let attempt = 0; attempt < 5; attempt++) {
        const codeAlphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
        const codeBytes = crypto.getRandomValues(new Uint8Array(8));
        const joinCode = Array.from(codeBytes, byte => codeAlphabet[byte % codeAlphabet.length]).join("");
        const classroomRef = doc(collection(db, "classrooms"));
        const inviteRef = doc(db, "classroom_invites", joinCode);
        const created = await runTransaction(db, async transaction => {
            const inviteSnapshot = await transaction.get(inviteRef);
            if (inviteSnapshot.exists()) return false;

            transaction.set(classroomRef, {
                title: title.trim(),
                ownerId,
                ownerName,
                joinCode,
                createdAt: serverTimestamp()
            });
            transaction.set(inviteRef, {
                classroomId: classroomRef.id,
                ownerId,
                createdAt: serverTimestamp()
            });
            return true;
        });
        if (created) {
            if (typeof window !== "undefined") window.dispatchEvent(new Event("classroom-memberships-changed"));
            return { id: classroomRef.id, title: title.trim(), ownerId, ownerName, joinCode };
        }
    }
    throw new Error("Could not allocate a unique class join code.");
}

export async function joinClassroom(joinCode: string, user: { uid: string; displayName: string; email?: string | null }): Promise<void> {
    const normalizedCode = joinCode.trim().toUpperCase();
    const inviteSnapshot = await getDoc(doc(db, "classroom_invites", normalizedCode));
    if (!inviteSnapshot.exists()) throw new Error("Invalid class join code.");

    const classroomId = inviteSnapshot.data().classroomId as string;
    const membershipRef = doc(db, "classroom_memberships", `${classroomId}_${user.uid}`);
    const membershipSnapshot = await getDoc(membershipRef);
    if (membershipSnapshot.exists()) return;

    await setDoc(membershipRef, {
        classId: classroomId,
        userId: user.uid,
        displayName: user.displayName,
        joinCode: normalizedCode,
        joinedAt: serverTimestamp()
    });
    if (typeof window !== "undefined") window.dispatchEvent(new Event("classroom-memberships-changed"));
}

export async function getMyClassrooms(userId: string): Promise<Classroom[]> {
    const [ownedSnapshot, membershipSnapshot] = await Promise.all([
        getDocs(query(collection(db, "classrooms"), where("ownerId", "==", userId))),
        getDocs(query(collection(db, "classroom_memberships"), where("userId", "==", userId)))
    ]);

    const classrooms = new Map<string, Classroom>();
    ownedSnapshot.docs.forEach(snapshot => classrooms.set(snapshot.id, { id: snapshot.id, ...snapshot.data() } as Classroom));
    const membershipClassIds = membershipSnapshot.docs
        .map(snapshot => snapshot.data().classId as string)
        .filter(classId => !classrooms.has(classId));
    const joined = await Promise.all(membershipClassIds.map(async classId => {
        const snapshot = await getDoc(doc(db, "classrooms", classId));
        return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } as Classroom : null;
    }));
    joined.forEach(classroom => {
        if (classroom) classrooms.set(classroom.id, classroom);
    });
    return Array.from(classrooms.values()).sort((a, b) => a.title.localeCompare(b.title));
}

export async function getClassroomMembers(classId: string): Promise<ClassroomMember[]> {
    const snapshot = await getDocs(query(collection(db, "classroom_memberships"), where("classId", "==", classId)));
    return snapshot.docs.map(item => ({ id: item.id, ...item.data() } as ClassroomMember));
}

export function subscribeToClassroomMembers(
    classId: string,
    onChange: (members: ClassroomMember[]) => void,
    onError: (error: Error) => void
) {
    return onSnapshot(
        query(collection(db, "classroom_memberships"), where("classId", "==", classId)),
        snapshot => onChange(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as ClassroomMember))),
        onError
    );
}

export function subscribeToClassroomMembership(
    classId: string,
    userId: string,
    onChange: (isMember: boolean) => void,
    onError: (error: Error) => void
) {
    return onSnapshot(doc(db, "classroom_memberships", `${classId}_${userId}`), snapshot => {
        onChange(snapshot.exists());
    }, onError);
}

export async function removeClassroomMember(classId: string, userId: string): Promise<void> {
    const presenceSnapshot = await getDocs(query(
        collection(db, "classroom_presence"),
        where("classId", "==", classId)
    ));
    const memberPresence = presenceSnapshot.docs.find(item => item.data().userId === userId);
    if (memberPresence) await deleteDoc(memberPresence.ref);
    await deleteDoc(doc(db, "classroom_memberships", `${classId}_${userId}`));
}

export async function leaveClassroom(classId: string, userId: string): Promise<void> {
    await removeClassroomMember(classId, userId);
    if (typeof window !== "undefined") window.dispatchEvent(new Event("classroom-memberships-changed"));
}

export async function updateClassroomPresence(
    classId: string,
    userId: string,
    displayName: string,
    activity: PresenceActivity,
    isActive = true,
    profile?: {
        mascotStyle?: "lustio" | "anonymous";
        equippedMascotCostume?: "crown" | "scarf" | "wizard" | "ninja" | null;
    }
): Promise<void> {
    await setDoc(doc(db, "classroom_presence", `${classId}_${userId}`), {
        classId,
        userId,
        displayName,
        ...activity,
        ...(profile?.mascotStyle ? { mascotStyle: profile.mascotStyle } : {}),
        ...(profile?.equippedMascotCostume ? { equippedMascotCostume: profile.equippedMascotCostume } : {}),
        isActive,
        lastActive: serverTimestamp()
    }, { merge: true });
}

export function subscribeToClassroomPresence(
    classId: string,
    onChange: (presence: ClassroomPresence[]) => void,
    onError: (error: Error) => void
) {
    return onSnapshot(
        query(collection(db, "classroom_presence"), where("classId", "==", classId)),
        snapshot => onChange(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as ClassroomPresence))),
        onError
    );
}

export async function getClassAssignments(classId: string): Promise<ClassAssignment[]> {
    const snapshot = await getDocs(query(collection(db, "class_assignments"), where("classId", "==", classId)));
    return snapshot.docs
        .map(item => ({ id: item.id, ...item.data() } as ClassAssignment))
        .sort((a, b) => toMillis(a.dueAt) - toMillis(b.dueAt));
}

export async function createQuizStudyRoom(
    classroom: Classroom,
    quiz: { id: string; title: string },
    ownerName: string
): Promise<StudySession> {
    if (!quiz.id) throw new Error("Invalid study session details.");
    const sessionRef = doc(collection(db, "classroom_study_sessions"));
    const session: Omit<StudySession, "id"> = {
        classId: classroom.id,
        ownerId: classroom.ownerId,
        ownerName,
        roomType: "quiz",
        roomTitle: quiz.title,
        quizId: quiz.id,
        quizTitle: quiz.title,
        shareAccess: "link",
        status: "active",
        currentQuestionIndex: 0,
        answerRevealed: false,
        answererUserId: null,
        answererName: null,
        currentAnswer: null
    };
    await setDoc(sessionRef, { ...session, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    return { id: sessionRef.id, ...session };
}

export async function createVoiceStudyRoom(
    classroom: Classroom,
    ownerName: string
): Promise<StudySession> {
    const sessionRef = doc(collection(db, "classroom_study_sessions"));
    const expiresAt = Timestamp.fromMillis(Date.now() + 30 * 60 * 1000);
    const session: Omit<StudySession, "id"> = {
        classId: classroom.id,
        ownerId: classroom.ownerId,
        ownerName,
        roomType: "voice",
        roomTitle: `Voice chat - ${classroom.title}`,
        quizId: null,
        quizTitle: null,
        shareAccess: "link",
        status: "active",
        currentQuestionIndex: 0,
        answerRevealed: false,
        answererUserId: null,
        answererName: null,
        currentAnswer: null,
        expiresAt
    };
    await setDoc(sessionRef, { ...session, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    return { id: sessionRef.id, ...session };
}

export async function getClassStudySessions(classId: string): Promise<StudySession[]> {
    const snapshot = await getDocs(query(
        collection(db, "classroom_study_sessions"),
        where("classId", "==", classId)
    ));
    return snapshot.docs
        .map(item => ({ id: item.id, ...item.data() } as StudySession))
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
}

export function subscribeToClassStudySessions(
    classId: string,
    onChange: (sessions: StudySession[]) => void,
    onError: (error: Error) => void
) {
    return onSnapshot(
        query(collection(db, "classroom_study_sessions"), where("classId", "==", classId)),
        snapshot => onChange(
            snapshot.docs
                .map(item => ({ id: item.id, ...item.data() } as StudySession))
                .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
        ),
        onError
    );
}

export function subscribeToStudySession(
    sessionId: string,
    onChange: (session: StudySession | null) => void,
    onError: (error: Error) => void
) {
    return onSnapshot(doc(db, "classroom_study_sessions", sessionId), snapshot => {
        onChange(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } as StudySession : null);
    }, onError);
}

export async function getStudySessionById(sessionId: string): Promise<StudySession | null> {
    const snapshot = await getDoc(doc(db, "classroom_study_sessions", sessionId));
    return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } as StudySession : null;
}

export async function updateStudySession(
    sessionId: string,
    updates: StudySessionUpdate
): Promise<void> {
    await updateDoc(doc(db, "classroom_study_sessions", sessionId), {
        ...updates,
        updatedAt: serverTimestamp()
    });
}

export function subscribeToStudyParticipants(
    sessionId: string,
    onChange: (participants: StudyParticipant[]) => void,
    onError: (error: Error) => void
) {
    return onSnapshot(
        collection(db, "classroom_study_sessions", sessionId, "participants"),
        snapshot => onChange(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as StudyParticipant))),
        onError
    );
}

export async function updateStudyParticipantPresence(
    sessionId: string,
    userId: string,
    userName: string
): Promise<void> {
    await setDoc(doc(db, "classroom_study_sessions", sessionId, "participants", userId), {
        userId,
        userName,
        lastActive: serverTimestamp()
    }, { merge: true });
}

export async function submitStudyAnswer(
    sessionId: string,
    answer: string | string[]
): Promise<void> {
    await updateDoc(doc(db, "classroom_study_sessions", sessionId), {
        currentAnswer: answer,
        updatedAt: serverTimestamp()
    });
}

export function subscribeToStudyMessages(
    sessionId: string,
    onChange: (messages: StudyMessage[]) => void,
    onError: (error: Error) => void
) {
    const messagesQuery = query(
        collection(db, "classroom_study_sessions", sessionId, "messages"),
        orderBy("createdAt", "desc"),
        limit(100)
    );
    return onSnapshot(messagesQuery, snapshot => {
        onChange(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as StudyMessage)).reverse());
    }, onError);
}

export async function sendStudyMessage(
    sessionId: string,
    userId: string,
    userName: string,
    text: string
): Promise<void> {
    const normalizedText = text.trim();
    if (!normalizedText || normalizedText.length > 1000) throw new Error("Message must be between 1 and 1000 characters.");
    await addDoc(collection(db, "classroom_study_sessions", sessionId, "messages"), {
        userId,
        userName,
        text: normalizedText,
        createdAt: serverTimestamp()
    });
}

export function isVoiceSessionExpired(session: StudySession, now = Date.now()): boolean {
    if (session.roomType !== "voice" || session.status !== "active") return false;
    return !!session.expiresAt && session.expiresAt.toMillis() <= now;
}

export async function createClassAssignment(
    classroom: Classroom,
    quiz: { id: string; title: string },
    title: string,
    dueDate: string
): Promise<void> {
    const parsedDueDate = dueDate ? new Date(dueDate) : null;
    if (parsedDueDate && (Number.isNaN(parsedDueDate.getTime()) || parsedDueDate.getTime() <= Date.now())) {
        throw new Error("Due date must be in the future.");
    }
    const assignmentRef = doc(collection(db, "class_assignments"));
    await setDoc(assignmentRef, {
        classId: classroom.id,
        ownerId: classroom.ownerId,
        quizId: quiz.id,
        quizTitle: quiz.title,
        title: title.trim() || quiz.title,
        dueAt: parsedDueDate ? Timestamp.fromDate(parsedDueDate) : null,
        createdAt: serverTimestamp()
    });
}

export async function getAssignmentSubmissions(assignmentId: string, classId: string, userId?: string): Promise<AssignmentSubmission[]> {
    const constraints = [
        where("assignmentId", "==", assignmentId),
        where("classId", "==", classId)
    ];
    if (userId) constraints.push(where("userId", "==", userId));
    const snapshot = await getDocs(query(collection(db, "class_assignment_submissions"), ...constraints));
    return snapshot.docs.map(item => ({ id: item.id, ...item.data() } as AssignmentSubmission));
}

export async function submitClassAssignment(
    submission: Omit<AssignmentSubmission, "id" | "submittedAt" | "classId">
): Promise<void> {
    const assignmentSnapshot = await getDoc(doc(db, "class_assignments", submission.assignmentId));
    if (!assignmentSnapshot.exists()) throw new Error("Assignment does not exist.");
    const classId = assignmentSnapshot.data().classId as string;
    const submissionId = `${submission.assignmentId}_${submission.userId}`;
    await setDoc(doc(db, "class_assignment_submissions", submissionId), {
        ...submission,
        classId,
        submittedAt: serverTimestamp()
    });
}

function toMillis(value: Timestamp | null | undefined): number {
    if (!value) return Number.MAX_SAFE_INTEGER;
    return value.toMillis();
}
