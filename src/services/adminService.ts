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

export interface DailyActivityPoint {
    dateKey: string;
    label: string;
    attempts: number;
    avgScore: number;
}

export interface SubjectStatPoint {
    subject: string;
    quizzes: number;
    attempts: number;
}

export interface HourlyTrafficPoint {
    slot: string;
    attempts: number;
}

export interface SystemStats {
    totalUsers: number;
    newUsersThisMonth: number;
    totalQuizzes: number;
    totalQuestions: number;
    publicQuizzes: number;
    privateQuizzes: number;
    totalResults: number;
    avgScorePercent: number;
    avgTimeMinutes: number;
    totalMockExams: number;
    totalClassrooms: number;
    pendingReports: number;
    roleBreakdown: {
        user: number;
        vip: number;
        svip: number;
        admin: number;
    };
    topDay: Array<{ name: string; attempts: number }>;
    topMonth: Array<{ name: string; attempts: number }>;
    topYear: Array<{ name: string; attempts: number }>;
    topQuizzes: Array<{ name: string; attempts: number; subject?: string; questionsCount?: number }>;
    activity: Array<{ label: string; attempts: number }>;
    activity30Days: DailyActivityPoint[];
    subjectStats: SubjectStatPoint[];
    hourlyTraffic: HourlyTrafficPoint[];
}

