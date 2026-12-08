"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
    addDoc,
    collection,
    doc,
    getDoc,
    onSnapshot,
    query,
    serverTimestamp,
    setDoc,
    updateDoc
} from "firebase/firestore";
import { Mic, MicOff, PhoneOff } from "lucide-react";
import { db } from "@/lib/firebase";
import {
    joinStudyVoice,
    leaveStudyVoice,
    subscribeToStudyVoiceParticipants,
    StudyVoiceParticipant
} from "@/services/classroomService";
import { Button } from "@/components/ui/Button";

interface PeerConnectionState {
    pc: RTCPeerConnection;
    unsubscribers: (() => void)[];
}

function RemoteAudio({ stream }: { stream: MediaStream }) {
    const audioRef = useRef<HTMLAudioElement>(null);

    useEffect(() => {
        if (audioRef.current) audioRef.current.srcObject = stream;
    }, [stream]);

    return <audio ref={audioRef} autoPlay />;
}

export function StudyVoiceChat({
    sessionId,
    userId,
    userName,
    language
}: {
    sessionId: string;
    userId: string;
    userName: string;
    language: string;
}) {
    const [participants, setParticipants] = useState<StudyVoiceParticipant[]>([]);
    const [localStream, setLocalStream] = useState<MediaStream | null>(null);
    const [muted, setMuted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
    const peerConnections = useRef(new Map<string, PeerConnectionState>());
    const localStreamRef = useRef<MediaStream | null>(null);
    const active = localStream !== null;
    const isVietnamese = language === "vi";

    useEffect(() => subscribeToStudyVoiceParticipants(
        sessionId,
        setParticipants,
        err => {
            console.error("Could not load voice participants:", err);
            setError(isVietnamese ? "Không thể tải danh sách mic." : "Could not load voice participants.");
        }
    ), [sessionId, isVietnamese]);

    const closePeerConnections = useCallback(() => {
        peerConnections.current.forEach(peer => {
            peer.unsubscribers.forEach(unsubscribe => unsubscribe());
            peer.pc.close();
        });
        peerConnections.current.clear();
        setRemoteStreams({});
    }, []);

    const leaveVoice = useCallback(async () => {
        closePeerConnections();
        localStreamRef.current?.getTracks().forEach(track => track.stop());
        localStreamRef.current = null;
        setLocalStream(null);
        setMuted(false);
        try {
            await leaveStudyVoice(sessionId, userId);
        } catch (err) {
            console.error("Could not leave study voice:", err);
            setError(isVietnamese ? "Không thể rời voice chat." : "Could not leave voice chat.");
        }
    }, [closePeerConnections, isVietnamese, sessionId, userId]);

    useEffect(() => () => {
        closePeerConnections();
        localStreamRef.current?.getTracks().forEach(track => track.stop());
        void leaveStudyVoice(sessionId, userId).catch(err => {
            console.error("Could not clean up voice presence:", err);
        });
    }, [closePeerConnections, sessionId, userId]);

    useEffect(() => {
        if (!localStream) return;

        const connectTo = (remote: StudyVoiceParticipant) => {
            if (peerConnections.current.has(remote.userId)) return;

            const pc = new RTCPeerConnection({
                iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
            });
            const signalRef = doc(
                db,
                "classroom_study_sessions",
                sessionId,
                "voice_signals",
                [userId, remote.userId].sort().join("_")
            );
            const initiator = userId.localeCompare(remote.userId) < 0;
            const unsubscribers: (() => void)[] = [];
            const pendingRemoteCandidates: RTCIceCandidateInit[] = [];
            const pendingLocalCandidates: RTCIceCandidateInit[] = [];
            let signalReady = false;
            let remoteDescriptionSet = false;
            let handlingOffer = false;
            let handlingAnswer = false;

            localStream.getTracks().forEach(track => pc.addTrack(track, localStream));
            pc.ontrack = event => {
                const stream = event.streams[0];
                if (stream) setRemoteStreams(current => ({ ...current, [remote.userId]: stream }));
            };
            pc.onconnectionstatechange = () => {
                if (pc.connectionState === "failed") {
                    setError(isVietnamese ? "Voice không kết nối được. Hãy thử lại hoặc dùng chat." : "Voice connection failed. Please retry or use chat.");
                }
            };

            const candidateCollection = (kind: "offerCandidates" | "answerCandidates") =>
                collection(signalRef, kind);
            const sendCandidate = async (candidate: RTCIceCandidateInit) => {
                await addDoc(candidateCollection(initiator ? "offerCandidates" : "answerCandidates"), {
                    ...candidate,
                    senderId: userId
                });
            };
            const flushLocalCandidates = async () => {
                signalReady = true;
                const queued = pendingLocalCandidates.splice(0);
                for (const candidate of queued) await sendCandidate(candidate);
            };
            const flushRemoteCandidates = async () => {
                if (!remoteDescriptionSet) return;
                const queued = pendingRemoteCandidates.splice(0);
                for (const candidate of queued) await pc.addIceCandidate(new RTCIceCandidate(candidate));
            };

            pc.onicecandidate = event => {
                if (!event.candidate) return;
                const candidate = event.candidate.toJSON();
                if (!signalReady) {
                    pendingLocalCandidates.push(candidate);
                    return;
                }
                void sendCandidate(candidate).catch(err => {
                    console.error("Could not send voice candidate:", err);
                    setError(isVietnamese ? "Không thể thiết lập kết nối voice." : "Could not establish the voice connection.");
                });
            };

            const remoteCandidateQuery = query(candidateCollection(initiator ? "answerCandidates" : "offerCandidates"));
            unsubscribers.push(onSnapshot(remoteCandidateQuery, snapshot => {
                snapshot.docChanges().forEach(change => {
                    if (change.type !== "added") return;
                    const { senderId, ...candidate } = change.doc.data();
                    if (senderId === userId) return;
                    if (remoteDescriptionSet) {
                        void pc.addIceCandidate(new RTCIceCandidate(candidate as RTCIceCandidateInit)).catch(err => {
                            console.error("Could not apply voice candidate:", err);
                        });
                    } else {
                        pendingRemoteCandidates.push(candidate as RTCIceCandidateInit);
                    }
                });
            }, err => {
                console.error("Could not subscribe to voice candidates:", err);
            }));

            unsubscribers.push(onSnapshot(signalRef, snapshot => {
                if (!snapshot.exists()) return;
                const signal = snapshot.data();
                if (initiator && signal.answer && !handlingAnswer && !remoteDescriptionSet) {
                    handlingAnswer = true;
                    void (async () => {
                        await pc.setRemoteDescription(new RTCSessionDescription(signal.answer));
                        remoteDescriptionSet = true;
                        await flushRemoteCandidates();
                    })().catch(err => {
                        console.error("Could not apply voice answer:", err);
                        setError(isVietnamese ? "Không thể thiết lập kết nối voice." : "Could not establish the voice connection.");
                    });
                }
                if (!initiator && signal.offer && !handlingOffer && !remoteDescriptionSet) {
                    handlingOffer = true;
                    void (async () => {
                        await pc.setRemoteDescription(new RTCSessionDescription(signal.offer));
                        remoteDescriptionSet = true;
                        await flushRemoteCandidates();
                        const answer = await pc.createAnswer();
                        await pc.setLocalDescription(answer);
                        await updateDoc(signalRef, { answer: pc.localDescription?.toJSON() });
                        await flushLocalCandidates();
                    })().catch(err => {
                        console.error("Could not create voice answer:", err);
                        setError(isVietnamese ? "Không thể thiết lập kết nối voice." : "Could not establish the voice connection.");
                    });
                }
            }, err => {
                console.error("Could not subscribe to voice signaling:", err);
            }));

            peerConnections.current.set(remote.userId, { pc, unsubscribers });
            if (initiator) {
                void (async () => {
                    const existing = await getDoc(signalRef);
                    if (!existing.exists()) {
                        await setDoc(signalRef, {
                            participantIds: [userId, remote.userId].sort(),
                            offer: null,
                            answer: null,
                            createdAt: serverTimestamp()
                        });
                    }
                    const offer = await pc.createOffer();
                    await pc.setLocalDescription(offer);
                    await updateDoc(signalRef, { offer: pc.localDescription?.toJSON() });
                    await flushLocalCandidates();
                })().catch(err => {
                    console.error("Could not create voice offer:", err);
                    setError(isVietnamese ? "Không thể khởi tạo voice chat." : "Could not start voice chat.");
                });
            }
        };

        participants
            .filter(participant => participant.userId !== userId)
            .forEach(connectTo);

        const onlineIds = new Set(participants.map(participant => participant.userId));
        peerConnections.current.forEach((peer, peerId) => {
            if (onlineIds.has(peerId)) return;
            peer.unsubscribers.forEach(unsubscribe => unsubscribe());
            peer.pc.close();
            peerConnections.current.delete(peerId);
            setRemoteStreams(current => {
                const next = { ...current };
                delete next[peerId];
                return next;
            });
        });
    }, [isVietnamese, localStream, participants, sessionId, userId]);

    const joinVoice = async () => {
        setBusy(true);
        setError("");
        let stream: MediaStream | null = null;
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            await joinStudyVoice(sessionId, userId, userName);
            localStreamRef.current = stream;
            setLocalStream(stream);
        } catch (err) {
            stream?.getTracks().forEach(track => track.stop());
            console.error("Could not join study voice:", err);
            setError(isVietnamese
                ? "Không thể bật mic. Hãy cấp quyền microphone và mở trang qua HTTPS."
                : "Could not access your microphone. Grant browser permission and use HTTPS.");
        } finally {
            setBusy(false);
        }
    };

    const toggleMute = () => {
        const nextMuted = !muted;
        localStream?.getAudioTracks().forEach(track => {
            track.enabled = !nextMuted;
        });
        setMuted(nextMuted);
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                {!active ? (
                    <Button onClick={joinVoice} disabled={busy} variant="outline" className="gap-2">
                        <Mic className="h-4 w-4" />
                        {busy ? (isVietnamese ? "Đang kết nối..." : "Connecting...") : (isVietnamese ? "Bật mic tham gia" : "Join voice")}
                    </Button>
                ) : (
                    <>
                        <Button onClick={toggleMute} variant="outline" className="gap-2">
                            {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                            {muted ? (isVietnamese ? "Bật tiếng" : "Unmute") : (isVietnamese ? "Tắt mic" : "Mute")}
                        </Button>
                        <Button onClick={() => void leaveVoice()} variant="outline" className="gap-2 text-red-600">
                            <PhoneOff className="h-4 w-4" />
                            {isVietnamese ? "Rời voice" : "Leave voice"}
                        </Button>
                    </>
                )}
                <span className="text-sm text-[rgb(var(--muted-foreground))]">
                    {participants.length} {isVietnamese ? "đang trong voice" : "in voice"}
                </span>
            </div>
            <p className="text-xs text-[rgb(var(--muted-foreground))]">
                {isVietnamese
                    ? "Mic tắt cho đến khi bạn chủ động tham gia. Chất lượng kết nối tùy thuộc vào mạng của từng người."
                    : "Your microphone stays off until you join. Connection quality depends on each participant's network."}
            </p>
            {error && <p role="status" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
            <div className="hidden">
                {Object.entries(remoteStreams).map(([id, stream]) => <RemoteAudio key={id} stream={stream} />)}
            </div>
        </div>
    );
}
