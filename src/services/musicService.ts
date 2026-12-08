import {
    collection,
    deleteDoc,
    doc,
    onSnapshot,
    orderBy,
    query,
    serverTimestamp,
    setDoc,
    Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

export interface MusicTrack {
    videoId: string;
    title: string;
    addedAt?: Timestamp;
}

export const extractYouTubeVideoId = (value: string): string | null => {
    try {
        const url = new URL(value);
        const host = url.hostname.replace(/^www\./, "").toLowerCase();
        let videoId: string | null = null;

        if (host === "youtu.be") {
            videoId = url.pathname.split("/").filter(Boolean)[0] || null;
        } else if (["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com"].includes(host)) {
            videoId = url.searchParams.get("v");
            if (!videoId) {
                videoId = url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] || null;
            }
        }

        return videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId) ? videoId : null;
    } catch {
        return null;
    }
};

export const subscribeToMusicTracks = (
    userId: string,
    callback: (tracks: MusicTrack[]) => void,
    onError: (error: Error) => void
) => {
    const tracksQuery = query(
        collection(db, "music_playlists", userId, "tracks"),
        orderBy("addedAt", "desc")
    );

    return onSnapshot(
        tracksQuery,
        (snapshot) => {
            callback(snapshot.docs.map((trackDoc) => trackDoc.data() as MusicTrack));
        },
        onError
    );
};

export const saveMusicTrack = async (userId: string, track: MusicTrack) => {
    await setDoc(doc(db, "music_playlists", userId, "tracks", track.videoId), {
        videoId: track.videoId,
        title: track.title.trim().slice(0, 100),
        addedAt: serverTimestamp(),
    });
};

export const deleteMusicTrack = async (userId: string, videoId: string) => {
    await deleteDoc(doc(db, "music_playlists", userId, "tracks", videoId));
};
