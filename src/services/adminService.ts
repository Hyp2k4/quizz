import { db } from "@/lib/firebase";
import { 
    collection, 
    getDocs, 
    doc, 
    deleteDoc, 
    updateDoc, 
    query, 
    orderBy, 
} from "firebase/firestore";
import { QuizData } from "./quizService";
import { auth } from "@/lib/firebase";

export interface UserProfile {
    uid: string;
    email: string;
    displayName: string;
    photoURL: string;
    role: 'user' | 'vip' | 'svip' | 'admin';
    membershipExpiresAt?: any;
    membershipTier?: 'vip' | 'svip';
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

export const updateUserRole = async (uid: string, role: 'user' | 'vip' | 'svip' | 'admin') => {
    const userRef = doc(db, "users", uid);
    const membershipExpiresAt = role === "vip" || role === "svip"
        ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
        : null;
    await updateDoc(userRef, {
        role,
        membershipTier: role === "vip" || role === "svip" ? role : null,
        membershipExpiresAt,
    });
    const currentUser = auth.currentUser;
    if (currentUser) {
        const idToken = await currentUser.getIdToken();
        const response = await fetch("/api/admin/ai-chat", {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ uid, role, membershipExpiresAt }),
        });
        if (!response.ok) throw new Error("USER_ROLE_SYNC_FAILED");
    }
};

export const deleteUserAdmin = async (uid: string) => {
    // Note: This only deletes the Firestore profile. 
    // Deleting from Firebase Auth requires Admin SDK.
    await deleteDoc(doc(db, "users", uid));
};

export const getSystemStats = async (users: UserProfile[], quizzes: QuizData[]) => {
    const resultSnapshot = await getDocs(collection(db, "quiz_results"));

    const results = resultSnapshot.docs.map(resultDoc => ({ id: resultDoc.id, ...resultDoc.data() })) as Array<{
        id: string;
        userId?: string;
        userName?: string;
        quizId?: string;
        quizTitle?: string;
        subject?: string;
        createdAt?: { toDate?: () => Date };
    }>;
    const quizTitles = new Map<string, string>();
    quizzes.forEach(quiz => {
        if (quiz.id) quizTitles.set(quiz.id, quiz.title || "Quiz");
    });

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
        totalUsers: users.length,
        totalQuizzes: quizzes.length,
        totalResults: results.length,
        topDay: hardWorkerRanking(startOfDay),
        topMonth: hardWorkerRanking(startOfMonth),
        topYear: hardWorkerRanking(startOfYear),
        topQuizzes: [...quizCounts.values()].sort((a, b) => b.attempts - a.attempts).slice(0, 6),
        activity
    };
};
