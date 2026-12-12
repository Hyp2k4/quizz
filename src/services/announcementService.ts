import { auth, db } from "@/lib/firebase";
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    getDocs,
    onSnapshot,
    orderBy,
    query,
    serverTimestamp,
    updateDoc,
    where
} from "firebase/firestore";
import type { Timestamp } from "firebase/firestore";

export interface AdminAnnouncement {
    id?: string;
    title: string;
    message: string;
    link?: string;
    imageUrl?: string;
    active: boolean;
    audience?: "all" | "selected";
    targetUserIds?: string[];
    startAt: Timestamp | null;
    endAt: Timestamp | null;
    createdAt: Timestamp | null;
    updatedAt: Timestamp | null;
    createdBy: string;
}

export interface AnnouncementMeme {
    id: string;
    name: string;
    imageUrl: string;
    storagePath?: string;
    createdAt: Timestamp | null;
}

const timestampToMillis = (value: unknown, fallback: number) => {
    if (!value) return fallback;
    if (typeof value === "object") {
        const timestamp = value as { toMillis?: () => number; toDate?: () => Date };
        if (timestamp.toMillis) return timestamp.toMillis();
        if (timestamp.toDate) return timestamp.toDate().getTime();
    }
    const date = value instanceof Date ? value : typeof value === "string" || typeof value === "number" ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime()) ? date.getTime() : fallback;
};

export const getAdminAnnouncements = async (): Promise<AdminAnnouncement[]> => {
    const q = query(collection(db, "admin_announcements"), orderBy("createdAt", "desc"));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(item => ({ id: item.id, ...item.data() } as AdminAnnouncement));
};

export const subscribeToActiveAnnouncements = (
    callback: (announcements: AdminAnnouncement[]) => void,
    onError: (error: Error) => void,
    recipientUid?: string
) => {
    const q = query(collection(db, "admin_announcements"), where("active", "==", true));
    return onSnapshot(q, snapshot => {
        const now = Date.now();
        const items = snapshot.docs
            .map(item => ({ id: item.id, ...item.data() } as AdminAnnouncement))
            .filter(item => {
                const start = timestampToMillis(item.startAt, 0);
                const end = timestampToMillis(item.endAt, Number.MAX_SAFE_INTEGER);
                const withinSchedule = (!start || now >= start) && (!end || now <= end);
                if (!withinSchedule) return false;
                if (item.audience === "selected") {
                    return !!recipientUid && (item.targetUserIds || []).includes(recipientUid);
                }
                return true;
            })
            .sort((a, b) => {
                const aTime = timestampToMillis(a.createdAt, 0);
                const bTime = timestampToMillis(b.createdAt, 0);
                return bTime - aTime;
            });
        callback(items);
    }, onError);
};

export const createAdminAnnouncement = async (announcement: Omit<AdminAnnouncement, "id" | "createdAt" | "updatedAt">) => {
    await addDoc(collection(db, "admin_announcements"), {
        ...announcement,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
    });
};

export const updateAdminAnnouncement = async (id: string, announcement: Partial<Omit<AdminAnnouncement, "id" | "createdAt">>) => {
    await updateDoc(doc(db, "admin_announcements", id), {
        ...announcement,
        updatedAt: serverTimestamp()
    });
};

export const deleteAdminAnnouncement = async (id: string) => {
    await deleteDoc(doc(db, "admin_announcements", id));
};

export const getAnnouncementMemes = async (): Promise<AnnouncementMeme[]> => {
    const q = query(collection(db, "announcement_memes"), orderBy("createdAt", "desc"));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
    } as AnnouncementMeme));
};

const compressAnnouncementMeme = async (file: File): Promise<File> => {
    if (file.size <= 500 * 1024) return file;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return file;

    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 360 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>(resolve =>
        canvas.toBlob(resolve, "image/webp", 0.72)
    );
    bitmap.close();
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", {
        type: "image/webp"
    });
};

export const uploadAnnouncementMemes = async (files: File[]): Promise<AnnouncementMeme[]> => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) throw new Error("UNAUTHORIZED");
    const form = new FormData();
    for (const file of files) {
        if (file.type.startsWith("image/")) {
            form.append("files", await compressAnnouncementMeme(file));
        }
    }
    if (!form.getAll("files").length) return [];
    const response = await fetch("/api/admin-announcement-memes", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.message || data.error || "UPLOAD_FAILED");
    }
    return data.memes as AnnouncementMeme[];
};

export const deleteAnnouncementMeme = async (meme: AnnouncementMeme) => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) throw new Error("UNAUTHORIZED");
    const response = await fetch("/api/admin-announcement-memes", {
        method: "DELETE",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ id: meme.id })
    });
    if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "DELETE_FAILED");
    }
};
