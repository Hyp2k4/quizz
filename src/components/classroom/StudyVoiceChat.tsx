"use client";

import { useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track } from "livekit-client";
import { Mic, MicOff, PhoneOff } from "lucide-react";
import { auth } from "@/lib/firebase";
import { Button } from "@/components/ui/Button";

interface VoiceAttendee {
    identity: string;
    name: string;
    isLocal: boolean;
}

interface VoiceTokenResponse {
    token?: string;
    serverUrl?: string;
    error?: string;
}

function getVoiceErrorMessage(code: string, isVietnamese: boolean): string {
    if (code === "VOICE_NOT_CONFIGURED") {
        return isVietnamese
            ? "Voice chưa được cấu hình. Hãy thiết lập LiveKit Cloud trên server."
            : "Voice is not configured. Set up LiveKit Cloud on the server.";
    }
    if (code === "AUTH_REQUIRED") {
        return isVietnamese ? "Phiên đăng nhập hết hạn. Hãy đăng nhập lại." : "Your sign-in expired. Please sign in again.";
    }
    if (code === "ROOM_ACCESS_DENIED" || code === "ROOM_NOT_FOUND") {
        return isVietnamese ? "Bạn không có quyền truy cập phòng này." : "You do not have access to this room.";
    }
    if (code === "ROOM_ENDED") {
        return isVietnamese ? "Phòng học đã kết thúc." : "This study room has ended.";
    }
    if (code === "NotAllowedError" || code === "PermissionDeniedError") {
        return isVietnamese
            ? "Không thể bật mic. Hãy cấp quyền microphone cho trình duyệt."
            : "Could not access your microphone. Grant microphone permission in your browser.";
    }
    return isVietnamese
        ? "Không thể kết nối voice. Hãy thử lại hoặc dùng chat."
        : "Could not connect to voice. Please retry or use chat.";
}

