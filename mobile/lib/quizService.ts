import {
    addDoc,
    collection,
    getDoc,
    getDocs,
    limit,
    orderBy,
    query,
    serverTimestamp,
    doc,
    where,
} from "firebase/firestore";
import { db } from "./firebase";

export interface MobileQuestion {
    id: string;
    text: string;
    options: string[];
    correctAnswerIndex?: number;
    explanation?: string;
}

export interface MobileQuiz {
    id: string;
    title: string;
    description?: string;
    subject?: string;
    authorName?: string;
    userId?: string;
    visibility?: "public" | "private";
    accessCode?: string;
    views?: number;
    questions: MobileQuestion[];
}

export interface MobileQuizResult {
    id: string;
    quizId: string;
    quizTitle?: string;
    subject?: string;
    userId?: string;
    userName: string;
    score: number;
    totalQuestions: number;
    timeTakenMs: number;
    wrongQuestions?: MobileQuestion[];
    createdAt?: unknown;
}

export interface MobileClassroom {
    id: string;
    name: string;
    description?: string;
    joinCode: string;
    ownerId: string;
    ownerName?: string;
}

export async function fetchPublicQuizzes(): Promise<MobileQuiz[]> {
    const q = query(collection(db, "quizzes"), where("visibility", "!=", "private"), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<MobileQuiz, "id">) }));
}

export async function fetchMyQuizzes(userId: string): Promise<MobileQuiz[]> {
    const q = query(collection(db, "quizzes"), where("userId", "==", userId));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<MobileQuiz, "id">) }));
}

export async function fetchQuizById(id: string): Promise<MobileQuiz | null> {
    const snap = await getDoc(doc(db, "quizzes", id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<MobileQuiz, "id">) };
}

export async function findQuizByAccessCode(code: string): Promise<MobileQuiz | null> {
    const q = query(collection(db, "quizzes"), where("accessCode", "==", code.trim().toUpperCase()), limit(1));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...(d.data() as Omit<MobileQuiz, "id">) };
}

export async function saveQuizResult(payload: Omit<MobileQuizResult, "id" | "createdAt">): Promise<void> {
    await addDoc(collection(db, "quiz_results"), {
        ...payload,
        createdAt: serverTimestamp(),
    });
}

export async function fetchUserResults(userId: string): Promise<MobileQuizResult[]> {
    const q = query(collection(db, "quiz_results"), where("userId", "==", userId), orderBy("createdAt", "desc"), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<MobileQuizResult, "id">) }));
}

export async function createNewQuiz(payload: {
    title: string;
    description: string;
    subject: string;
    visibility: "public" | "private";
    accessCode?: string;
    userId: string;
    authorName: string;
    questions: MobileQuestion[];
}): Promise<string> {
    const ref = await addDoc(collection(db, "quizzes"), {
        ...payload,
        views: 0,
        createdAt: serverTimestamp(),
    });
    return ref.id;
}

export async function fetchUserClassrooms(userId: string): Promise<MobileClassroom[]> {
    const [ownedSnap, memSnap] = await Promise.all([
        getDocs(query(collection(db, "classrooms"), where("ownerId", "==", userId))),
        getDocs(query(collection(db, "classroom_memberships"), where("userId", "==", userId))),
    ]);
    const map = new Map<string, MobileClassroom>();
    ownedSnap.docs.forEach(d => map.set(d.id, { id: d.id, ...(d.data() as Omit<MobileClassroom, "id">) }));
    for (const m of memSnap.docs) {
        const classId = m.data()?.classId as string | undefined;
        if (classId && !map.has(classId)) {
            const cSnap = await getDoc(doc(db, "classrooms", classId));
            if (cSnap.exists()) {
                map.set(cSnap.id, { id: cSnap.id, ...(cSnap.data() as Omit<MobileClassroom, "id">) });
            }
        }
    }
    return [...map.values()];
}
