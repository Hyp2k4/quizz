import { db } from "@/lib/firebase";
import {
    collection,
    doc,
    getDoc,
    getDocs,
    query,
    serverTimestamp,
    setDoc,
    updateDoc,
    where,
} from "firebase/firestore";

export type AppRatingStatus = "pending" | "approved" | "rejected";
export type AppReviewType = "learner" | "quiz_creator";

export interface AppRating {
    userId: string;
    userName: string;
    rating: number;
    comment: string;
    reviewType: AppReviewType;
    status: AppRatingStatus;
    updatedAt?: unknown;
    reviewedAt?: unknown;
}

export interface AppRatingSummary {
    average: number;
    count: number;
    comments: AppRating[];
}

const SUMMARY_CACHE_MS = 30_000;
let cachedSummary: { value: AppRatingSummary; expiresAt: number } | null = null;
let summaryRequest: Promise<AppRatingSummary> | null = null;
let summaryRevision = 0;

function invalidateAppRatingSummary() {
    cachedSummary = null;
    summaryRequest = null;
    summaryRevision += 1;
}

export const getAppRating = async (userId: string): Promise<AppRating | null> => {
    const snapshot = await getDoc(doc(db, "app_ratings", userId));
    if (!snapshot.exists()) return null;
    const data = snapshot.data();
    return normalizeRating(snapshot.id, data);
};

export const saveAppRating = async (rating: AppRating) => {
    await setDoc(doc(db, "app_ratings", rating.userId), {
        userId: rating.userId,
        userName: rating.userName.trim().slice(0, 80),
        rating: Math.max(1, Math.min(5, Math.round(rating.rating))),
        comment: rating.comment.trim().slice(0, 500),
        reviewType: rating.reviewType,
        status: "pending" satisfies AppRatingStatus,
        updatedAt: serverTimestamp()
    }, { merge: true });
    invalidateAppRatingSummary();
};

export const getAppRatingSummary = async (): Promise<AppRatingSummary> => {
    if (cachedSummary && cachedSummary.expiresAt > Date.now()) return cachedSummary.value;
    if (summaryRequest) return summaryRequest;

    const requestRevision = summaryRevision;
    const request = getDocs(query(
        collection(db, "app_ratings"),
        where("status", "==", "approved")
    )).then(snapshot => {
        const ratings = snapshot.docs.map(item => normalizeRating(item.id, item.data()));
        const average = ratings.length
            ? ratings.reduce((sum, item) => sum + item.rating, 0) / ratings.length
            : 0;
        const comments = ratings
            .filter(item => item.comment.trim().length > 0)
            .sort((a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt))
            .slice(0, 8);
        const summary = { average, count: ratings.length, comments };
        if (requestRevision === summaryRevision) {
            cachedSummary = { value: summary, expiresAt: Date.now() + SUMMARY_CACHE_MS };
        }
        return summary;
    });
    summaryRequest = request;

    try {
        return await request;
    } finally {
        if (summaryRequest === request) summaryRequest = null;
    }
};

export const getAppRatingsForAdmin = async (): Promise<AppRating[]> => {
    const snapshot = await getDocs(collection(db, "app_ratings"));
    return snapshot.docs
        .map(item => normalizeRating(item.id, item.data()))
        .sort((a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt));
};

export const updateAppRatingStatus = async (userId: string, status: AppRatingStatus) => {
    await updateDoc(doc(db, "app_ratings", userId), {
        status,
        reviewedAt: serverTimestamp(),
    });
    invalidateAppRatingSummary();
};

function getTimestampMillis(value: unknown): number {
    if (value instanceof Date) return value.getTime();
    if (typeof value === "string" || typeof value === "number") {
        const timestamp = new Date(value).getTime();
        return Number.isNaN(timestamp) ? 0 : timestamp;
    }
    if (value && typeof value === "object" && "toMillis" in value && typeof value.toMillis === "function") {
        return (value as { toMillis: () => number }).toMillis();
    }
    return 0;
}

function normalizeRating(userId: string, data: Record<string, unknown>): AppRating {
    const status = data.status === "approved" || data.status === "rejected" ? data.status : "pending";
    const reviewType = data.reviewType === "quiz_creator" ? "quiz_creator" : "learner";
    return {
        ...data,
        userId,
        userName: typeof data.userName === "string" && data.userName.trim() ? data.userName : "Anonymous",
        rating: typeof data.rating === "number" ? data.rating : 0,
        comment: typeof data.comment === "string" ? data.comment : "",
        status,
        reviewType,
    } as AppRating;
}