export const getSystemStats = async (users: UserProfile[], quizzes: QuizData[]): Promise<SystemStats> => {
    const [resultSnapshot, mockExamRes, classroomRes, reportRes] = await Promise.allSettled([
        getDocs(collection(db, "quiz_results")),
        getDocs(collection(db, "mock_exam_results")),
        getDocs(collection(db, "classrooms")),
        getDocs(collection(db, "question_reports")),
    ]);

    const results = (resultSnapshot.status === "fulfilled" ? resultSnapshot.value.docs : []).map(
        resultDoc => ({ id: resultDoc.id, ...resultDoc.data() })
    ) as Array<{
        id: string;
        userId?: string;
        userName?: string;
        quizId?: string;
        quizTitle?: string;
        subject?: string;
        score?: number;
        totalQuestions?: number;
        timeTakenMs?: number;
        createdAt?: { toDate?: () => Date };
    }>;

    const quizMeta = new Map<string, { title: string; subject: string; questionsCount: number }>();
    let totalQuestions = 0;
    let publicQuizzes = 0;
    let privateQuizzes = 0;

    quizzes.forEach(quiz => {
        const qCount = Array.isArray(quiz.questions) ? quiz.questions.length : 0;
        totalQuestions += qCount;
        if (quiz.visibility === "private") privateQuizzes += 1;
        else publicQuizzes += 1;

        if (quiz.id) {
            quizMeta.set(quiz.id, {
                title: quiz.title || "Quiz",
                subject: quiz.subject?.trim() || "Khác",
                questionsCount: qCount,
            });
        }
    });

    const toDate = (value: unknown): Date | null => {
        if (!value) return null;
        if (typeof value === "object" && "toDate" in value) {
            const fn = (value as { toDate?: () => Date }).toDate;
            if (fn) return fn.call(value);
        }
        const parsed = new Date(value as string | number);
        return Number.isFinite(parsed.getTime()) ? parsed : null;
    };

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfYear = new Date(now.getFullYear(), 0, 1);

    const newUsersThisMonth = users.filter(u => {
        const created = toDate(u.createdAt);
        return created ? created >= startOfMonth : false;
    }).length;

    const roleBreakdown = users.reduce(
        (acc, u) => {
            const r = u.role || "user";
            if (r === "admin") acc.admin += 1;
            else if (r === "svip") acc.svip += 1;
            else if (r === "vip") acc.vip += 1;
            else acc.user += 1;
            return acc;
        },
        { user: 0, vip: 0, svip: 0, admin: 0 }
    );

    const hardWorkerRanking = (from: Date) => {
        const counts = new Map<string, { name: string; attempts: number }>();
        results.forEach(result => {
            const created = toDate(result.createdAt);
            if (!created || created < from) return;
            const key = result.userId || result.userName || "Anonymous";
            const current = counts.get(key) || { name: result.userName || "Anonymous", attempts: 0 };
            current.attempts += 1;
            counts.set(key, current);
        });
        return [...counts.values()].sort((a, b) => b.attempts - a.attempts).slice(0, 5);
    };

    const quizCounts = new Map<string, { name: string; attempts: number; subject?: string; questionsCount?: number }>();
    const subjectMap = new Map<string, { quizzes: number; attempts: number }>();

    quizzes.forEach(quiz => {
        const subj = quiz.subject?.trim() || "Khác";
        const entry = subjectMap.get(subj) || { quizzes: 0, attempts: 0 };
        entry.quizzes += 1;
        subjectMap.set(subj, entry);
    });

    let scorePercentSum = 0;
    let scorePercentCount = 0;
    let timeMsSum = 0;
    let timeMsCount = 0;

    const hourBuckets = [
        { slot: "00-04", min: 0, max: 4, attempts: 0 },
        { slot: "04-08", min: 4, max: 8, attempts: 0 },
        { slot: "08-12", min: 8, max: 12, attempts: 0 },
        { slot: "12-16", min: 12, max: 16, attempts: 0 },
        { slot: "16-20", min: 16, max: 20, attempts: 0 },
        { slot: "20-24", min: 20, max: 24, attempts: 0 },
    ];

    results.forEach(result => {
        const key = result.quizId || result.quizTitle || "unknown";
        const meta = result.quizId ? quizMeta.get(result.quizId) : undefined;
        const name = result.quizTitle || meta?.title || "Quiz";
        const subject = result.subject?.trim() || meta?.subject || "Khác";

        const current = quizCounts.get(key) || {
            name,
            attempts: 0,
            subject,
            questionsCount: meta?.questionsCount,
        };
        current.attempts += 1;
        quizCounts.set(key, current);

        const subjEntry = subjectMap.get(subject) || { quizzes: 0, attempts: 0 };
        subjEntry.attempts += 1;
        subjectMap.set(subject, subjEntry);

        if (typeof result.score === "number" && typeof result.totalQuestions === "number" && result.totalQuestions > 0) {
            scorePercentSum += (result.score / result.totalQuestions) * 100;
            scorePercentCount += 1;
        }
        if (typeof result.timeTakenMs === "number" && result.timeTakenMs > 0) {
            timeMsSum += result.timeTakenMs;
            timeMsCount += 1;
        }

        const created = toDate(result.createdAt);
        if (created) {
            const hour = created.getHours();
            const bucket = hourBuckets.find(b => hour >= b.min && hour < b.max);
            if (bucket) bucket.attempts += 1;
        }
    });

    const activity30Days: DailyActivityPoint[] = Array.from({ length: 30 }, (_, index) => {
        const date = new Date(startOfDay);
        date.setDate(date.getDate() - (29 - index));
        const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
        const dayResults = results.filter(result => {
            const created = toDate(result.createdAt);
            if (!created) return false;
            return (
                created.getFullYear() === date.getFullYear() &&
                created.getMonth() === date.getMonth() &&
                created.getDate() === date.getDate()
            );
        });
        const validScores = dayResults.filter(
            r => typeof r.score === "number" && typeof r.totalQuestions === "number" && r.totalQuestions > 0
        );
        const avgScore = validScores.length
            ? Math.round(
                validScores.reduce((sum, r) => sum + ((r.score || 0) / (r.totalQuestions || 1)) * 100, 0) /
                validScores.length
            )
            : 0;
        return {
            dateKey,
            label: `${date.getDate()}/${date.getMonth() + 1}`,
            attempts: dayResults.length,
            avgScore,
        };
    });

    const activity = activity30Days.slice(-7).map(point => {
        const [y, m, d] = point.dateKey.split("-").map(Number);
        const date = new Date(y, m - 1, d);
        return {
            label: date.toLocaleDateString("vi-VN", { weekday: "short" }),
            attempts: point.attempts,
        };
    });

    const subjectStats: SubjectStatPoint[] = [...subjectMap.entries()]
        .map(([subject, data]) => ({ subject, quizzes: data.quizzes, attempts: data.attempts }))
        .sort((a, b) => b.attempts - a.attempts || b.quizzes - a.quizzes)
        .slice(0, 7);

    const pendingReports = reportRes.status === "fulfilled"
        ? reportRes.value.docs.filter(d => d.data()?.status !== "resolved").length
        : 0;

    return {
        totalUsers: users.length,
        newUsersThisMonth,
        totalQuizzes: quizzes.length,
        totalQuestions,
        publicQuizzes,
        privateQuizzes,
        totalResults: results.length,
        avgScorePercent: scorePercentCount ? Math.round(scorePercentSum / scorePercentCount) : 0,
        avgTimeMinutes: timeMsCount ? Number((timeMsSum / timeMsCount / 60000).toFixed(1)) : 0,
        totalMockExams: mockExamRes.status === "fulfilled" ? mockExamRes.value.size : 0,
        totalClassrooms: classroomRes.status === "fulfilled" ? classroomRes.value.size : 0,
        pendingReports,
        roleBreakdown,
        topDay: hardWorkerRanking(startOfDay),
        topMonth: hardWorkerRanking(startOfMonth),
        topYear: hardWorkerRanking(startOfYear),
        topQuizzes: [...quizCounts.values()].sort((a, b) => b.attempts - a.attempts).slice(0, 6),
        activity,
        activity30Days,
        subjectStats,
        hourlyTraffic: hourBuckets.map(({ slot, attempts }) => ({ slot, attempts })),
    };
};