export function StudyVoiceChat({
    sessionId,
    userId,
    userName,
    language,
    expiresAt
}: {
    sessionId: string;
    userId: string;
    userName: string;
    language: string;
    expiresAt?: Date | null;
}) {
    const [participants, setParticipants] = useState<VoiceAttendee[]>([]);
    const [muted, setMuted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [connected, setConnected] = useState(false);
    const [error, setError] = useState("");
    const roomRef = useRef<Room | null>(null);
    const audioContainerRef = useRef<HTMLDivElement>(null);
    const mountedRef = useRef(true);
    const joinAbortRef = useRef<AbortController | null>(null);
    const isVietnamese = language === "vi";

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            joinAbortRef.current?.abort();
            const room = roomRef.current;
            roomRef.current = null;
            if (room) void room.disconnect();
        };
    }, [sessionId, userId]);

    useEffect(() => {
        if (!expiresAt) return;
        const disconnectAtExpiry = () => {
            if (expiresAt.getTime() > Date.now()) return;
            const room = roomRef.current;
            roomRef.current = null;
            if (room) void room.disconnect();
            if (mountedRef.current) {
                setConnected(false);
                setMuted(false);
                setParticipants([]);
                setError(isVietnamese ? "Phòng voice đã hết thời gian 30 phút." : "The voice room expired after 30 minutes.");
            }
        };
        disconnectAtExpiry();
        const timer = window.setInterval(disconnectAtExpiry, 10_000);
        return () => window.clearInterval(timer);
    }, [expiresAt, isVietnamese]);

    const joinVoice = async () => {
        setBusy(true);
        setError("");
        const abortController = new AbortController();
        joinAbortRef.current = abortController;

        try {
            const currentUser = auth.currentUser;
            if (!currentUser || currentUser.uid !== userId) throw new Error("AUTH_REQUIRED");
            const idToken = await currentUser.getIdToken();
            const response = await fetch("/api/classroom/voice-token", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${idToken}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ sessionId, userName }),
                signal: abortController.signal
            });
            const credentials = await response.json() as VoiceTokenResponse;
            if (!response.ok) throw new Error(credentials.error || "VOICE_TOKEN_FAILED");
            if (!credentials.token || !credentials.serverUrl) throw new Error("VOICE_TOKEN_FAILED");
            if (!mountedRef.current || abortController.signal.aborted) return;

            const room = new Room({ adaptiveStream: true, dynacast: true });
            roomRef.current = room;
            const updateParticipants = () => {
                if (!mountedRef.current) return;
                setParticipants([
                    {
                        identity: room.localParticipant.identity,
                        name: room.localParticipant.name || userName,
                        isLocal: true
                    },
                    ...Array.from(room.remoteParticipants.values(), participant => ({
                        identity: participant.identity,
                        name: participant.name || participant.identity,
                        isLocal: false
                    }))
                ]);
            };

            room.on(RoomEvent.ParticipantConnected, updateParticipants);
            room.on(RoomEvent.ParticipantDisconnected, updateParticipants);
            room.on(RoomEvent.TrackSubscribed, track => {
                if (track.kind !== Track.Kind.Audio) return;
                const element = track.attach();
                element.autoplay = true;
                audioContainerRef.current?.appendChild(element);
            });
            room.on(RoomEvent.TrackUnsubscribed, track => {
                track.detach().forEach(element => element.remove());
            });
            room.on(RoomEvent.Disconnected, () => {
                if (!mountedRef.current) return;
                if (roomRef.current === room) roomRef.current = null;
                setConnected(false);
                setMuted(false);
                setParticipants([]);
                audioContainerRef.current?.replaceChildren();
            });

            await room.connect(credentials.serverUrl, credentials.token);
            await room.localParticipant.setMicrophoneEnabled(true);
            if (!mountedRef.current) {
                await room.disconnect();
                return;
            }
            setConnected(true);
            updateParticipants();
        } catch (joinError) {
            if (abortController.signal.aborted) return;
            const code = joinError instanceof Error ? joinError.message : "VOICE_CONNECT_FAILED";
            console.error("Could not join LiveKit voice room:", joinError);
            setError(getVoiceErrorMessage(code, isVietnamese));
            const room = roomRef.current;
            roomRef.current = null;
            if (room) await room.disconnect();
        } finally {
            if (mountedRef.current) setBusy(false);
            if (joinAbortRef.current === abortController) joinAbortRef.current = null;
        }
    };

    const leaveVoice = async () => {
        setBusy(true);
        const room = roomRef.current;
        roomRef.current = null;
        try {
            if (room) await room.disconnect();
        } catch (leaveError) {
            console.error("Could not leave LiveKit voice room:", leaveError);
            setError(getVoiceErrorMessage("VOICE_CONNECT_FAILED", isVietnamese));
        } finally {
            setConnected(false);
            setMuted(false);
            setParticipants([]);
            audioContainerRef.current?.replaceChildren();
            setBusy(false);
        }
    };

    const toggleMute = async () => {
        const room = roomRef.current;
        if (!room) return;
        setBusy(true);
        try {
            await room.localParticipant.setMicrophoneEnabled(muted);
            setMuted(!muted);
        } catch (muteError) {
            console.error("Could not change LiveKit microphone state:", muteError);
            const code = muteError instanceof Error ? muteError.name : "VOICE_CONNECT_FAILED";
            setError(getVoiceErrorMessage(code, isVietnamese));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                {!connected ? (
                    <Button onClick={() => void joinVoice()} disabled={busy} variant="outline" className="gap-2">
                        <Mic className="h-4 w-4" />
                        {busy ? (isVietnamese ? "Đang kết nối..." : "Connecting...") : (isVietnamese ? "Bật mic tham gia" : "Join voice")}
                    </Button>
                ) : (
                    <>
                        <Button onClick={() => void toggleMute()} disabled={busy} variant="outline" className="gap-2">
                            {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                            {muted ? (isVietnamese ? "Bật tiếng" : "Unmute") : (isVietnamese ? "Tắt mic" : "Mute")}
                        </Button>
                        <Button onClick={() => void leaveVoice()} disabled={busy} variant="outline" className="gap-2 text-red-600">
                            <PhoneOff className="h-4 w-4" />
                            {isVietnamese ? "Rời voice" : "Leave voice"}
                        </Button>
                    </>
                )}
                <span className="text-sm text-[rgb(var(--muted-foreground))]">
                    {participants.length} {isVietnamese ? "đang trong voice" : "in voice"}
                </span>
            </div>
            {participants.length > 0 && (
                <div className="flex max-h-20 flex-wrap gap-2 overflow-y-auto" aria-live="polite">
                    {participants.map(participant => (
                        <span
                            key={participant.identity}
                            className="rounded-full bg-[rgb(var(--secondary))] px-3 py-1 text-xs"
                        >
                            {participant.name}{participant.isLocal ? (isVietnamese ? " (Bạn)" : " (You)") : ""}
                        </span>
                    ))}
                </div>
            )}
            <p className="text-xs text-[rgb(var(--muted-foreground))]">
                {isVietnamese
                    ? "Mic tắt cho đến khi bạn chủ động tham gia. Âm thanh được truyền qua LiveKit."
                    : "Your microphone stays off until you join. Audio is routed through LiveKit."}
            </p>
            {error && <p role="status" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
            <div ref={audioContainerRef} className="hidden" />
        </div>
    );
}
