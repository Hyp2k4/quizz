import { db } from "@/lib/firebase";
import { 
    collection, 
    getDocs, 
    doc, 
    deleteDoc, 
    updateDoc, 
    query, 
    orderBy, 
    where,
    getCountFromServer
} from "firebase/firestore";
import { QuizData } from "./quizService";
import { OpenGradingConfig, DEFAULT_OPEN_GRADING_CONFIG } from "@/utils/openGrading";

export interface UserProfile {
    uid: string;
    email: string;
    displayName: string;
    photoURL: string;
    role: 'user' | 'admin';
    createdAt: any;
    lastLogin: any;
}

export const getAllUsers = async (): Promise<UserProfile[]> => {
    const q = query(collection(db, "users"), orderBy("createdAt", "desc"));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(item => ({
        uid: item.id,
        ...(item.data() as Omit<UserProfile, "uid">)
    }));
};

export const getAllQuizzesAdmin = async (): Promise<QuizData[]> => {
    const q = query(collection(db, "quizzes"), orderBy("createdAt", "desc"));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as QuizData));
};

export const updateUserRole = async (uid: string, role: 'user' | 'admin') => {
    const userRef = doc(db, "users", uid);
    await updateDoc(userRef, { role });
};

export const deleteUserAdmin = async (uid: string) => {
    // Note: This only deletes the Firestore profile. 
    // Deleting from Firebase Auth requires Admin SDK.
    await deleteDoc(doc(db, "users", uid));
};

export const getSystemStats = async () => {
    const usersCount = await getCountFromServer(collection(db, "users"));
    const quizzesCount = await getCountFromServer(collection(db, "quizzes"));
    const resultsCount = await getCountFromServer(collection(db, "quiz_results"));
    const [resultSnapshot, quizSnapshot] = await Promise.all([
        getDocs(collection(db, "quiz_results")),
        getDocs(collection(db, "quizzes"))
    ]);

    const results = resultSnapshot.docs.map(resultDoc => ({ id: resultDoc.id, ...resultDoc.data() })) as Array<{
        id: string;
        userId?: string;
        userName?: string;
        quizId?: string;
        quizTitle?: string;
        subject?: string;
        createdAt?: { toDate?: () => Date };
    }>;
    const quizTitles = new Map(
        quizSnapshot.docs.map(quizDoc => [quizDoc.id, (quizDoc.data().title as string) || "Quiz"])
    );

    const toDate = (value: unknown) => {
        if (value && typeof value === "object" && "toDate" in value) {
            const fn = (value as { toDate?: () => Date }).toDate;
            if (fn) return fn.call(value);
        }
        return new Date();
    };

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfYear = new Date(now.getFullYear(), 0, 1);

    const hardWorkerRanking = (from: Date) => {
        const counts = new Map<string, { name: string; attempts: number }>();
        results.forEach(result => {
            const created = toDate(result.createdAt);
            if (created < from) return;
            const key = result.userId || result.userName || "Anonymous";
            const current = counts.get(key) || { name: result.userName || "Anonymous", attempts: 0 };
            current.attempts += 1;
            counts.set(key, current);
        });
        return [...counts.values()].sort((a, b) => b.attempts - a.attempts).slice(0, 5);
    };

    const quizCounts = new Map<string, { name: string; attempts: number }>();
    results.forEach(result => {
        const key = result.quizId || result.quizTitle || "unknown";
        const name = result.quizTitle || quizTitles.get(key) || "Quiz";
        const current = quizCounts.get(key) || { name, attempts: 0 };
        current.attempts += 1;
        quizCounts.set(key, current);
    });

    const activity = Array.from({ length: 7 }, (_, index) => {
        const date = new Date(startOfDay);
        date.setDate(date.getDate() - (6 - index));
        const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
        const attempts = results.filter(result => {
            const created = toDate(result.createdAt);
            return `${created.getFullYear()}-${created.getMonth()}-${created.getDate()}` === key;
        }).length;
        return {
            label: date.toLocaleDateString("vi-VN", { weekday: "short" }),
            attempts
        };
    });
    
    return {
        totalUsers: usersCount.data().count,
        totalQuizzes: quizzesCount.data().count,
        totalResults: resultsCount.data().count,
        topDay: hardWorkerRanking(startOfDay),
        topMonth: hardWorkerRanking(startOfMonth),
        topYear: hardWorkerRanking(startOfYear),
        topQuizzes: [...quizCounts.values()].sort((a, b) => b.attempts - a.attempts).slice(0, 6),
        activity
    };
};

const OPEN_GRADING_DOC_PATH = { col: "system_config", doc: "open_grading" } as const;

export const getOpenGradingConfigAdmin = async (): Promise<OpenGradingConfig> => {
    const ref = doc(db, OPEN_GRADING_DOC_PATH.col, OPEN_GRADING_DOC_PATH.doc);
    const snap = await (await import("firebase/firestore")).getDoc(ref);
    if (!snap.exists()) return DEFAULT_OPEN_GRADING_CONFIG;
    const data = snap.data() as Partial<OpenGradingConfig>;
    return { ...DEFAULT_OPEN_GRADING_CONFIG, ...data };
};

export const updateOpenGradingConfigAdmin = async (config: Partial<OpenGradingConfig>) => {
    const ref = doc(db, OPEN_GRADING_DOC_PATH.col, OPEN_GRADING_DOC_PATH.doc);
    const { setDoc, serverTimestamp } = await import("firebase/firestore");
    await setDoc(ref, { ...config, updatedAt: serverTimestamp() } as any, { merge: true });
};

export const ensureOpenGradingConfigAdmin = async () => {
    const ref = doc(db, OPEN_GRADING_DOC_PATH.col, OPEN_GRADING_DOC_PATH.doc);
    const { getDoc, setDoc, serverTimestamp } = await import("firebase/firestore");
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    await setDoc(ref, {
        ...DEFAULT_OPEN_GRADING_CONFIG,
        updatedAt: serverTimestamp()
    } as any);
};
