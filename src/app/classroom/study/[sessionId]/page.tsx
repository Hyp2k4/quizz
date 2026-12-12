"use client";

import { FormEvent, use, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Check, Send, Share2, Users } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { StudyVoiceChat } from "@/components/classroom/StudyVoiceChat";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { getQuizById, QuizData } from "@/services/quizService";
import {
    sendStudyMessage,
    StudyParticipant,
    StudyMessage,
    StudySession,
    StudySessionUpdate,
    submitStudyAnswer,
    subscribeToStudyParticipants,
    subscribeToStudyMessages,
    subscribeToStudySession,
    updateStudyParticipantPresence,
    updateStudySession,
    isVoiceSessionExpired
} from "@/services/classroomService";
import { toast } from "sonner";

export default function StudySessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
    const { sessionId } = use(params);
    const { user, loading: authLoading, login } = useAuth();
    const { language } = useLanguage();
    const isVietnamese = language === "vi";
    const [session, setSession] = useState<StudySession | null>(null);
    const [quiz, setQuiz] = useState<QuizData | null>(null);
    const [participants, setParticipants] = useState<StudyParticipant[]>([]);
    const [participantClock, setParticipantClock] = useState(Date.now());
    const [messages, setMessages] = useState<StudyMessage[]>([]);
    const [answer, setAnswer] = useState<string | string[]>("");
    const [messageText, setMessageText] = useState("");
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [submittingAnswer, setSubmittingAnswer] = useState(false);
    const [error, setError] = useState("");
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const isOwner = !!user && session?.ownerId === user.uid;
    const activeParticipants = useMemo(
        () => participants.filter(participant => {
            const lastActive = participant.lastActive?.toMillis();
            return typeof lastActive === "number" && participantClock - lastActive < 60_000;
        }),
        [participantClock, participants]
    );
    const question = useMemo(
        () => quiz?.questions?.[session?.currentQuestionIndex ?? -1] || null,
        [quiz, session?.currentQuestionIndex]
    );
    const canAnswerQuestion = !!session
        && !!question
        && session.status === "active"
        && !session.answerRevealed
        && (session.answererUserId ? session.answererUserId === user?.uid : isOwner);
    const activeSessionId = session?.id;
    const activeQuizId = session?.roomType === "voice" ? null : session?.quizId;
    const roomTitle = session?.roomTitle || session?.quizTitle || (
        session?.roomType === "voice"
            ? (isVietnamese ? "Phòng voice chat" : "Voice room")
            : (isVietnamese ? "Phòng trắc nghiệm" : "Quiz room")
    );

    useEffect(() => {
        if (authLoading) return;
        if (!user) {
            setLoading(false);
            return;
        }
        return subscribeToStudySession(sessionId, nextSession => {
            setSession(nextSession);
            setLoading(false);
            if (!nextSession) setError(isVietnamese ? "Không tìm thấy phòng học." : "Study room not found.");
        }, err => {
            console.error("Could not subscribe to study session:", err);
            setError(isVietnamese ? "Bạn không có quyền truy cập phòng này." : "You do not have access to this room.");
            setLoading(false);
        });
    }, [authLoading, isVietnamese, sessionId, user]);

    useEffect(() => {
        if (!session || !isOwner || !isVoiceSessionExpired(session)) return;
        void updateStudySession(session.id, {
            currentQuestionIndex: 0,
            answerRevealed: false,
            status: "ended"
        }).catch(error => {
            console.error("Could not expire voice study room:", error);
        });
    }, [isOwner, session]);

    useEffect(() => {
        if (!activeQuizId) return;
        let cancelled = false;
        getQuizById(activeQuizId).then(data => {
            if (!data) throw new Error("The selected quiz no longer exists.");
            if (!cancelled) setQuiz(data);
        }).catch(err => {
            console.error("Could not load study quiz:", err);
            if (!cancelled) setError(isVietnamese ? "Không thể tải bài trắc nghiệm." : "Could not load the quiz.");
        });
        return () => { cancelled = true; };
    }, [activeQuizId, isVietnamese]);

    useEffect(() => {
        if (!activeSessionId) return;
        return subscribeToStudyMessages(activeSessionId, setMessages, err => {
            console.error("Could not subscribe to study chat:", err);
            setError(isVietnamese ? "Không thể tải cuộc trò chuyện." : "Could not load room chat.");
        });
    }, [activeSessionId, isVietnamese]);

    useEffect(() => {
        if (!session?.id || session.roomType === "voice") {
            return;
        }
        return subscribeToStudyParticipants(session.id, setParticipants, err => {
            console.error("Could not subscribe to study participants:", err);
            setParticipants([]);
            toast.error(isVietnamese
                ? "Không thể tải danh sách người trong phòng. Hãy kiểm tra Firestore rules."
                : "Could not load room participants. Check the Firestore rules.");
        });
    }, [isVietnamese, session?.id, session?.roomType]);

    useEffect(() => {
        if (!session?.id || session.roomType === "voice") return;
        const timer = window.setInterval(() => setParticipantClock(Date.now()), 10_000);
        return () => window.clearInterval(timer);
    }, [session?.id, session?.roomType]);

    useEffect(() => {
        if (!session?.id || session.status !== "active" || session.roomType === "voice" || !user) return;
        let cancelled = false;
        let hasShownError = false;
        const publishPresence = async () => {
            try {
                await updateStudyParticipantPresence(
                    session.id,
                    user.uid,
                    user.displayName || user.email || (isVietnamese ? "Học viên" : "Student")
                );
            } catch (err) {
                if (!cancelled && !hasShownError) {
                    console.error("Could not update study participant presence:", err);
                    toast.error(isVietnamese
                        ? "Không thể cập nhật trạng thái tham gia. Hãy kiểm tra Firestore rules."
                        : "Could not update room presence. Check the Firestore rules.");
                    hasShownError = true;
                }
            }
        };
        const onVisibilityChange = () => {
            if (document.visibilityState === "visible") void publishPresence();
        };
        void publishPresence();
        const timer = window.setInterval(() => {
            if (document.visibilityState === "visible") void publishPresence();
        }, 20_000);
        document.addEventListener("visibilitychange", onVisibilityChange);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", onVisibilityChange);
        };
    }, [isVietnamese, session?.id, session?.roomType, session?.status, user]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    useEffect(() => {
        setAnswer(session?.currentAnswer ?? (question?.type === "multiple" ? [] : ""));
    }, [question?.id, question?.type, session?.currentAnswer]);

    const updateProgress = async (updates: StudySessionUpdate) => {
        if (!session || !isOwner) return;
        setBusy(true);
        try {
            await updateStudySession(session.id, updates);
        } catch (err) {
            console.error("Could not update study session:", err);
            toast.error(isVietnamese ? "Không thể cập nhật tiến độ." : "Could not update the study progress.");
        } finally {
            setBusy(false);
        }
    };

    const saveAnswer = async (nextAnswer: string | string[]) => {
        if (!session || !canAnswerQuestion) return false;
        setSubmittingAnswer(true);
        try {
            await submitStudyAnswer(session.id, nextAnswer);
            return true;
        } catch (err) {
            console.error("Could not submit the study answer:", err);
            toast.error(isVietnamese ? "Không thể gửi câu trả lời." : "Could not submit the answer.");
            return false;
        } finally {
            setSubmittingAnswer(false);
        }
    };

    const handleSubmitOpenAnswer = async () => {
        if (typeof answer !== "string" || !answer.trim()) {
            toast.warning(isVietnamese ? "Hãy nhập câu trả lời trước." : "Enter an answer first.");
            return;
        }
        if (await saveAnswer(answer.trim())) {
            toast.success(isVietnamese ? "Đã gửi câu trả lời cho cả phòng." : "Answer shared with the room.");
        }
    };

    const handleAssignAnswerer = (userId: string) => {
        if (!session || !isOwner) return;
        const participant = activeParticipants.find(item => item.userId === userId);
        if (userId && !participant && userId !== session.answererUserId) {
            toast.error(isVietnamese ? "Người này hiện không còn trong phòng." : "This participant is no longer in the room.");
            return;
        }
        void updateProgress({
            answererUserId: participant?.userId || null,
            answererName: participant?.userName || null,
            currentAnswer: question?.type === "multiple" ? [] : ""
        });
    };

    const handleSendMessage = async (event: FormEvent) => {
        event.preventDefault();
        if (!user || !messageText.trim() || busy) return;
        setBusy(true);
        try {
            await sendStudyMessage(
                sessionId,
                user.uid,
                user.displayName || user.email || (isVietnamese ? "Học viên" : "Student"),
                messageText
            );
            setMessageText("");
        } catch (err) {
            console.error("Could not send study message:", err);
            toast.error(isVietnamese ? "Không thể gửi tin nhắn." : "Could not send the message.");
        } finally {
            setBusy(false);
        }
    };

    const shareRoom = async () => {
        if (!session) return;
        const url = window.location.href;
        try {
            if (navigator.share) {
                await navigator.share({
                    title: roomTitle,
                    text: isVietnamese ? "Tham gia phòng cùng mình!" : "Join my room!",
                    url
                });
                return;
            }
        } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") return;
            console.error("Could not open the share dialog:", err);
        }
        try {
            await navigator.clipboard.writeText(url);
            toast.success(isVietnamese ? "Đã sao chép link phòng học." : "Study room link copied.");
        } catch (err) {
            console.error("Could not copy the study room link:", err);
            toast.error(isVietnamese ? "Không thể chia sẻ phòng. Hãy sao chép URL trên trình duyệt." : "Could not share the room. Copy the browser URL instead.");
        }
    };

    const toggleOption = (option: string) => {
        if (!canAnswerQuestion || session?.answerRevealed) return;
        let nextAnswer: string | string[];
        if (question?.type === "multiple") {
            const current = Array.isArray(answer) ? answer : [];
            nextAnswer = current.includes(option) ? current.filter(item => item !== option) : [...current, option];
        } else {
            nextAnswer = option;
        }
        setAnswer(nextAnswer);
        void saveAnswer(nextAnswer);
    };

    if (authLoading || loading) {
        return <div className="min-h-screen pt-32 text-center">{isVietnamese ? "Đang tải..." : "Loading..."}</div>;
    }

    if (!user) {
        return (
            <div className="min-h-screen bg-[rgb(var(--background))]">
                <Navbar />
                <main className="mx-auto max-w-xl px-4 pt-36 text-center">
                    <Card><CardContent className="p-8">
                        <p className="font-semibold">{isVietnamese ? "Đăng nhập để tham gia phòng học." : "Sign in to join this study room."}</p>
                        <Button className="mt-4" onClick={() => void login()}>
                            {isVietnamese ? "Đăng nhập với Google" : "Sign in with Google"}
                        </Button>
                    </CardContent></Card>
                </main>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[rgb(var(--background))]">
            <Navbar />
            <main className="mx-auto max-w-7xl space-y-6 px-4 pb-20 pt-32 md:px-6">
                <Link href="/classroom" className="inline-flex items-center gap-2 text-sm font-semibold text-sky-600 hover:underline">
                    <ArrowLeft className="h-4 w-4" />{isVietnamese ? "Quay lại lớp học" : "Back to classroom"}
                </Link>

                {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{error}</p>}

                {!session ? (
                    <Card><CardContent className="p-8 text-center">{isVietnamese ? "Phòng học không tồn tại hoặc bạn không có quyền truy cập." : "This room does not exist or you do not have access."}</CardContent></Card>
                ) : (
                    <>
                        <Card>
                            <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <p className="text-sm font-semibold text-sky-600">
                                        {session.roomType === "voice"
                                            ? (isVietnamese ? "VOICE CHAT CÙNG NHAU" : "GROUP VOICE CHAT")
                                            : (isVietnamese ? "TRẮC NGHIỆM CÙNG NHAU" : "GROUP QUIZ")}
                                    </p>
                                    <h1 className="mt-1 text-2xl font-black">{roomTitle}</h1>
                                    <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">
                                        {isVietnamese ? `Chủ phòng: ${session.ownerName}` : `Host: ${session.ownerName}`}
                                    </p>
                                    <p className="mt-1 text-xs text-[rgb(var(--muted-foreground))]">
                                        {isVietnamese ? "Ai có link và đăng nhập đều có thể tham gia." : "Anyone with the link can join after signing in."}
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-3">
                                    <div className="flex items-center gap-2 rounded-xl bg-[rgb(var(--secondary))] px-4 py-3">
                                        <Users className="h-5 w-5 text-sky-600" />
                                        <span className="font-semibold">
                                            {session.status === "active" && !isVoiceSessionExpired(session)
                                                ? (isVietnamese ? "Đang học" : "In progress")
                                                : (isVietnamese ? "Đã kết thúc" : "Ended")}
                                        </span>
                                    </div>
                                    <Button onClick={() => void shareRoom()} variant="outline" className="gap-2">
                                        <Share2 className="h-4 w-4" />{isVietnamese ? "Chia sẻ phòng" : "Share room"}
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>

                        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
                            <div className="space-y-6">
                                <Card>
                                    <CardContent className="p-6">
                                        {session.roomType === "voice" ? (
                                            <div className="space-y-5">
                                                <div>
                                                    <h2 className="text-xl font-bold">{isVietnamese ? "Phòng voice chat" : "Voice chat room"}</h2>
                                                    <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">
                                                        {isVietnamese ? "Bật mic khi bạn sẵn sàng trò chuyện. Phòng này không có bài trắc nghiệm." : "Turn on your mic when you're ready. This room has no quiz."}
                                                    </p>
                                                </div>
                                                {session.status === "active" && !isVoiceSessionExpired(session) ? (
                                                    <StudyVoiceChat
                                                        sessionId={sessionId}
                                                        userId={user.uid}
                                                        userName={user.displayName || user.email || (isVietnamese ? "Học viên" : "Student")}
                                                        language={language}
                                                        expiresAt={session.expiresAt?.toDate() || null}
                                                    />
                                                ) : (
                                                    <p className="text-sm font-semibold text-[rgb(var(--muted-foreground))]">
                                                        {isVietnamese ? "Chủ phòng đã kết thúc voice chat." : "The host ended this voice room."}
                                                    </p>
                                                )}
                                                {isOwner && session.status === "active" && !isVoiceSessionExpired(session) && (
                                                    <div className="flex justify-end border-t border-[rgb(var(--border))] pt-4">
                                                        <Button variant="outline" disabled={busy} onClick={() => void updateProgress({
                                                            currentQuestionIndex: 0,
                                                            answerRevealed: false,
                                                            status: "ended"
                                                        })}>
                                                            {isVietnamese ? "Kết thúc phòng" : "End room"}
                                                        </Button>
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <>
                                        {!quiz ? (
                                            <p>{isVietnamese ? "Đang tải bài học..." : "Loading quiz..."}</p>
                                        ) : !question ? (
                                            <div className="py-8 text-center">
                                                <Check className="mx-auto mb-3 h-10 w-10 text-emerald-500" />
                                                <h2 className="text-xl font-bold">{isVietnamese ? "Buổi học đã hoàn thành" : "Study session complete"}</h2>
                                            </div>
                                        ) : (
                                            <>
                                                <div className="mb-5 flex items-center justify-between gap-3">
                                                    <span className="rounded-full bg-sky-100 px-3 py-1 text-sm font-bold text-sky-800 dark:bg-sky-950 dark:text-sky-200">
                                                        {isVietnamese ? "Câu" : "Question"} {session.currentQuestionIndex + 1} / {quiz.questions.length}
                                                    </span>
                                                    <span className="text-sm text-[rgb(var(--muted-foreground))]">
                                                        {canAnswerQuestion
                                                            ? (isVietnamese ? "Bạn được chọn trả lời" : "You can answer this question")
                                                            : `${session.answererName || session.ownerName}${isVietnamese ? " đang trả lời" : " is answering"}`}
                                                    </span>
                                                </div>
                                                {isOwner && session.status === "active" && !session.answerRevealed && (
                                                    <div className="mb-5 rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--secondary))]/40 p-4">
                                                        <label htmlFor="study-answerer" className="mb-2 block text-sm font-semibold">
                                                            {isVietnamese ? "Chỉ định người trả lời câu này" : "Choose who answers this question"}
                                                        </label>
                                                        <select
                                                            id="study-answerer"
                                                            value={session.answererUserId || ""}
                                                            onChange={event => handleAssignAnswerer(event.target.value)}
                                                            disabled={busy}
                                                            className="h-11 w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] px-3"
                                                        >
                                                            <option value="">{isVietnamese ? "Chủ phòng trả lời" : "Host answers"}</option>
                                                            {session.answererUserId && !activeParticipants.some(participant => participant.userId === session.answererUserId) && (
                                                                <option value={session.answererUserId}>
                                                                    {session.answererName || (isVietnamese ? "Người học" : "Student")} ({isVietnamese ? "ngoại tuyến" : "offline"})
                                                                </option>
                                                            )}
                                                            {activeParticipants
                                                                .filter(participant => participant.userId !== session.ownerId)
                                                                .map(participant => (
                                                                    <option key={participant.userId} value={participant.userId}>{participant.userName}</option>
                                                                ))}
                                                        </select>
                                                        <p className="mt-2 text-xs text-[rgb(var(--muted-foreground))]">
                                                            {activeParticipants.filter(participant => participant.userId !== session.ownerId).length === 0
                                                                ? (isVietnamese ? "Chưa có học viên nào khác đang ở trong phòng." : "No other students are currently in the room.")
                                                                : (isVietnamese ? "Chỉ người được chỉ định mới chọn hoặc gửi đáp án." : "Only the selected person can choose or submit an answer.")}
                                                        </p>
                                                    </div>
                                                )}
                                                <h2 className="mb-5 text-lg font-bold" dangerouslySetInnerHTML={{ __html: question.text }} />
                                                {question.imageUrl && <Image src={question.imageUrl} alt="" width={800} height={500} unoptimized className="mb-5 max-h-80 w-auto rounded-xl object-contain" />}
                                                {question.type === "open" ? (
                                                    <div className="space-y-2">
                                                        <textarea
                                                            value={typeof answer === "string" ? answer : ""}
                                                            maxLength={4000}
                                                            onChange={event => canAnswerQuestion && setAnswer(event.target.value)}
                                                            readOnly={!canAnswerQuestion || session.answerRevealed}
                                                            placeholder={canAnswerQuestion
                                                                ? (isVietnamese ? "Nhập câu trả lời..." : "Enter your answer...")
                                                                : `${session.answererName || session.ownerName}${isVietnamese ? " đang nhập câu trả lời..." : " is entering an answer..."}`}
                                                            className="min-h-28 w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] p-3"
                                                        />
                                                        {canAnswerQuestion && !session.answerRevealed && (
                                                            <div className="flex justify-end">
                                                                <Button
                                                                    type="button"
                                                                    disabled={submittingAnswer || typeof answer !== "string" || !answer.trim()}
                                                                    onClick={() => void handleSubmitOpenAnswer()}
                                                                    className="gap-2"
                                                                >
                                                                    <Check className="h-4 w-4" />
                                                                    {isVietnamese ? "Gửi câu trả lời" : "Submit answer"}
                                                                </Button>
                                                            </div>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <div className="space-y-2">
                                                        {question.options?.map((option, index) => {
                                                            const selected = Array.isArray(answer) ? answer.includes(option) : answer === option;
                                                            const correct = session.answerRevealed && question.correctAnswer?.includes(option);
                                                            return (
                                                                <button
                                                                    type="button"
                                                                    key={`${index}-${option}`}
                                                                    disabled={!canAnswerQuestion || session.answerRevealed || submittingAnswer}
                                                                    onClick={() => toggleOption(option)}
                                                                    className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${correct ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30" : selected ? "border-sky-500 bg-sky-50 dark:bg-sky-950/30" : "border-[rgb(var(--border))]"} ${canAnswerQuestion && !session.answerRevealed ? "hover:bg-[rgb(var(--secondary))]" : ""}`}
                                                                >
                                                                    <span className="mt-0.5 h-4 w-4 shrink-0 rounded-full border border-current text-center text-xs">{selected ? "✓" : ""}</span>
                                                                    <span className="flex-1" dangerouslySetInnerHTML={{ __html: option }} />
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                                {session.answerRevealed && (
                                                    <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/20">
                                                        <p className="font-bold text-emerald-800 dark:text-emerald-300">{isVietnamese ? "Đáp án đúng" : "Correct answer"}</p>
                                                        {question.type === "open" ? (
                                                            <p className="mt-1">{question.correctAnswer?.[0] || (isVietnamese ? "Chưa có đáp án mẫu." : "No model answer provided.")}</p>
                                                        ) : (
                                                            <p className="mt-1">{question.correctAnswer?.join(", ") || (isVietnamese ? "Chưa có đáp án." : "No correct answer set.")}</p>
                                                        )}
                                                        {question.explanation && <p className="mt-2 text-sm">{question.explanation}</p>}
                                                    </div>
                                                )}
                                                {isOwner && session.status === "active" && (
                                                    <div className="mt-6 flex flex-wrap justify-between gap-3 border-t border-[rgb(var(--border))] pt-4">
                                                        <Button
                                                            variant="outline"
                                                            disabled={busy || session.currentQuestionIndex === 0}
                                                            onClick={() => void updateProgress({
                                                                currentQuestionIndex: session.currentQuestionIndex - 1,
                                                                answerRevealed: false,
                                                                status: "active",
                                                                answererUserId: null,
                                                                answererName: null,
                                                                currentAnswer: quiz.questions[session.currentQuestionIndex - 1]?.type === "multiple" ? [] : null
                                                            })}
                                                            className="gap-2"
                                                        >
                                                            <ArrowLeft className="h-4 w-4" />{isVietnamese ? "Câu trước" : "Previous"}
                                                        </Button>
                                                        <div className="flex flex-wrap gap-2">
                                                            <Button
                                                                variant="outline"
                                                                disabled={busy || session.answerRevealed}
                                                                onClick={() => void updateProgress({ currentQuestionIndex: session.currentQuestionIndex, answerRevealed: true, status: "active" })}
                                                            >
                                                                {isVietnamese ? "Hiện đáp án" : "Reveal answer"}
                                                            </Button>
                                                            <Button
                                                                disabled={busy}
                                                                onClick={() => void updateProgress({
                                                                    currentQuestionIndex: Math.min(session.currentQuestionIndex + 1, quiz.questions.length),
                                                                    answerRevealed: false,
                                                                    status: "active",
                                                                    answererUserId: null,
                                                                    answererName: null,
                                                                    currentAnswer: quiz.questions[session.currentQuestionIndex + 1]?.type === "multiple" ? [] : null
                                                                })}
                                                                className="gap-2"
                                                            >
                                                                {isVietnamese ? "Câu tiếp" : "Next"}<ArrowRight className="h-4 w-4" />
                                                            </Button>
                                                        </div>
                                                    </div>
                                                )}
                                                {session.status === "ended" && <p className="mt-5 text-center text-sm font-semibold text-[rgb(var(--muted-foreground))]">{isVietnamese ? "Chủ phòng đã kết thúc buổi học." : "The host ended this study session."}</p>}
                                            </>
                                        )}
                                        {isOwner && session.status === "active" && (
                                            <div className="mt-4 flex justify-end">
                                                <Button variant="outline" disabled={busy} onClick={() => void updateProgress({
                                                    currentQuestionIndex: quiz?.questions.length ?? session.currentQuestionIndex,
                                                    answerRevealed: false,
                                                    status: "ended"
                                                })}>
                                                    {isVietnamese ? "Kết thúc buổi học" : "End session"}
                                                </Button>
                                            </div>
                                        )}
                                            </>
                                        )}
                                    </CardContent>
                                </Card>
                            </div>

                            <Card className="flex min-h-[480px] flex-col">
                                <CardContent className="flex flex-1 flex-col p-5">
                                    {session.roomType !== "voice" && (
                                        <div className="mb-5 rounded-xl border border-[rgb(var(--border))] p-4">
                                            <h2 className="mb-2 font-bold">{isVietnamese ? "Voice chat" : "Voice chat"}</h2>
                                            {session.status === "active" ? (
                                                <StudyVoiceChat
                                                    sessionId={sessionId}
                                                    userId={user.uid}
                                                    userName={user.displayName || user.email || (isVietnamese ? "Học viên" : "Student")}
                                                    language={language}
                                                />
                                            ) : (
                                                <p className="text-sm text-[rgb(var(--muted-foreground))]">
                                                    {isVietnamese ? "Buổi học đã kết thúc, voice chat đã đóng." : "The study session has ended and voice chat is closed."}
                                                </p>
                                            )}
                                        </div>
                                    )}
                                    <h2 className="mb-4 font-bold">{isVietnamese ? "Trò chuyện" : "Room chat"}</h2>
                                    <div className="flex-1 space-y-3 overflow-y-auto rounded-xl bg-[rgb(var(--secondary))] p-3">
                                        {messages.map(message => (
                                            <div key={message.id} className={`max-w-[90%] rounded-xl bg-[rgb(var(--card))] p-3 ${message.userId === user.uid ? "ml-auto" : ""}`}>
                                                <p className="mb-1 text-xs font-bold text-sky-600">{message.userName}</p>
                                                <p className="whitespace-pre-wrap break-words text-sm">{message.text}</p>
                                            </div>
                                        ))}
                                        {messages.length === 0 && <p className="py-8 text-center text-sm text-[rgb(var(--muted-foreground))]">{isVietnamese ? "Hãy bắt đầu cuộc trò chuyện." : "Start the conversation."}</p>}
                                        <div ref={messagesEndRef} />
                                    </div>
                                    <form onSubmit={handleSendMessage} className="mt-3 flex gap-2">
                                        <input
                                            value={messageText}
                                            onChange={event => setMessageText(event.target.value)}
                                            maxLength={1000}
                                            placeholder={isVietnamese ? "Nhập tin nhắn..." : "Type a message..."}
                                            className="h-11 min-w-0 flex-1 rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] px-3"
                                        />
                                        <Button aria-label={isVietnamese ? "Gửi tin nhắn" : "Send message"} disabled={busy || !messageText.trim()} className="px-3">
                                            <Send className="h-4 w-4" />
                                        </Button>
                                    </form>
                                </CardContent>
                            </Card>
                        </div>
                    </>
                )}
            </main>
        </div>
    );
}
