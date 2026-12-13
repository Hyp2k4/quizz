"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { useEffect, useState, use, useRef } from "react";
import { getQuizById, saveQuizResult, QuizData, QuizResult, QuizChallenge, createNotification, getQuizLeaderboard, getChallengeLeaderboard, createQuizChallenge, subscribeToQuizChallenge, joinQuizChallenge, setQuizChallengeReady, verifyQuizAccessCode, reportQuestionIssue, recordQuizView, getQuizzesBySubject, getQuizResultById, syncSubjectWrongQuestions } from "@/services/quizService";
import { ReportDialog } from "@/components/quiz/ReportDialog";
import { AnswerRevealModeSelector, type AnswerRevealMode } from "@/components/quiz/AnswerRevealModeSelector";
import { Navbar } from "@/components/layout/Navbar";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent } from "@/components/ui/Card";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "sonner";
import { Trophy, CheckCircle, XCircle, AlertCircle, PlayCircle, Flame, Zap, Lock, Key, Layers, Flag, LogIn, ArrowLeft, BookOpen, RotateCcw, Lightbulb, Brain, Users, Clock3, Copy, Share2 } from "lucide-react";
import confetti from "canvas-confetti";
import { Character, Expression } from "@/components/character/Character";
import { motion, AnimatePresence } from "framer-motion";
import { submitClassAssignment } from "@/services/classroomService";
import { LustioMascot } from "@/components/character/LustioMascot";
import { normalizeQuestionNumber, shuffleQuestionsAndOptions } from "@/utils/questionShuffle";


import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

// Helper to format time
const formatTime = (ms: number, language: string = 'vi') => {
    const seconds = Math.floor(ms / 1000);
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
};

// Helper to compare arrays (for multiple choice)
const arraysEqual = (a: any[], b: any[]) => {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    const sortedA = [...a].sort();
    const sortedB = [...b].sort();
    return sortedA.every((val, index) => val === sortedB[index]);
};


function Leaderboard({ quizId, challengeId, language = 'vi', version = 0 }: { quizId: string, challengeId?: string | null, language?: string, version?: number }) {
    const [results, setResults] = useState<QuizResult[]>([]);

    useEffect(() => {
        const loadResults = challengeId
            ? getChallengeLeaderboard(challengeId)
            : getQuizLeaderboard(quizId);
        loadResults.then(setResults).catch(error => {
            console.error("Error loading leaderboard:", error);
            setResults([]);
        });
    }, [quizId, challengeId, version]);

    return (
        <div className="w-full max-w-sm mx-auto mt-8 bg-white dark:bg-white/5 rounded-xl p-4 shadow-inner">
            <h3 className="text-center font-bold mb-4 flex items-center justify-center gap-2">
                <Trophy className="h-4 w-4 text-yellow-500" /> {challengeId
                    ? (translateUI(language, 'Bảng xếp hạng thử thách', 'Challenge leaderboard'))
                    : (translateUI(language, 'Bảng xếp hạng', 'Leaderboard'))}
            </h3>
            <div className="space-y-2">
                {results.map((r, i) => (
                    <div key={r.id} className={`flex justify-between items-center text-sm p-2 rounded-lg ${i < 3 ? 'bg-yellow-500/10 border border-yellow-500/20' : ''}`}>
                        <div className="flex items-center gap-3">
                            <span className={`font-mono font-bold w-4 text-center ${i === 0 ? 'text-yellow-600' : i === 1 ? 'text-gray-400' : i === 2 ? 'text-amber-700' : 'text-gray-500'}`}>
                                {i + 1}
                            </span>
                            <span className="font-medium truncate max-w-[120px]">{r.userName}</span>
                        </div>
                        <div className="flex gap-3 text-xs text-[rgb(var(--muted-foreground))]">
                            <span className="font-bold text-[rgb(var(--foreground))]">{r.score}/{r.totalQuestions}</span>
                        </div>
                    </div>
                ))}
                {results.length === 0 && <p className="text-center text-xs text-gray-400">{translateUI(language, 'Hãy là người đầu tiên hoàn thành!', 'Be the first to finish!')}</p>}
            </div>
        </div>
    );
}

