import { db } from "@/lib/firebase";
import { collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, where } from "firebase/firestore";

export interface AppRating {
    userId: string;
    userName: string;
    rating: number;
    comment: string;
    updatedAt?: unknown;
}

export const getAppRating = async (userId: string): Promise<AppRating | null> => {
    const snapshot = await getDoc(doc(db, "app_ratings", userId));
    return snapshot.exists() ? ({ userId: snapshot.id, ...snapshot.data() } as AppRating) : null;
};

export const saveAppRating = async (rating: AppRating) => {
    await setDoc(doc(db, "app_ratings", rating.userId), {
        ...rating,
        rating: Math.max(1, Math.min(5, Math.round(rating.rating))),
        comment: rating.comment.trim().slice(0, 500),
        updatedAt: serverTimestamp()
    }, { merge: true });
};

export const getAppRatingSummary = async () => {
    const snapshot = await getDocs(query(collection(db, "app_ratings"), orderBy("updatedAt", "desc"), limit(100)));
    const ratings = snapshot.docs.map(item => ({ userId: item.id, ...item.data() } as AppRating));
    const average = ratings.length
        ? ratings.reduce((sum, item) => sum + (Number(item.rating) || 0), 0) / ratings.length
        : 0;
    return {
        average,
        count: ratings.length,
        comments: ratings.filter(item => item.comment.trim()).slice(0, 8)
    };
};
