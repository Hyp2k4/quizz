import {
    collection,
    doc,
    getDoc,
    getDocs,
    query,
    runTransaction,
    serverTimestamp,
    setDoc,
    Timestamp,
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
        if (created) return { id: classroomRef.id, title: title.trim(), ownerId, ownerName, joinCode };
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

export async function getClassAssignments(classId: string): Promise<ClassAssignment[]> {
    const snapshot = await getDocs(query(collection(db, "class_assignments"), where("classId", "==", classId)));
    return snapshot.docs
        .map(item => ({ id: item.id, ...item.data() } as ClassAssignment))
        .sort((a, b) => toMillis(a.dueAt) - toMillis(b.dueAt));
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