function QuestionTaker({
    question,
    index,
    selected,
    onChange,
    readOnly = false,
    isCorrect = undefined,
    onCheck,
    isRevealed = false,
    language = 'vi',
    onReport
}: {
    question: any,
    index: number,
    selected: string | string[],
    onChange: (val: string | string[]) => void,
    readOnly?: boolean,
    isCorrect?: boolean,
    onCheck?: (val?: any) => void,
    isRevealed?: boolean,
    language?: string,
    onReport?: () => void
}) {
    const [showHint, setShowHint] = useState(false);
    const isMultiple = question.type === 'multiple';
    const isOpen = question.type === 'open';

    const handleMultiChange = (opt: string, checked: boolean) => {
        if (readOnly || isRevealed) return;
        const current = Array.isArray(selected) ? selected : [];
        if (checked) {
            onChange([...current, opt]);
        } else {
            onChange(current.filter(i => i !== opt));
        }
    };

    const showResult = readOnly || isRevealed;

    let borderClass = "border-l-indigo-500";
    if (showResult && isCorrect === true) borderClass = "border-l-green-500 bg-green-50/10";
    if (showResult && isCorrect === false) borderClass = "border-l-red-500 bg-red-50/10";

    const isUnfinished = question.type !== 'open' && (!question.correctAnswer || question.correctAnswer.length === 0);

    return (
        <Card className={`mb-6 border-l-4 shadow-md transition-colors ${borderClass} ${isUnfinished ? 'opacity-50 grayscale-[0.5]' : ''}`}>
            <CardContent className="pt-6">
                <div className="flex gap-4">
                    <div className={`h-8 w-8 rounded-full flex items-center justify-center font-bold shrink-0 ${showResult && isCorrect !== undefined ? (isCorrect ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700') : 'bg-indigo-100 text-indigo-700'}`}>
                        {showResult && isCorrect !== undefined ? (isCorrect ? <CheckCircle className="h-5 w-5" /> : <XCircle className="h-5 w-5" />) : index + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-lg mb-4 break-words" dangerouslySetInnerHTML={{ __html: normalizeQuestionNumber(question.text) }}></h3>
                        
                        {question.imageUrl && (
                            <div className="mb-6 rounded-2xl overflow-hidden bg-zinc-50 border border-zinc-100 dark:border-zinc-800">
                                <img src={question.imageUrl} alt="Question media" className="max-h-[400px] w-auto mx-auto object-contain" />
                            </div>
                        )}

                        <div className="space-y-3">
                            {isOpen ? (
                                <div className="space-y-2">
                                    <textarea
                                        className="w-full p-3 rounded-lg border bg-white dark:bg-black/20 min-h-[100px]"
                                        placeholder={translateUI(language, "Nhập câu trả lời của bạn vào đây...", "Type your answer here...")}
                                        value={selected as string || ''}
                                        onChange={(e) => !showResult && onChange(e.target.value)}
                                        disabled={showResult}
                                    />
                                    {onCheck && !showResult && (selected as string)?.length > 0 && (
                                        <div className="flex justify-end">
                                            <Button size="sm" onClick={() => onCheck(selected)} className="rounded-full">
                                                {translateUI(language, 'Hiện đáp án mẫu', 'Show model answer')}
                                            </Button>
                                        </div>
                                    )}
                                    {showResult && (
                                        <div className="space-y-4 pt-2">
                                            <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                                                {translateUI(language, "Câu tự luận không được chấm tự động.", "Open-ended answers are not auto-graded.")}
                                            </p>
                                            {question.answerImageUrl && (
                                                <div className="rounded-2xl overflow-hidden bg-zinc-50 border border-zinc-100 dark:border-zinc-800">
                                                    <img src={question.answerImageUrl} alt="Answer media" className="max-h-[300px] w-auto mx-auto object-contain" />
                                                </div>
                                            )}
                                            <div className="text-sm text-[rgb(var(--muted-foreground))]">
                                                <strong>{translateUI(language, 'Đáp án mẫu', 'Model Answer')}:</strong> <span dangerouslySetInnerHTML={{ __html: question.correctAnswer?.[0] || (language === "vi" ? "Chưa có đáp án mẫu" : "No model answer provided") }} />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                question.options?.map((opt: string, i: number) => {
                                    const isSelected = isMultiple
                                        ? (selected as string[])?.includes(opt)
                                        : selected === opt;

                                    const isActuallyCorrect = showResult && (isMultiple
                                        ? question.correctAnswer?.includes(opt)
                                        : question.correctAnswer?.[0] === opt);

                                    let optionClass = `flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${showResult ? 'cursor-default' : 'hover:bg-indigo-50 dark:hover:bg-zinc-800'}`;

                                    if (showResult) {
                                        if (isActuallyCorrect) {
                                            optionClass += " border-green-500 bg-green-50 dark:bg-green-900/20 ";
                                        } else if (isSelected) {
                                            optionClass += " border-red-500 bg-red-50 dark:bg-red-900/20 ";
                                        } else {
                                            optionClass += " border-transparent bg-zinc-100 dark:bg-zinc-800 opacity-50 ";
                                        }
                                    } else if (isSelected) {
                                        optionClass += " border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20 ";
                                    } else {
                                        optionClass += " border-transparent bg-zinc-100 dark:bg-zinc-800 ";
                                    }

                                    return (
                                        <label
                                            key={i}
                                            className={optionClass}
                                        >
                                            <input
                                                type={isMultiple ? "checkbox" : "radio"}
                                                name={`question-${index}`}
                                                className="w-4 h-4 text-indigo-600 focus:ring-indigo-500 shrink-0 mt-0.5"
                                                checked={!!isSelected}
                                                onChange={() => {
                                                    if (!showResult) {
                                                        if (isMultiple) {
                                                            handleMultiChange(opt, !isSelected);
                                                        } else {
                                                            onChange(opt);
                                                            if (onCheck) onCheck(opt);
                                                        }
                                                    }
                                                }}
                                                disabled={showResult}
                                            />
                                            <div className="flex-1 flex items-start justify-between gap-2">
                                                <span className="text-sm break-words" dangerouslySetInnerHTML={{ __html: opt }} />
                                                {showResult && (
                                                    isActuallyCorrect ? (
                                                        <CheckCircle className="h-4 w-4 text-green-600 shrink-0 mt-0.5" />
                                                    ) : isSelected ? (
                                                        <XCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                                                    ) : null
                                                )}
                                            </div>
                                        </label>
                                    );
                                })
                            )}
                        </div>

                        {showResult && !isOpen && (
                            <motion.div
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="mt-6 p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-900/10 border border-indigo-100 dark:border-indigo-800"
                            >
                                <div className="flex items-center gap-2 mb-2 text-indigo-600 dark:text-indigo-400 font-bold text-sm">
                                    <AlertCircle className="h-4 w-4" />
                                    {translateUI(language, 'Đáp án đúng', 'Correct answer')}
                                </div>
                                <div className="text-sm space-y-2">
                                    <p className="font-semibold">
                                        {Array.isArray(question.correctAnswer) ? question.correctAnswer.join(", ") : question.correctAnswer}
                                    </p>
                                    {question.explanation && (
                                        <p className="text-zinc-600 dark:text-zinc-400 italic">"{question.explanation}"</p>
                                    )}
                                </div>
                            </motion.div>
                        )}

                        {question.hint && !showResult && (
                            <div className="mt-4">
                                {!showHint ? (
                                    <Button 
                                        variant="outline" 
                                        size="sm" 
                                        onClick={() => setShowHint(true)}
                                        className="text-amber-600 border-amber-200 hover:bg-amber-50 dark:hover:bg-amber-900/20 rounded-full flex items-center gap-2 font-bold shadow-sm"
                                    >
                                        <Lightbulb className="h-4 w-4" />
                                        {translateUI(language, 'Gợi ý thông minh', 'Smart Hint')}
                                    </Button>
                                ) : (
                                    <motion.div 
                                        initial={{ opacity: 0, y: -10 }} 
                                        animate={{ opacity: 1, y: 0 }}
                                        className="p-4 bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800/50 rounded-2xl flex gap-3 shadow-sm"
                                    >
                                        <div className="h-8 w-8 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center shrink-0">
                                            <Lightbulb className="h-5 w-5 text-amber-600" />
                                        </div>
                                        <div>
                                            <h4 className="font-bold text-amber-800 dark:text-amber-500 mb-1 text-sm">
                                                {translateUI(language, 'Gợi ý', 'Hint')}
                                            </h4>
                                            <p className="text-sm text-amber-900/80 dark:text-amber-200/80 leading-relaxed font-medium">
                                                {question.hint}
                                            </p>
                                        </div>
                                    </motion.div>
                                )}
                            </div>
                        )}

                        {onCheck && isMultiple && !showResult && (selected as string[])?.length > 0 && (
                            <div className="mt-4 flex justify-end">
                                <Button size="sm" variant="secondary" onClick={() => onCheck(selected)} className="rounded-full">
                                    {translateUI(language, 'Xác nhận đáp án', 'Confirm Answer')}
                                </Button>
                            </div>
                        )}
                        {showResult && !isCorrect && question.explanation && (
                            <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-900/20 text-blue-800 dark:text-blue-200 rounded-lg text-sm flex gap-2">
                                <AlertCircle className="h-5 w-5 shrink-0" />
                                <div>
                                    <span className="font-bold">{translateUI(language, 'Giải thích', 'Explanation')}:</span> {question.explanation}
                                </div>
                            </div>
                        )}
                        <div className="mt-4 flex justify-end">
                            <Button 
                                size="sm" 
                                variant="ghost" 
                                onClick={onReport}
                                className="text-zinc-400 hover:text-red-500 gap-1 rounded-full px-3"
                            >
                                <Flag className="h-4 w-4" />
                                {translateUI(language, 'Báo cáo / Nhận xét', 'Report / Comment')}
                            </Button>
                        </div>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

// Result Graph Component
function ScorePath({ score, total, language = 'vi' }: { score: number, total: number, language?: string }) {
    const percentage = total > 0 ? Math.round((score / total) * 100) : 0;

    return (
        <div className="py-8 text-center space-y-6 w-full max-w-md mx-auto">
            <div className="relative h-4 bg-gray-200 rounded-full w-full overflow-hidden">
                <div
                    className="absolute top-0 left-0 h-full bg-gradient-to-r from-red-500 via-yellow-500 to-green-500 transition-all duration-1000 ease-out"
                    style={{ width: `${percentage}%` }}
                />
            </div>
            <div className="flex justify-between text-xs font-mono text-gray-400 mt-1">
                <span>0%</span>
                <span>50%</span>
                <span>100%</span>
            </div>

            <div className="flex items-center justify-center gap-4">
                <div className="text-center">
                    <p className="text-sm text-gray-500">{translateUI(language, 'Số câu đúng', 'Correct Answers')}</p>
                    <p className="text-4xl font-bold">{score} <span className="text-lg text-gray-400">/ {total}</span></p>
                </div>
                <div className="h-12 w-[1px] bg-gray-300" />
                <div className="text-center">
                    <p className="text-sm text-gray-500">{translateUI(language, 'Điểm của bạn', 'Your Score')}</p>
                    <p className={`text-4xl font-bold ${percentage >= 80 ? 'text-green-600' : percentage >= 50 ? 'text-yellow-600' : 'text-red-600'}`}>
                        {total > 0 ? percentage : "—"}
                    </p>
                </div>
            </div>
            {total === 0 && (
                <p className="text-sm text-gray-500">
                    {translateUI(language, "Bài này không có câu được chấm tự động.", "This quiz has no automatically graded questions.")}
                </p>
            )}
        </div>
    )
}

export default function CourseDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const router = useRouter();
    const { user, userData, guestName, setGuestName, login, refreshUserData } = useAuth();
    const { t, language } = useLanguage();
    const [quiz, setQuiz] = useState<QuizData | null>(null);
    const [loading, setLoading] = useState(true);
    const [tempName, setTempName] = useState("");

    const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [score, setScore] = useState(0);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [unansweredCount, setUnansweredCount] = useState(0);
    const [revealed, setRevealed] = useState<Record<number, boolean>>({});

    const [reportOpen, setReportOpen] = useState(false);
    const [reportingIndex, setReportingIndex] = useState<number | null>(null);

    // New state for starting the quiz
    const [isReadyToStart, setIsReadyToStart] = useState(false);
    const [leaderboardVersion, setLeaderboardVersion] = useState(0);
    const [challengeContext, setChallengeContext] = useState<{ quizId: string; challengeId: string } | null>(null);
    const [challengeRoom, setChallengeRoom] = useState<QuizChallenge | null>(null);
    const [challengeLoading, setChallengeLoading] = useState(false);
    const [challengeError, setChallengeError] = useState(false);
    const [challengeBusy, setChallengeBusy] = useState(false);
    const [challengeUrl, setChallengeUrl] = useState("");
    const [assignmentId, setAssignmentId] = useState<string | null>(null);
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [answerRevealMode, setAnswerRevealMode] = useState<AnswerRevealMode>("after-submit");

    // Private Access State
    const [isAccessGranted, setIsAccessGranted] = useState(false);
    const [inputCode, setInputCode] = useState("");
    const [isVerifying, setIsVerifying] = useState(false);

    // Timer State
    const [startTime, setStartTime] = useState<number | null>(null);
    const [elapsedTime, setElapsedTime] = useState(0); // for display only
    const [finalTimeMs, setFinalTimeMs] = useState(0);
    const [relatedQuizzes, setRelatedQuizzes] = useState<QuizData[]>([]);
    const [wrongQuestionIndices, setWrongQuestionIndices] = useState<number[]>([]);
    const [isRetakeMode, setIsRetakeMode] = useState(false);
    const [originalQuestions, setOriginalQuestions] = useState<any[]>([]);
    const scoredQuestionCount = quiz?.questions.filter(question => question.type !== "open").length ?? 0;
    const progressStorageKey = `lustio:course-quiz-progress:${id}:${assignmentId || "regular"}`;
    const [resumeProgress, setResumeProgress] = useState<{
        questions: QuizData["questions"];
        answers: typeof answers;
        revealed: typeof revealed;
        currentQuestionIndex: number;
        answerRevealMode: AnswerRevealMode;
        elapsedTime: number;
    } | null>(null);
    const [resumeDialogOpen, setResumeDialogOpen] = useState(false);
    const resumeActionRef = useRef(false);
    const checkedProgressKeyRef = useRef<string | null>(null);

    // Access Check
    const hasAccess = !!user || (!!guestName && !assignmentId);
    const activeChallengeId = challengeContext?.quizId === id ? challengeContext.challengeId : null;

    // Fetch Quiz
    useEffect(() => {
        async function fetch() {
            try {
                if (id) {
                    const data = await getQuizById(id);
                    if (data) {
                        // Filter out questions with no correct answers for users
                        let finalQuestions = data.questions.filter(q =>
                            q.type === 'open' || (q.correctAnswer && q.correctAnswer.length > 0)
                        );
                        setOriginalQuestions(finalQuestions);

                        // Check for review mode
                        const queryParams = new URLSearchParams(window.location.search);
                        const mode = queryParams.get('mode');
                        const resultId = queryParams.get('resultId');
                        setAssignmentId(queryParams.get('assignmentId'));

                        if (mode === 'review' && resultId) {
                            const result = await getQuizResultById(resultId);
                            if (result && result.wrongQuestions && result.wrongQuestions.length > 0) {
                                finalQuestions = result.wrongQuestions;
                                setIsRetakeMode(true);
                                setIsReadyToStart(true);
                            }
                        }

                        setQuiz({ ...data, questions: shuffleQuestionsAndOptions(finalQuestions, data.shuffleOptions ?? true) });
                        
                        // Check if access is automatically granted
                        const isOwner = user && data.userId === user.uid;
                        const isCollab = user && data.collaborators?.includes(user.email || "");
                            if (isOwner || isCollab || data.visibility === 'public') {
                                setIsAccessGranted(true);
                            }

                            // Fetch related quizzes if subject exists
                            if (data.subject) {
                                getQuizzesBySubject(data.subject, data.id).then(setRelatedQuizzes);
                            }
                        }
                        setLoading(false);
                }
            } catch (err) {
                console.error(err);
                setLoading(false);
            }
        }
        fetch();
    }, [id, user]);

    useEffect(() => {
        if (
            loading
            || !quiz
            || !hasAccess
            || activeChallengeId
            || isRetakeMode
            || checkedProgressKeyRef.current === progressStorageKey
        ) return;
        checkedProgressKeyRef.current = progressStorageKey;

        try {
            const storedProgress = localStorage.getItem(progressStorageKey);
            if (!storedProgress) return;

            const progress = JSON.parse(storedProgress);
            if (!Array.isArray(progress.questions) || progress.questions.length === 0) {
                localStorage.removeItem(progressStorageKey);
                return;
            }

            setResumeProgress(progress);
            setResumeDialogOpen(true);
        } catch (error) {
            console.error("Error reading saved quiz progress:", error);
            localStorage.removeItem(progressStorageKey);
        }
    }, [loading, quiz, hasAccess, activeChallengeId, isRetakeMode, progressStorageKey]);

    useEffect(() => {
        if (!quiz || !hasAccess || !isReadyToStart || isSubmitted || activeChallengeId || isRetakeMode) return;
        try {
            localStorage.setItem(progressStorageKey, JSON.stringify({
                questions: quiz.questions,
                answers,
                revealed,
                currentQuestionIndex,
                answerRevealMode,
                elapsedTime
            }));
        } catch (error) {
            console.error("Error saving quiz progress:", error);
        }
    }, [quiz, hasAccess, isReadyToStart, isSubmitted, activeChallengeId, isRetakeMode, progressStorageKey, answers, revealed, currentQuestionIndex, answerRevealMode, elapsedTime]);

    useEffect(() => {
        const requestedChallengeId = new URLSearchParams(window.location.search).get("challenge");
        if (requestedChallengeId) {
            setChallengeLoading(true);
            setChallengeError(false);
            setChallengeContext({ quizId: id, challengeId: requestedChallengeId });
            setChallengeUrl(window.location.href);
            setIsReadyToStart(false);
        }
    }, [id]);

    useEffect(() => {
        const challengeId = challengeContext?.quizId === id ? challengeContext.challengeId : null;
        if (!challengeId) return;

        setChallengeLoading(true);
        setChallengeError(false);
        return subscribeToQuizChallenge(
            challengeId,
            challenge => {
                if (!challenge || challenge.quizId !== id) {
                    setChallengeRoom(null);
                    setChallengeError(true);
                    setChallengeLoading(false);
                    return;
                }

                setChallengeRoom(challenge);
                setIsReadyToStart(
                    challenge.status === "started"
                    && challenge.creatorReady
                    && challenge.opponentReady
                );
                setChallengeLoading(false);
            },
            error => {
                console.error("Could not subscribe to quiz challenge:", error);
                setChallengeError(true);
                setChallengeLoading(false);
            }
        );
    }, [challengeContext?.challengeId, challengeContext?.quizId, id]);


    // Record view only once when quiz is loaded AND user is logged in
    useEffect(() => {
        if (quiz?.id && user) {
            recordQuizView(quiz.id, user.uid, user.displayName || "Student", user.email || undefined);
        }
    }, [quiz?.id, user]);

    // Auto-fill code from URL
    useEffect(() => {
        const queryParams = new URLSearchParams(window.location.search);
        const codeFromUrl = queryParams.get('code');
        if (codeFromUrl && !isAccessGranted) {
            setInputCode(codeFromUrl.toUpperCase());
            // Small delay to ensure quiz is loaded before verifying
            const timer = setTimeout(() => {
                if (quiz?.id) {
                    verifyQuizAccessCode(quiz.id, codeFromUrl.toUpperCase()).then(isValid => {
                        if (isValid) setIsAccessGranted(true);
                    });
                }
            }, 500);
            return () => clearTimeout(timer);
        }
    }, [quiz?.id, isAccessGranted]);

    // Timer Effect
    useEffect(() => {
        let interval: NodeJS.Timeout;
        if (quiz && hasAccess && isReadyToStart && !isSubmitted && !startTime) {
            setStartTime(Date.now());
        }

        if (startTime && !isSubmitted) {
            interval = setInterval(() => {
                setElapsedTime(Date.now() - startTime);
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [quiz, hasAccess, startTime, isSubmitted, isReadyToStart]);

    useEffect(() => {
        const questionCount = quiz?.questions.length ?? 0;
        if (!hasAccess || !isReadyToStart || isSubmitted || confirmOpen || questionCount === 0) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            const target = event.target;
            if (
                target instanceof HTMLElement &&
                target.closest("textarea, select, [contenteditable='true'], input:not([type='radio']):not([type='checkbox'])")
            ) {
                return;
            }

            if (event.key === "ArrowRight") {
                event.preventDefault();
                setCurrentQuestionIndex(index => Math.min(questionCount - 1, index + 1));
            } else if (event.key === "ArrowLeft") {
                event.preventDefault();
                setCurrentQuestionIndex(index => Math.max(0, index - 1));
            } else if (/^[1-4]$/.test(event.key)) {
                if (answerRevealMode === "immediate" && revealed[currentQuestionIndex]) return;
                const question = quiz?.questions[currentQuestionIndex];
                const option = question?.options?.[Number(event.key) - 1];
                if (!question || question.type === "open" || option === undefined) return;

                event.preventDefault();
                if (question.type === "multiple") {
                    setAnswers(prev => {
                        const selected = Array.isArray(prev[currentQuestionIndex])
                            ? prev[currentQuestionIndex] as string[]
                            : [];
                        return {
                            ...prev,
                            [currentQuestionIndex]: selected.includes(option)
                                ? selected.filter(answer => answer !== option)
                                : [...selected, option]
                        };
                    });
                } else {
                    setAnswers(prev => ({ ...prev, [currentQuestionIndex]: option }));
                    if (answerRevealMode === "immediate") {
                        setRevealed(prev => ({ ...prev, [currentQuestionIndex]: true }));
                    }
                }
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [quiz, currentQuestionIndex, answerRevealMode, revealed, hasAccess, isReadyToStart, isSubmitted, confirmOpen]);



    const handleJoinAsGuest = () => {
        if (tempName.trim()) setGuestName(tempName);
    };

    const handleCreateChallenge = async () => {
        if (!user || !quiz?.id) {
            toast.error(translateUI(language, 'Đăng nhập để tạo thử thách.', 'Sign in to create a challenge.'));
            return;
        }
        setChallengeBusy(true);
        try {
            const newChallengeId = await createQuizChallenge(
                quiz.id,
                quiz.title,
                user.uid,
                user.displayName || user.email || 'Student'
            );
            const url = `${window.location.origin}/courses/${quiz.id}?challenge=${newChallengeId}`;
            setChallengeLoading(true);
            setChallengeError(false);
            setChallengeContext({ quizId: quiz.id, challengeId: newChallengeId });
            setChallengeUrl(url);
            try {
                await navigator.clipboard.writeText(url);
                toast.success(translateUI(language, 'Đã tạo phòng chờ và sao chép lời mời!', 'Waiting room created and invite link copied!'));
            } catch (copyError) {
                console.error('Could not copy challenge link:', copyError);
                toast.success(translateUI(language, 'Đã tạo phòng chờ. Sao chép liên kết để mời bạn.', 'Waiting room created. Copy the link to invite your friend.'));
            }
        } catch (error) {
            console.error('Error creating challenge:', error);
            toast.error(translateUI(language, 'Không thể tạo thử thách. Vui lòng thử lại.', 'Could not create challenge. Please try again.'));
        } finally {
            setChallengeBusy(false);
        }
    };

    const handleJoinChallenge = async () => {
        if (!user || !activeChallengeId) return;
        setChallengeBusy(true);
        try {
            await joinQuizChallenge(
                activeChallengeId,
                user.uid,
                user.displayName || user.email || (translateUI(language, "Người chơi", "Player"))
            );
            toast.success(translateUI(language, "Bạn đã vào phòng chờ.", "You joined the waiting room."));
        } catch (error) {
            console.error("Could not join quiz challenge:", error);
            toast.error(error instanceof Error && error.message === "Challenge is full"
                ? (translateUI(language, "Phòng chờ đã đủ người.", "This waiting room is full."))
                : (translateUI(language, "Không thể vào phòng chờ. Hãy thử lại.", "Could not join the waiting room. Please try again.")));
        } finally {
            setChallengeBusy(false);
        }
    };

    const handleChallengeReady = async () => {
        if (!user || !activeChallengeId) return;
        const isCreator = user.uid === challengeRoom?.creatorId;
        const isOpponent = user.uid === challengeRoom?.opponentId;
        if (!isCreator && !isOpponent) return;
        const ready = isCreator ? challengeRoom?.creatorReady : challengeRoom?.opponentReady;
        setChallengeBusy(true);
        try {
            await setQuizChallengeReady(activeChallengeId, user.uid, !ready);
        } catch (error) {
            console.error("Could not update challenge readiness:", error);
            toast.error(translateUI(language, "Không thể cập nhật trạng thái sẵn sàng.", "Could not update your ready status."));
        } finally {
            setChallengeBusy(false);
        }
    };

    const handleCopyChallengeLink = async () => {
        if (!challengeUrl) return;
        try {
            await navigator.clipboard.writeText(challengeUrl);
            toast.success(translateUI(language, "Đã sao chép liên kết mời.", "Invite link copied."));
        } catch (error) {
            console.error("Could not copy challenge link:", error);
            toast.error(translateUI(language, "Không thể sao chép liên kết.", "Could not copy the invite link."));
        }
    };

    const handleShareChallengeLink = async () => {
        if (!challengeUrl) return;
        if (!navigator.share) {
            await handleCopyChallengeLink();
            return;
        }

        try {
            await navigator.share({
                title: quiz?.title || (translateUI(language, "Thách đấu quiz", "Quiz challenge")),
                text: translateUI(language, "Tham gia phòng thách đấu với mình nhé!", "Join my quiz challenge!"),
                url: challengeUrl
            });
        } catch (error) {
            if (error instanceof Error && error.name === "AbortError") return;
            console.error("Could not share challenge link:", error);
            toast.error(translateUI(language, "Không thể chia sẻ liên kết.", "Could not share the invite link."));
        }
    };

    const handleVerifyCode = async () => {
        if (!quiz?.id || !inputCode.trim()) return;
        setIsVerifying(true);
        try {
            const isValid = await verifyQuizAccessCode(quiz.id, inputCode.trim().toUpperCase());
            if (isValid) {
                setIsAccessGranted(true);
                toast.success(translateUI(language, "Mã truy cập chính xác!", "Correct access code!"));
            } else {
                toast.error(t.visibility.invalidCode);
            }
        } catch (error) {
            toast.error(translateUI(language, "Lỗi khi xác thực mã", "Error authenticating code"));
        } finally {
            setIsVerifying(false);
        }
    };

    const handleAnswer = (qIndex: number, val: string | string[]) => {
        if (isSubmitted) return;
        setAnswers(prev => ({ ...prev, [qIndex]: val }));
    };



    const onPreSubmit = () => {
        if (!quiz) return;
        const total = quiz.questions.length;
        // Answered is questions that have an entry in answers
        const answeredCount = Object.keys(answers).length;
        const missing = total - answeredCount;

        setUnansweredCount(missing);
        setConfirmOpen(true);
    };

    const handleSubmit = async () => {
        if (!quiz) return;

        try {
            localStorage.removeItem(progressStorageKey);
        } catch (error) {
            console.error("Error clearing saved quiz progress:", error);
        }

        const infoTime = startTime ? Date.now() - startTime : 0;
        setFinalTimeMs(infoTime);

        let calculatedScore = 0;
        const totalScoredQuestions = quiz.questions.filter(question => question.type !== "open").length;
        const wrongIndices: number[] = [];
        quiz.questions.forEach((q, index) => {
            if (q.type === "open") return;
            const userAns = answers[index];
            const correctArr = Array.isArray(q.correctAnswer) ? q.correctAnswer : [q.correctAnswer || ""];
            const isItemCorrect = q.type === 'multiple'
                ? arraysEqual(userAns as string[], correctArr)
                : correctArr.includes(userAns as string);

            if (isItemCorrect) {
                calculatedScore++;
            } else {
                wrongIndices.push(index);
            }
        });

        setScore(calculatedScore);
        setWrongQuestionIndices(wrongIndices);
        
        // Reveal ALL answers for final result
        const allRevealed: Record<number, boolean> = {};
        quiz.questions.forEach((_, i) => {
            allRevealed[i] = true;
        });
        setRevealed(allRevealed);
        
        setIsSubmitted(true);

        toast.success(`Quiz submitted! Score: ${calculatedScore}/${totalScoredQuestions}`);
        window.scrollTo({ top: 0, behavior: 'smooth' });

        // Save Result
        const wrongQuestions = quiz.questions.filter((_, i) => wrongIndices.includes(i));
        await saveQuizResult({
            quizId: id as string,
            userId: user?.uid || "guest",
            userName: user?.displayName || guestName || "Guest",
            score: calculatedScore,
            totalQuestions: totalScoredQuestions,
            timeTakenMs: infoTime,
            wrongQuestions: wrongQuestions,
            subject: quiz.subject,
            quizTitle: quiz.title,
            ...(activeChallengeId ? { challengeId: activeChallengeId } : {})
        });

        if (assignmentId && user) {
            try {
                await submitClassAssignment({
                    assignmentId,
                    quizId: id,
                    userId: user.uid,
                    userName: user.displayName || user.email || "Student",
                    score: calculatedScore,
                    totalQuestions: totalScoredQuestions,
                    timeTakenMs: infoTime
                });
                toast.success(translateUI(language, 'Đã ghi nhận kết quả nộp bài.', 'Assignment submission recorded.'));
            } catch (error) {
                console.error("Could not save assignment submission:", error);
                toast.error(translateUI(language, 'Kết quả bài trắc nghiệm đã lưu nhưng chưa ghi nhận vào lớp. Hãy thử nộp lại trước hạn.', 'Your quiz result was saved, but the class submission was not recorded. Retry before the deadline.'));
            }
        }

        // Trigger leaderboard refresh
        setLeaderboardVersion(prev => prev + 1);

        // Sync Subject Wrong Questions (Global Pool)
        if (user && quiz.subject) {
            const results = quiz.questions.flatMap((q, i) => q.type === "open" ? [] : [{
                question: q,
                isCorrect: !wrongIndices.includes(i)
            }]);
            if (results.length) await syncSubjectWrongQuestions(user.uid, quiz.subject, results);
        }

        // Create notification for course owner
        if (quiz.userId) {
            await createNotification({
                userId: quiz.userId,
                type: 'quiz_complete',
                title: translateUI(language, 'Monkey Quizzes: Có người hoàn thành bài thi!', 'Monkey Quizzes: Quiz Completed!'),
                message: `${user?.displayName || guestName || (translateUI(language, "Khách", "Guest"))} ${translateUI(language, 'vừa hoàn thành', 'just completed')} "${quiz.title}" ${translateUI(language, 'với số điểm', 'with score')} ${calculatedScore}/${totalScoredQuestions}`,
                link: `/courses/${id}`
            });
        }

        // Award Monkoins
        if (user && userData) {
            const earnedCoins = totalScoredQuestions > 0
                ? Math.round((calculatedScore / totalScoredQuestions) * 1000)
                : 0;
            if (earnedCoins > 0) {
                try {
                    const { earnMonkoins } = await import("@/services/monkoinService");
                    await earnMonkoins(earnedCoins, `course:${id}:${crypto.randomUUID()}`);
                    if (refreshUserData) await refreshUserData();
                    toast.success(translateUI(language, "Bạn nhận được {__AI_UI_0__} Monkoins!", "You earned {__AI_UI_0__} Monkoins!", [(earnedCoins)], [(earnedCoins)]));
                } catch (err) {
                    console.error("Error adding coins", err);
                }
            }
        }
    };

    const handleRetakeWrong = () => {
        if (!quiz || wrongQuestionIndices.length === 0) return;

        try {
            localStorage.removeItem(progressStorageKey);
        } catch (error) {
            console.error("Error clearing saved quiz progress:", error);
        }
        
        const wrongQuestions = quiz.questions.filter((_, i) => wrongQuestionIndices.includes(i));
        
        setQuiz(prev => prev ? { ...prev, questions: shuffleQuestionsAndOptions(wrongQuestions, prev.shuffleOptions ?? true) } : null);
        setAnswers({});
        setIsSubmitted(false);
        setScore(0);
        setRevealed({});
        setStartTime(Date.now());
        setElapsedTime(0);
        setWrongQuestionIndices([]);
        setCurrentQuestionIndex(0);
        setIsRetakeMode(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleRestartFull = () => {
        if (!quiz) return;

        try {
            localStorage.removeItem(progressStorageKey);
        } catch (error) {
            console.error("Error clearing saved quiz progress:", error);
        }

        setQuiz(prev => prev ? { ...prev, questions: shuffleQuestionsAndOptions(originalQuestions, prev.shuffleOptions ?? true) } : null);
        setAnswers({});
        setIsSubmitted(false);
        setScore(0);
        setRevealed({});
        setStartTime(Date.now());
        setElapsedTime(0);
        setWrongQuestionIndices([]);
        setCurrentQuestionIndex(0);
        setIsRetakeMode(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleReportSubmit = async (reason: string) => {
        if (!quiz || reportingIndex === null) return;
        const q = quiz.questions[reportingIndex];

        try {
            await reportQuestionIssue({
                quizId: id as string,
                quizTitle: quiz.title,
                questionText: q.text,
                questionIndex: reportingIndex,
                questionId: q.id,
                reason,
                userId: user?.uid || "guest",
                userName: user?.displayName || guestName || "Guest",
                authorEmail: quiz.authorEmail
            });

            // Notify owner
            if (quiz.userId) {
                await createNotification({
                    userId: quiz.userId,
                    type: 'report',
                    title: translateUI(language, 'Báo cáo / Góp ý mới', 'New Report / Feedback'),
                    message: `${user?.displayName || guestName || "Guest"} ${translateUI(language, 'vừa gửi nhận xét cho bài', 'just sent feedback for')} "${quiz.title}"`,
                    link: `/my-courses?quizId=${id}&tab=reports`
                });
            }

            toast.success(translateUI(language, "Cảm ơn bạn đã báo cáo! Chúng tôi sẽ xem xét sớm nhất.", "Thank you for your report! We will review it soon."));
        } catch (error) {
            toast.error(translateUI(language, "Không thể gửi báo cáo. Vui lòng thử lại sau.", "Failed to send report. Please try again later."));
        }
    };

    const triggerConfetti = () => {
        const duration = 3 * 1000;
        const animationEnd = Date.now() + duration;
        const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };

        const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;

        const interval: any = setInterval(function () {
            const timeLeft = animationEnd - Date.now();

            if (timeLeft <= 0) {
                return clearInterval(interval);
            }

            const particleCount = 50 * (timeLeft / duration);
            confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } });
            confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } });
        }, 250);
    };

    if (loading) return <div className="min-h-screen bg-[rgb(var(--background))] flex items-center justify-center">Loading...</div>;
    if (!quiz) return <div className="min-h-screen bg-[rgb(var(--background))] flex items-center justify-center">Quiz not found</div>;

    if (!isAccessGranted) {
        return (
            <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
                <Navbar />
                <main className="pt-28 md:pt-40 px-4 md:px-6 flex items-center justify-center">
                    <Card className="w-full max-w-md p-6 md:p-8 text-center space-y-6 shadow-2xl rounded-[2rem] md:rounded-[2.5rem] border-none bg-white/80 dark:bg-zinc-900/80 backdrop-blur-xl">
                        <div className="mx-auto w-20 h-20 bg-red-50 dark:bg-red-900/20 text-red-500 rounded-3xl flex items-center justify-center mb-2 shadow-inner">
                            <Lock className="h-10 w-10" />
                        </div>
                        <div className="space-y-2">
                            <h2 className="text-2xl font-black text-zinc-900 dark:text-zinc-50">Khóa học này là riêng tư</h2>
                            <p className="text-sm text-zinc-500">Vui lòng nhập mã truy cập được cung cấp bởi chủ khóa học để tiếp tục.</p>
                        </div>
                        <div className="space-y-4 pt-4">
                            <div className="relative">
                                <Key className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-zinc-400" />
                                <input
                                    type="text"
                                    placeholder="NHẬP MÃ TRUY CẬP (VD: ABC123)"
                                    value={inputCode}
                                    onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                                    className="w-full bg-zinc-100 dark:bg-zinc-800 border-2 border-transparent focus:border-red-500 rounded-2xl pl-12 pr-4 py-4 font-mono font-bold tracking-widest text-lg outline-none transition-all"
                                />
                            </div>
                            <Button
                                onClick={handleVerifyCode}
                                disabled={isVerifying || !inputCode.trim()}
                                className="w-full h-14 rounded-2xl text-lg font-bold bg-red-600 hover:bg-red-700 shadow-xl shadow-red-500/20"
                            >
                                {isVerifying ? "Đang kiểm tra..." : "Xác nhận truy cập"}
                            </Button>
                        </div>
                    </Card>
                </main>
            </div>
        );
    }

    const renderStartGate = () => (
        <Card className="max-w-md mx-auto overflow-hidden text-center shadow-2xl border-indigo-500/20 animate-scale-in">
            <div
                className={`relative h-40 w-full bg-cover bg-center ${quiz.imageUrl ? "" : "bg-gradient-to-br from-sky-800 via-blue-700 to-cyan-600"}`}
                style={quiz.imageUrl ? { backgroundImage: `url('${quiz.imageUrl}')` } : undefined}
            >
                <div className="absolute inset-0 bg-gradient-to-t from-white dark:from-zinc-950 to-transparent" />
            </div>
            <div className="p-6 md:p-8 space-y-6 relative -mt-16">
                <div className="h-16 w-16 md:h-20 md:w-20 bg-indigo-100 dark:bg-indigo-900/30 rounded-full flex items-center justify-center mx-auto mb-4 border-4 border-white dark:border-zinc-950 shadow-md">
                    <PlayCircle className="h-10 w-10 text-indigo-600" />
                </div>
            <div>
                <h2 className="text-2xl font-black mb-2">{translateUI(language, 'Bạn đã sẵn sàng chưa?', 'Are you ready?')}</h2>
                <p className="text-[rgb(var(--muted-foreground))] leading-relaxed">
                    {translateUI(language, "Bài trắc nghiệm \"{__AI_UI_0__}\" đang chờ bạn chinh phục. {__AI_UI_1__}", "The quiz \"{__AI_UI_0__}\" is waiting for you. {__AI_UI_1__}", [(quiz.title), (answerRevealMode === "immediate" ? "Đáp án đúng/sai sẽ hiển thị sau mỗi câu trả lời." : "Kết quả đúng/sai sẽ hiển thị sau khi bạn nộp bài.")], [(quiz.title), (answerRevealMode === "immediate" ? "Answers will be shown after each response." : "Results will be shown after you submit.")])
                    }
                </p>
            </div>
            <div className="flex flex-col gap-3">
                <AnswerRevealModeSelector
                    value={answerRevealMode}
                    onChange={setAnswerRevealMode}
                    language={language}
                />
                <Button
                    size="lg"
                    className="w-full rounded-full py-6 text-lg font-bold shadow-lg shadow-indigo-500/40 hover:scale-[1.02] transition-transform"
                    onClick={() => {
                        try {
                            localStorage.removeItem(progressStorageKey);
                        } catch (error) {
                            console.error("Error clearing saved quiz progress:", error);
                        }
                        setResumeProgress(null);
                        setIsReadyToStart(true);
                    }}
                >
                    {translateUI(language, 'Làm bài ngay!', 'Start Now!')}
                </Button>
                <Button
                    size="lg"
                    variant="outline"
                    className="w-full rounded-full py-5 font-semibold gap-2"
                    onClick={handleCreateChallenge}
                >
                    <Trophy className="h-5 w-5" />
                    {translateUI(language, 'Thách đấu bạn bè', 'Challenge friends')}
                </Button>
                {challengeUrl && (
                    <Input
                        aria-label={translateUI(language, 'Liên kết thử thách', 'Challenge link')}
                        readOnly
                        value={challengeUrl}
                        onFocus={(event) => event.currentTarget.select()}
                    />
                )}
                <Button
                    size="lg"
                    variant="outline"
                    className="w-full rounded-full py-6 text-lg font-bold border-2 border-indigo-100 hover:border-indigo-500 hover:text-indigo-600 transition-all gap-2"
                    onClick={() => router.push(`/courses/${id}/flashcards`)}
                >
                    <Layers className="h-5 w-5" />
                    {t.flashcards.study}
                </Button>
                {quiz.questions.some(q => {
                    if (q.type !== 'open' || !q.text) return false;
                    return q.text.replace(/<[^>]*>?/gm, '').replace(/&nbsp;/g, ' ').trim().length > 50;
                }) && (
                    <Button
                        size="lg"
                        variant="outline"
                        className="w-full rounded-full py-6 text-lg font-bold border-2 border-violet-100 hover:border-violet-500 hover:text-violet-600 dark:border-violet-900/40 dark:hover:border-violet-500 transition-all gap-2"
                        onClick={() => router.push(`/courses/${id}/memorize`)}
                    >
                        <Brain className="h-5 w-5" />
                        {translateUI(language, 'Học thuộc lòng', 'Memorize')}
                    </Button>
                )}
            </div>
            </div>
        </Card>
    );

    const renderChallengeLobby = () => {
        if (challengeLoading || !challengeRoom) {
            return (
                <Card className="mx-auto max-w-xl p-8 text-center">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-200">
                        {challengeError ? <AlertCircle className="h-7 w-7" /> : <Clock3 className="h-7 w-7 animate-pulse" />}
                    </div>
                    <h2 className="text-xl font-bold">
                        {challengeError
                            ? (translateUI(language, "Không thể mở phòng chờ", "Could not open waiting room"))
                            : (translateUI(language, "Đang kết nối phòng chờ...", "Connecting to waiting room..."))}
                    </h2>
                    <p className="mt-2 text-sm text-[rgb(var(--muted-foreground))]">
                        {challengeError
                            ? (translateUI(language, "Phòng có thể đã bị đóng hoặc liên kết không hợp lệ.", "The room may have closed or the invite link is invalid."))
                            : (translateUI(language, "Đang đồng bộ người chơi và trạng thái sẵn sàng.", "Syncing players and ready status."))}
                    </p>
                </Card>
            );
        }

        const creatorReady = challengeRoom.creatorReady === true;
        const opponentReady = challengeRoom.opponentReady === true;
        const isCreator = user?.uid === challengeRoom.creatorId;
        const isOpponent = user?.uid === challengeRoom.opponentId;
        const isParticipant = isCreator || isOpponent;
        const canJoin = !!user && !isParticipant && !challengeRoom.opponentId && challengeRoom.status === "waiting";
        const ready = isCreator ? creatorReady : opponentReady;

        const playerStatus = (isReady: boolean, joined: boolean) => {
            if (!joined) return translateUI(language, "Đang chờ tham gia", "Waiting to join");
            return isReady
                ? (translateUI(language, "Đã sẵn sàng", "Ready"))
                : (translateUI(language, "Chưa sẵn sàng", "Not ready"));
        };

        return (
            <Card className="mx-auto max-w-xl overflow-hidden shadow-xl">
                <div className="winter-hero p-6 text-white sm:p-8">
                    <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-sm font-semibold">
                        <Users className="h-4 w-4" />
                        {translateUI(language, "Phòng thách đấu", "Challenge room")}
                    </div>
                    <h2 className="text-2xl font-black sm:text-3xl">
                        {translateUI(language, "Chờ cả hai người sẵn sàng", "Waiting for both players")}
                    </h2>
                    <p className="mt-2 text-sm text-sky-50/85">
                        {translateUI(language, "Mỗi người chơi cần vào phòng và bấm Sẵn sàng. Bài quiz chỉ bắt đầu khi cả hai đã xác nhận.", "Both players must join and press Ready. The quiz starts only after both confirm.")}
                    </p>
                </div>

                <div className="space-y-4 p-5 sm:p-7">
                    <div className="space-y-3">
                        {[
                            {
                                label: translateUI(language, "Người tạo phòng", "Room host"),
                                name: challengeRoom.creatorName,
                                joined: true,
                                ready: creatorReady
                            },
                            {
                                label: translateUI(language, "Bạn bè", "Friend"),
                                name: challengeRoom.opponentName,
                                joined: !!challengeRoom.opponentId,
                                ready: opponentReady
                            }
                        ].map(player => (
                            <div key={player.label} className="flex items-center justify-between gap-3 rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--background))] p-4">
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold text-[rgb(var(--muted-foreground))]">{player.label}</p>
                                    <p className="truncate font-bold">{player.name || (translateUI(language, "Đang chờ người chơi...", "Waiting for player..."))}</p>
                                </div>
                                <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
                                    player.ready
                                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
                                        : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
                                }`}>
                                    {player.ready ? <CheckCircle className="h-3.5 w-3.5" /> : <Clock3 className="h-3.5 w-3.5" />}
                                    {playerStatus(player.ready, player.joined)}
                                </span>
                            </div>
                        ))}
                    </div>

                    {!user ? (
                        <div className="space-y-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-center dark:border-sky-900 dark:bg-sky-950/30">
                            <p className="text-sm text-[rgb(var(--muted-foreground))]">
                                {translateUI(language, "Đăng nhập để tham gia phòng thách đấu.", "Sign in to join this challenge room.")}
                            </p>
                            <Button onClick={() => login()} className="w-full gap-2">
                                <LogIn className="h-4 w-4" />
                                {translateUI(language, "Đăng nhập với Google", "Sign in with Google")}
                            </Button>
                        </div>
                    ) : canJoin ? (
                        <Button onClick={handleJoinChallenge} disabled={challengeBusy} className="w-full gap-2 rounded-xl">
                            <Users className="h-4 w-4" />
                            {challengeBusy
                                ? (translateUI(language, "Đang vào phòng...", "Joining room..."))
                                : (translateUI(language, "Vào phòng chờ", "Join waiting room"))}
                        </Button>
                    ) : isParticipant ? (
                        <>
                            <Button
                                onClick={handleChallengeReady}
                                disabled={challengeBusy || challengeRoom.status === "started"}
                                variant={ready ? "outline" : "primary"}
                                className="w-full gap-2 rounded-xl"
                            >
                                {ready ? <XCircle className="h-4 w-4" /> : <CheckCircle className="h-4 w-4" />}
                                {challengeBusy
                                    ? (translateUI(language, "Đang cập nhật...", "Updating..."))
                                    : ready
                                        ? (translateUI(language, "Hủy sẵn sàng", "Cancel ready"))
                                        : (translateUI(language, "Sẵn sàng", "I'm ready"))}
                            </Button>
                            {ready && challengeRoom.status === "waiting" && (
                                <p role="status" className="text-center text-sm text-[rgb(var(--muted-foreground))]">
                                    {translateUI(language, "Bạn đã sẵn sàng — có thể hủy trước khi cả hai bắt đầu.", "You're ready — you can cancel before both players start.")}
                                </p>
                            )}
                        </>
                    ) : (
                        <p role="status" className="rounded-xl bg-amber-50 p-4 text-center text-sm font-medium text-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
                            {translateUI(language, "Phòng đã có đủ người chơi.", "This room already has both players.")}
                        </p>
                    )}

                    {isCreator && challengeUrl && (
                        <div className="space-y-2 border-t border-[rgb(var(--border))] pt-4">
                            <label htmlFor="challenge-invite-link" className="text-sm font-semibold">
                                {translateUI(language, "Mời bạn bằng liên kết này", "Invite your friend with this link")}
                            </label>
                            <div className="flex gap-2">
                                <Input
                                    id="challenge-invite-link"
                                    aria-label={translateUI(language, "Liên kết mời thách đấu", "Challenge invite link")}
                                    readOnly
                                    value={challengeUrl}
                                    onFocus={event => event.currentTarget.select()}
                                    className="min-w-0"
                                />
                                <Button type="button" variant="outline" size="icon" onClick={handleShareChallengeLink} aria-label={translateUI(language, "Chọn bạn để chia sẻ lời mời", "Choose a friend to share the invite")} title={translateUI(language, "Chia sẻ lời mời", "Share invite")}>
                                    <Share2 className="h-4 w-4" />
                                </Button>
                                <Button type="button" variant="outline" size="icon" onClick={handleCopyChallengeLink} aria-label={translateUI(language, "Sao chép liên kết mời", "Copy invite link")}>
                                    <Copy className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            </Card>
        );
    };

    return (
        <div className="min-h-screen bg-[rgb(var(--background))]">
            <Navbar />



            <main className="pt-24 md:pt-32 px-4 md:px-6 max-w-4xl mx-auto pb-20">
                <div className="mb-8 text-center">
                    <h1 className="text-3xl font-bold mb-2">{quiz.title}</h1>
                    <p className="text-[rgb(var(--muted-foreground))]">{quiz.description}</p>
                </div>

                {!hasAccess ? (
                    <Card className="max-w-md mx-auto p-6 text-center space-y-6">
                        <div>
                            <h2 className="text-xl font-semibold mb-2">
                                {translateUI(language, 'Bắt đầu học ngay', 'Ready to start?')}
                            </h2>
                            <p className="text-sm text-[rgb(var(--muted-foreground))]">
                                {assignmentId
                                    ? (translateUI(language, 'Đăng nhập để làm bài được giao và lưu kết quả vào lớp học.', 'Sign in to complete this assignment and save it to your class.'))
                                    : (translateUI(language, 'Đăng nhập để đồng bộ tiến độ, hoặc thử bài ngay với tư cách khách.', 'Sign in to sync your progress, or try this quiz as a guest.'))}
                            </p>
                        </div>

                        <div className="space-y-3">
                            <Button onClick={() => login()} className="w-full" variant="outline">
                                {translateUI(language, 'Đăng nhập với Google', 'Continue with Google')}
                            </Button>
                            {!assignmentId && <div className="relative">
                                <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-[rgb(var(--border))]" /></div>
                                <div className="relative flex justify-center text-xs uppercase"><span className="bg-[rgb(var(--card))] px-2 text-[rgb(var(--muted-foreground))]">{translateUI(language, 'Hoặc học thử', 'Or try as a guest')}</span></div>
                            </div>}
                            {!assignmentId && <div className="flex gap-2">
                                <Input
                                    placeholder={translateUI(language, 'Tên hiển thị', 'Enter your name')}
                                    value={tempName}
                                    onChange={(e) => setTempName(e.target.value)}
                                />
                                <Button onClick={handleJoinAsGuest} disabled={!tempName.trim()}>
                                    {translateUI(language, 'Bắt đầu', 'Start')}
                                </Button>
                            </div>}
                        </div>
                    </Card>
                ) : activeChallengeId && !isReadyToStart ? (
                    renderChallengeLobby()
                ) : !isReadyToStart ? (
                    renderStartGate()
                ) : (
                    <div 
                        className="space-y-6 animation-fade-in"
                    >

                        {/* Header Info */}
                        <div className="flex flex-col sm:flex-row justify-between items-center bg-indigo-50 dark:bg-indigo-900/20 p-3 md:p-4 rounded-xl sticky top-20 z-10 backdrop-blur-md shadow-sm gap-2 sm:gap-0">
                            <span className="flex items-center gap-2 font-medium text-sm md:text-base text-center sm:text-left truncate max-w-[260px] sm:max-w-none">
                                <LustioMascot
                                    className="h-11 w-11 shrink-0"
                                    mood={userData?.mascotStyle === "anonymous" ? "anonymous" : "happy"}
                                    costume={userData?.equippedMascotCostume}
                                />
                                <span>{translateUI(language, 'Người chơi', 'Player')}: <span className="font-bold text-indigo-600 dark:text-indigo-400">{user ? user.displayName : guestName}</span></span>
                            </span>

                            <div className="flex items-center gap-4">
                                <span className={`font-mono text-xl font-bold ${isSubmitted ? 'text-green-600' : 'text-indigo-600'}`}>
                                    {isSubmitted ? formatTime(finalTimeMs, language) : formatTime(elapsedTime, language)}
                                </span>
                                {!isSubmitted && (
                                    <div className="flex items-center gap-3">
                                        <span className="text-sm text-[rgb(var(--muted-foreground))] hidden sm:inline">
                                            {Object.keys(answers).length} / {quiz.questions.length}
                                        </span>
                                        <Button
                                            size="sm"
                                            onClick={onPreSubmit}
                                            className="rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold h-8 px-3 shadow-md shadow-green-500/20"
                                        >
                                            {translateUI(language, 'Nộp bài', 'Submit')}
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>


                        {isSubmitted && (
                            <div className="bg-indigo-900/10 border border-indigo-500/20 rounded-2xl p-6 md:p-8 mb-8 animation-scale-in">
                                <div className="flex flex-col items-center gap-4">
                                    <div className="h-16 w-16 bg-yellow-100 text-yellow-600 rounded-full flex items-center justify-center animate-bounce">
                                        <Trophy className="h-8 w-8" />
                                    </div>
                                    <h2 className="text-2xl font-bold">{translateUI(language, 'Đã hoàn thành!', 'Quiz Completed!')}</h2>
                                    <p className="text-[rgb(var(--muted-foreground))]">{translateUI(language, 'Thời gian', 'Time')}: {formatTime(finalTimeMs, language)}</p>
                                    <ScorePath score={score} total={scoredQuestionCount} language={language} />
                                    {quiz.questions.length > scoredQuestionCount && (
                                        <p className="text-center text-sm text-[rgb(var(--muted-foreground))]">
                                            {translateUI(language, `${quiz.questions.length - scoredQuestionCount} câu tự luận không tính điểm.`, `${quiz.questions.length - scoredQuestionCount} open-ended questions are not scored.`)}
                                        </p>
                                    )}

                                    <Leaderboard quizId={quiz.id!} challengeId={activeChallengeId} language={language} version={leaderboardVersion} />

                                    <div className="flex flex-wrap justify-center gap-4 mt-4">
                                        <Button onClick={handleRestartFull} variant="outline" className="gap-2 rounded-full px-6">
                                            <RotateCcw className="h-4 w-4" />
                                            {translateUI(language, 'Làm lại từ đầu', 'Retake Full Quiz')}
                                        </Button>

                                        {wrongQuestionIndices.length > 0 && (
                                            <Button onClick={handleRetakeWrong} className="gap-2 rounded-full px-6 bg-red-600 hover:bg-red-700 shadow-lg shadow-red-500/20">
                                                <XCircle className="h-4 w-4" />
                                                {translateUI(language, "Làm lại {__AI_UI_0__} câu sai", "Retake {__AI_UI_0__} Wrong Questions", [(wrongQuestionIndices.length)], [(wrongQuestionIndices.length)])}
                                            </Button>
                                        )}
                                    </div>

                                    {relatedQuizzes.length > 0 && (
                                        <div className="w-full mt-12 space-y-6">
                                            <div className="flex items-center gap-3">
                                                <div className="h-6 w-1 bg-indigo-500 rounded-full" />
                                                <h3 className="text-lg md:text-xl font-black">{translateUI(language, 'Bài tập liên quan', 'Related Quizzes')}</h3>
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                {relatedQuizzes.map(rq => (
                                                    <Card 
                                                        key={rq.id} 
                                                        className="group cursor-pointer hover:border-indigo-500 transition-all border-none bg-white dark:bg-white/5 shadow-sm rounded-3xl overflow-hidden"
                                                        onClick={() => router.push(`/courses/${rq.id}`)}
                                                    >
                                                        <CardContent className="p-4 flex gap-4 items-center">
                                                            <div className="h-12 w-12 bg-indigo-100 dark:bg-indigo-900/30 rounded-2xl flex items-center justify-center text-indigo-600 dark:text-indigo-400 group-hover:scale-110 transition-transform">
                                                                <BookOpen className="h-6 w-6" />
                                                            </div>
                                                            <div className="flex-1 min-w-0">
                                                                <h4 className="font-bold text-sm truncate">{rq.title}</h4>
                                                                <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-widest">{rq.questions?.length || 0} {translateUI(language, 'Câu hỏi', 'Questions')}</p>
                                                            </div>
                                                            <ArrowLeft className="h-4 w-4 text-zinc-300 group-hover:text-indigo-500 rotate-180 transition-colors" />
                                                        </CardContent>
                                                    </Card>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Questions navigation and active question */}
                        {!isSubmitted && quiz.questions && quiz.questions.length > 0 && (
                            <div className="space-y-6">
                                {/* Visual Question Map */}
                                <div className="p-4 md:p-6 bg-white dark:bg-zinc-900 rounded-[2rem] border border-zinc-150 dark:border-zinc-800 shadow-sm space-y-4">
                                    <div className="flex justify-between items-center text-xs font-bold text-zinc-400 uppercase tracking-widest">
                                        <span>{translateUI(language, 'Bản đồ câu hỏi', 'Question Map')}</span>
                                        <span className="text-indigo-600 dark:text-indigo-400">{Object.keys(answers).length} / {quiz.questions.length} {translateUI(language, 'đã làm', 'answered')}</span>
                                    </div>
                                    <div className="flex flex-wrap gap-2 md:gap-3">
                                        {quiz.questions.map((_, idx) => {
                                            const ans = answers[idx];
                                            const isAnswered = ans !== undefined && (Array.isArray(ans) ? ans.length > 0 : String(ans).trim() !== "");
                                            const isActive = idx === currentQuestionIndex;
                                            return (
                                                <button
                                                    key={idx}
                                                    onClick={() => setCurrentQuestionIndex(idx)}
                                                    className={`w-10 h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl font-bold text-sm md:text-base transition-all flex items-center justify-center border-2 ${
                                                        isActive
                                                            ? 'border-indigo-500 bg-indigo-600 text-white shadow-lg shadow-indigo-500/30 scale-110 z-10'
                                                            : isAnswered
                                                                ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-400 hover:border-indigo-300'
                                                                : 'border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400 hover:border-zinc-300'
                                                    }`}
                                                >
                                                    {idx + 1}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Active Question Card */}
                                <div className="transition-all duration-300">
                                    <QuestionTaker
                                        index={currentQuestionIndex}
                                        question={quiz.questions[currentQuestionIndex]}
                                        selected={answers[currentQuestionIndex] || (quiz.questions[currentQuestionIndex].type === 'multiple' ? [] : "")}
                                        onChange={(val) => {
                                            handleAnswer(currentQuestionIndex, val);
                                        }}
                                        readOnly={isSubmitted}
                                        isRevealed={!!revealed[currentQuestionIndex]}
                                        onCheck={answerRevealMode === "immediate" ? val => {
                                            if (val !== undefined) handleAnswer(currentQuestionIndex, val);
                                            setRevealed(prev => ({ ...prev, [currentQuestionIndex]: true }));
                                        } : undefined}
                                        isCorrect={(() => {
                                            const q = quiz.questions[currentQuestionIndex];
                                            const userAns = answers[currentQuestionIndex];
                                            const shouldShow = isSubmitted || !!revealed[currentQuestionIndex];
                                            if (!shouldShow) return undefined;
                                            if (q.type === "open") return undefined;
                                            if (userAns === undefined) return false;
                                            const correctArr = Array.isArray(q.correctAnswer) ? q.correctAnswer : [q.correctAnswer || ""];
                                            if (q.type === 'multiple') {
                                                return arraysEqual(userAns as string[], correctArr);
                                            }
                                            return correctArr.includes(userAns as string);
                                        })()}
                                        onReport={() => {
                                            setReportingIndex(currentQuestionIndex);
                                            setReportOpen(true);
                                        }}
                                        language={language}
                                    />
                                </div>

                                {/* Navigation Bar */}
                                <div className="flex justify-between items-center bg-white dark:bg-zinc-900 p-4 md:p-6 rounded-[2rem] border border-zinc-150 dark:border-zinc-800 shadow-md">
                                    <Button
                                        variant="outline"
                                        disabled={currentQuestionIndex === 0}
                                        onClick={() => setCurrentQuestionIndex(prev => Math.max(0, prev - 1))}
                                        className="rounded-2xl px-4 md:px-6 font-bold h-12"
                                    >
                                        <ArrowLeft className="h-5 w-5 mr-1 hidden sm:block" />
                                        {translateUI(language, 'Quay lại', 'Previous')}
                                    </Button>
                                    
                                    <span className="font-extrabold text-sm md:text-base text-zinc-500 dark:text-zinc-400">
                                        <span className="text-zinc-900 dark:text-zinc-100">{currentQuestionIndex + 1}</span> / {quiz.questions.length}
                                        <span className="block text-[10px] font-medium text-zinc-400">
                                            {translateUI(language, "← → · 1–4: đáp án A–D", "← → · 1–4: answers A–D")}
                                        </span>
                                    </span>
                                    
                                    {currentQuestionIndex < quiz.questions.length - 1 ? (
                                        <Button
                                            onClick={() => {
                                                const currentAnswer = answers[currentQuestionIndex];
                                                const hasAnswer = Array.isArray(currentAnswer)
                                                    ? currentAnswer.length > 0
                                                    : String(currentAnswer ?? "").trim() !== "";
                                                if (answerRevealMode === "immediate" && hasAnswer && !revealed[currentQuestionIndex]) {
                                                    setRevealed(prev => ({ ...prev, [currentQuestionIndex]: true }));
                                                    return;
                                                }
                                                setCurrentQuestionIndex(prev => Math.min(quiz.questions.length - 1, prev + 1));
                                            }}
                                            className="rounded-2xl px-4 md:px-6 font-bold h-12 bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg shadow-indigo-500/20"
                                        >
                                            {answerRevealMode === "immediate" && !revealed[currentQuestionIndex] && answers[currentQuestionIndex] !== undefined
                                                ? (translateUI(language, 'Hiện đáp án', 'Show answer'))
                                                : (translateUI(language, 'Tiếp theo', 'Next'))}
                                            <ArrowLeft className="h-5 w-5 ml-1 rotate-180 hidden sm:block" />
                                        </Button>
                                    ) : (
                                        <Button
                                            onClick={onPreSubmit}
                                            className="rounded-2xl px-4 md:px-6 font-bold h-12 bg-green-600 text-white hover:bg-green-700 shadow-lg shadow-green-500/25"
                                        >
                                            {translateUI(language, 'Nộp bài', 'Submit')}
                                        </Button>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* If submitted, show full vertical list for easy review */}
                        {isSubmitted && quiz.questions?.map((q, i) => {
                            const userAns = answers[i];
                            const correctArr = Array.isArray(q.correctAnswer) ? q.correctAnswer : [q.correctAnswer || ""];
                            const isCorrect = q.type === "open"
                                ? undefined
                                : q.type === 'multiple'
                                    ? arraysEqual(userAns as string[], correctArr)
                                    : correctArr.includes(userAns as string);

                            return (
                                <div key={i} id={`question-${i}`}>
                                    <QuestionTaker
                                        index={i}
                                        question={q}
                                        selected={answers[i] || (q.type === 'multiple' ? [] : "")}
                                        onChange={(val) => {
                                            handleAnswer(i, val);
                                        }}
                                        readOnly={isSubmitted}
                                        isRevealed={revealed[i]}
                                        isCorrect={isCorrect}
                                        onReport={() => {
                                            setReportingIndex(i);
                                            setReportOpen(true);
                                        }}
                                        language={language}
                                    />
                                </div>
                            );
                        })}

                        <ConfirmDialog
                            isOpen={confirmOpen}
                            title={translateUI(language, "Nộp bài?", "Submit Quiz?")}
                            description={unansweredCount > 0
                                ? (translateUI(language, "Bạn còn {__AI_UI_0__} câu chưa hoàn thành. Bạn có chắc chắn muốn kết thúc?", "You have {__AI_UI_0__} unanswered questions. Are you sure you want to exit?", [(unansweredCount)], [(unansweredCount)]))
                                : (translateUI(language, "Bạn có chắc chắn muốn hoàn thành bài trắc nghiệm?", "Are you sure you want to finish the quiz?"))
                            }
                            confirmText={translateUI(language, "Nộp bài", "Submit")}
                            variant={unansweredCount > 0 ? 'danger' : 'info'}
                            onConfirm={handleSubmit}
                            onCancel={() => setConfirmOpen(false)}
                        />
                        
                        {quiz && reportingIndex !== null && (
                            <ReportDialog
                                isOpen={reportOpen}
                                questionText={quiz.questions[reportingIndex]?.text || ""}
                                onConfirm={handleReportSubmit}
                                onCancel={() => setReportOpen(false)}
                                language={language}
                                title={translateUI(language, "Báo cáo lỗi", "Report Error")}
                            />
                        )}
                    </div>
                )}

                <ConfirmDialog
                    isOpen={resumeDialogOpen}
                    title={translateUI(language, "Bạn đang làm dở bài", "You have an unfinished quiz")}
                    description={translateUI(language, "Bạn có muốn tiếp tục bài trắc nghiệm đang làm dở không?", "Would you like to continue your unfinished quiz?")}
                    confirmText={translateUI(language, "Làm tiếp", "Continue")}
                    cancelText={translateUI(language, "Làm bài mới", "Start a new quiz")}
                    onConfirm={() => {
                        if (!resumeProgress) return;
                        resumeActionRef.current = true;
                        setQuiz(currentQuiz => currentQuiz
                            ? { ...currentQuiz, questions: resumeProgress.questions }
                            : currentQuiz);
                        setAnswers(resumeProgress.answers || {});
                        setRevealed(resumeProgress.revealed || {});
                        setCurrentQuestionIndex(Math.min(
                            Math.max(resumeProgress.currentQuestionIndex || 0, 0),
                            resumeProgress.questions.length - 1
                        ));
                        setAnswerRevealMode(resumeProgress.answerRevealMode || "after-submit");
                        const restoredElapsedTime = Math.max(resumeProgress.elapsedTime || 0, 0);
                        setElapsedTime(restoredElapsedTime);
                        setStartTime(Date.now() - restoredElapsedTime);
                        setIsReadyToStart(true);
                    }}
                    onCancel={() => {
                        setResumeDialogOpen(false);
                        if (resumeActionRef.current) {
                            resumeActionRef.current = false;
                            return;
                        }
                        try {
                            localStorage.removeItem(progressStorageKey);
                        } catch (error) {
                            console.error("Error clearing saved quiz progress:", error);
                        }
                        setResumeProgress(null);
                    }}
                />
            </main>
        </div>
    );
}
