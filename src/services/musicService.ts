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
    trackId: string;
    provider: "youtube" | "soundcloud";
    videoId?: string;
    url?: string;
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

export const extractSoundCloudUrl = (value: string): string | null => {
    try {
        const url = new URL(value);
        const host = url.hostname.replace(/^www\./, "").toLowerCase();
        const isSoundCloudHost = ["soundcloud.com", "m.soundcloud.com", "on.soundcloud.com"].includes(host);
        const pathSegments = url.pathname.split("/").filter(Boolean);

        if (
            !isSoundCloudHost ||
            !["http:", "https:"].includes(url.protocol) ||
            url.username ||
            url.password ||
            pathSegments.length < (host === "on.soundcloud.com" ? 1 : 2)
        ) {
            return null;
        }

        url.protocol = "https:";
        url.search = "";
        url.hash = "";
        url.pathname = `/${pathSegments.join("/")}`;
        return url.href.length <= 1000 ? url.href : null;
    } catch {
        return null;
    }
};

export const createSoundCloudTrackId = (url: string): string =>
    `sc-${btoa(url).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;

export const getMusicTrackId = (track: MusicTrack): string => track.trackId || track.videoId || "";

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
            const tracks = snapshot.docs.flatMap((trackDoc): MusicTrack[] => {
                const data = trackDoc.data();
                const trackId = typeof data.trackId === "string" ? data.trackId : data.videoId;
                if (typeof trackId !== "string" || typeof data.title !== "string") return [];
                const provider = data.provider === "soundcloud" ? "soundcloud" : "youtube";
                if (provider === "youtube" && (typeof data.videoId !== "string" || !/^[A-Za-z0-9_-]{11}$/.test(data.videoId))) return [];
                if (provider === "soundcloud" && (typeof data.url !== "string" || extractSoundCloudUrl(data.url) !== data.url)) return [];

                return [{
                    trackId,
                    provider,
                    ...(typeof data.videoId === "string" ? { videoId: data.videoId } : {}),
                    ...(typeof data.url === "string" ? { url: data.url } : {}),
                    title: data.title,
                    ...(data.addedAt instanceof Timestamp ? { addedAt: data.addedAt } : {}),
                }];
            });
            callback(tracks);
        },
        onError
    );
};

export const saveMusicTrack = async (userId: string, track: MusicTrack) => {
    await setDoc(doc(db, "music_playlists", userId, "tracks", track.trackId), {
        trackId: track.trackId,
        provider: track.provider,
        ...(track.videoId ? { videoId: track.videoId } : {}),
        ...(track.url ? { url: track.url } : {}),
        title: track.title.trim().slice(0, 100),
        addedAt: serverTimestamp(),
    });
};

export const deleteMusicTrack = async (userId: string, trackId: string) => {
    await deleteDoc(doc(db, "music_playlists", userId, "tracks", trackId));
};
