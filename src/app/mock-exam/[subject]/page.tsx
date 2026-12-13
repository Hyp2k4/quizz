"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { useEffect, useState, use, useRef } from "react";
import {
    saveMockExamResult,
    getMockExamLeaderboard,
    createNotification,
    getVisibleQuizzesBySubject
} from "@/services/quizService";
import { Navbar } from "@/components/layout/Navbar";
import { AnswerRevealModeSelector, type AnswerRevealMode } from "@/components/quiz/AnswerRevealModeSelector";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "sonner";
import {
    Trophy, CheckCircle, XCircle, AlertCircle, PlayCircle,
    Timer, Sparkles, BookOpen, LogIn, ArrowLeft, ArrowRight, Home, Check
} from "lucide-react";
import confetti from "canvas-confetti";
import { motion, AnimatePresence } from "framer-motion";
import { Character, Expression } from "@/components/character/Character";
import { normalizeQuestionNumber, shuffleQuestionsAndOptions } from "@/utils/questionShuffle";

// Helper to format time for countdown (MM:SS)
const formatCountdown = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
};

const getExamTimeLimit = (questionCount: number) => Math.max(300, questionCount * 90);

// Reuse arraysEqual
const arraysEqual = (a: any[], b: any[]) => {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    const sortedA = [...a].sort();
    const sortedB = [...b].sort();
    return sortedA.every((val, index) => val === sortedB[index]);
};

// Minimal QuestionTaker for Mock Exam (Simplified)
function ExamQuestion({
    question,
    index,
    selected,
    onChange,
    onCheck,
    readOnly = false,
    isCorrect = undefined,
    language = 'vi'
}: any) {
    const isMultiple = question.type === 'multiple';
    const isOpen = question.type === 'open';

    const handleMultiChange = (opt: string, checked: boolean) => {
        if (readOnly) return;
        const current = Array.isArray(selected) ? selected : [];
        if (checked) {
            onChange([...current, opt]);
        } else {
            onChange(current.filter(i => i !== opt));
        }
    };

    return (
        <Card className={`mb-6 border-l-4 shadow-md transition-colors ${readOnly && isCorrect !== undefined ? (isCorrect ? 'border-l-green-500 bg-green-50/10' : 'border-l-red-500 bg-red-50/10') : 'border-l-indigo-500'}`}>
            <CardContent className="px-3 pt-4 sm:px-5 sm:pt-6">
                <div className="flex gap-2 sm:gap-4">
                    <div className={`h-7 w-7 sm:h-8 sm:w-8 rounded-full flex items-center justify-center text-sm sm:text-base font-bold shrink-0 shadow-sm ${readOnly && isCorrect !== undefined ? (isCorrect ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700') : 'bg-indigo-100 text-indigo-700'}`}>
                        {readOnly && isCorrect !== undefined ? (isCorrect ? <CheckCircle className="h-5 w-5" /> : <XCircle className="h-5 w-5" />) : index + 1}
                    </div>
                    <div className="w-full min-w-0">
                        <h3
                            className="font-semibold text-base sm:text-lg mb-3 sm:mb-4 text-zinc-800 dark:text-zinc-100 break-words [overflow-wrap:anywhere]"
                            style={{ fontSize: question.fontSize ? `clamp(16px, 2.2vw, ${question.fontSize}px)` : undefined, lineHeight: 1.5 }}
                            dangerouslySetInnerHTML={{ __html: normalizeQuestionNumber(question.text) }}
                        />

                        {question.imageUrl && (
                            <div className="mb-4 sm:mb-6 rounded-xl sm:rounded-2xl overflow-hidden bg-zinc-50 border border-zinc-100 dark:border-zinc-800">
                                <img src={question.imageUrl} alt="Question" className="w-full max-h-[260px] sm:max-h-[400px] mx-auto object-contain" />
                            </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
                            {isOpen ? (
                                readOnly ? (
                                    <div className="md:col-span-2 w-full p-3 sm:p-4 rounded-xl border border-zinc-100 dark:border-zinc-800 bg-white dark:bg-black/20 min-h-[100px]">
                                        <p className="mb-4 text-zinc-800 dark:text-zinc-200 text-sm sm:text-base leading-relaxed break-words [overflow-wrap:anywhere]">
                                            {(selected as string || "").trim() || <span className="italic text-zinc-400">{translateUI(language, "(Không có câu trả lời)", "(No answer)")}</span>}
                                        </p>
                                        
                                        <div className="mt-4 p-4 bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-900/50 rounded-xl">
                                            <p className="mb-2 text-xs font-bold text-amber-700 dark:text-amber-400">
                                                {translateUI(language, "Tự luận không được chấm tự động — hãy tự đối chiếu đáp án.", "Open-ended answers are not auto-graded — compare with the model answer yourself.")}
                                            </p>
                                            <p className="text-sm font-bold text-indigo-800 dark:text-indigo-400 mb-1">{translateUI(language, "Đáp án mẫu:", "Model answer:")}</p>
                                            <p className="text-sm sm:text-base break-words [overflow-wrap:anywhere] text-indigo-700 dark:text-indigo-300">{Array.isArray(question.correctAnswer) ? question.correctAnswer[0] : question.correctAnswer}</p>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="md:col-span-2 space-y-3">
                                        <textarea
                                            className="w-full p-3 sm:p-4 text-sm sm:text-base rounded-xl border border-zinc-100 dark:border-zinc-800 bg-white dark:bg-black/20 min-h-[120px] resize-y focus:border-indigo-500 outline-none transition-all"
                                            placeholder={translateUI(language, "Nhập câu trả lời...", "Type answer...")}
                                            value={selected as string || ''}
                                            onChange={(e) => !readOnly && onChange(e.target.value)}
                                            disabled={readOnly}
                                        />
                                        {!readOnly && onCheck && String(selected || "").trim() !== "" && (
                                            <div className="flex justify-end">
                                                <Button size="sm" onClick={onCheck} className="rounded-full w-full sm:w-auto">
                                                    {translateUI(language, 'Hiện đáp án mẫu', 'Show model answer')}
                                                </Button>
                                            </div>
                                        )}
                                    </div>
                                )
                            ) : (
                                question.options?.map((opt: string, i: number) => {
                                    const isSelected = isMultiple ? (selected as string[])?.includes(opt) : selected === opt;
                                    const isActuallyCorrect = readOnly && (isMultiple ? question.correctAnswer?.includes(opt) : question.correctAnswer?.[0] === opt);

                                    let optionClass = `flex items-start gap-2.5 sm:gap-3 p-3 sm:p-4 min-w-0 rounded-xl border cursor-pointer transition-all ${readOnly ? 'cursor-default' : 'hover:bg-indigo-50 dark:hover:bg-zinc-800'}`;
                                    if (readOnly) {
                                        if (isActuallyCorrect) optionClass += " border-green-500 bg-green-50 dark:bg-green-900/20";
                                        else if (isSelected) optionClass += " border-red-500 bg-red-50 dark:bg-red-900/20";
                                        else optionClass += " border-transparent opacity-60";
                                    } else if (isSelected) {
                                        optionClass += " border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20";
                                    } else {
                                        optionClass += " border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900";
                                    }

                                    return (
                                        <label key={i} className={optionClass}>
                                            <input
                                                type={isMultiple ? "checkbox" : "radio"}
                                                checked={!!isSelected}
                                                onChange={() => !readOnly && (isMultiple ? handleMultiChange(opt, !isSelected) : onChange(opt))}
                                                disabled={readOnly}
                                                className="mt-0.5 w-4 h-4 text-indigo-600 shrink-0"
                                            />
                                            <span
                                                className="text-sm sm:text-base leading-relaxed min-w-0 break-words [overflow-wrap:anywhere]"
                                                dangerouslySetInnerHTML={{ __html: opt }}
                                                style={{ fontSize: question.answerFontSize ? `clamp(13px, 1.8vw, ${question.answerFontSize}px)` : undefined }}
                                            />
                                        </label>
                                    );
                                })
                            )}
                            {!readOnly && onCheck && isMultiple && Array.isArray(selected) && selected.length > 0 && (
                                <div className="flex justify-end pt-2">
                                    <Button size="sm" onClick={onCheck} className="rounded-full">
                                        {translateUI(language, 'Kiểm tra đáp án', 'Check answer')}
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

export default function MockExamPage({ params }: { params: Promise<{ subject: string }> }) {
    const { subject: rawSubject } = use(params);
    const subject = decodeURIComponent(rawSubject);
    const progressStorageKey = `lustio:mock-exam-progress:${encodeURIComponent(subject)}`;
    const router = useRouter();
    const { user, userData, login, refreshUserData } = useAuth();
    const { language } = useLanguage();

    const [quizzes, setQuizzes] = useState<any[]>([]);
    const [selectedQuizzes, setSelectedQuizzes] = useState<Record<string, boolean>>({});
    const [questions, setQuestions] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isStarted, setIsStarted] = useState(false);
    const [examQuestionCount, setExamQuestionCount] = useState<40 | 60>(40);
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [timeLeft, setTimeLeft] = useState(3600); // 60 minutes
    const [totalTimeLimit, setTotalTimeLimit] = useState(3600);
    const [answers, setAnswers] = useState<Record<number, any>>({});
    const [revealed, setRevealed] = useState<Record<number, boolean>>({});
    const [answerRevealMode, setAnswerRevealMode] = useState<AnswerRevealMode>("after-submit");
    const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);
    const previousActiveQuestionIndex = useRef(0);
    const [score, setScore] = useState(0);
    const [leaderboard, setLeaderboard] = useState<any[]>([]);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [resumeProgress, setResumeProgress] = useState<{
        questions: typeof questions;
        answers: typeof answers;
        revealed: typeof revealed;
        activeQuestionIndex: number;
        timeLeft: number;
        totalTimeLimit: number;
        answerRevealMode: AnswerRevealMode;
    } | null>(null);
    const [resumeDialogOpen, setResumeDialogOpen] = useState(false);
    const resumeActionRef = useRef(false);
    const checkedProgressKeyRef = useRef<string | null>(null);
    const scoredQuestionCount = questions.filter(question => question.type !== "open").length;

    const allSelected = quizzes.length > 0 && quizzes.every(q => selectedQuizzes[q.id!]);
    const selectedCount = Object.values(selectedQuizzes).filter(Boolean).length;

    // Calculate total pool of selected questions
    const selectedQuizzesList = quizzes.filter(q => selectedQuizzes[q.id!]);
    let totalSelectedQuestionsCount = 0;
    selectedQuizzesList.forEach(q => {
        const validCount = q.questions?.filter((question: any) =>
            question.type === 'open' || (question.correctAnswer && question.correctAnswer.length > 0)
        ).length || 0;
        totalSelectedQuestionsCount += validCount;
    });

    useEffect(() => {
        if (examQuestionCount === 60 && totalSelectedQuestionsCount < 60) {
            setExamQuestionCount(40);
        }
    }, [examQuestionCount, totalSelectedQuestionsCount]);

    const handleStartExam = () => {
        try {
            localStorage.removeItem(progressStorageKey);
        } catch (error) {
            console.error("Error clearing saved mock exam progress:", error);
        }
        setResumeProgress(null);

        const activeQuizzes = quizzes.filter(q => selectedQuizzes[q.id!]);
        let pool: any[] = [];
        activeQuizzes.forEach(quiz => {
            const valid = quiz.questions.filter((q: any) =>
                q.type === 'open' || (q.correctAnswer && q.correctAnswer.length > 0)
            );
            pool = [...pool, ...valid];
        });

        if (pool.length < examQuestionCount) {
            toast.error(translateUI(
                language,
                `Cần ít nhất ${examQuestionCount} câu hỏi để bắt đầu bài thi. Hiện chỉ có ${pool.length} câu.`,
                `At least ${examQuestionCount} questions are required to start. Only ${pool.length} are available.`
            ));
            return;
        }

        const shuffled = [...pool];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        const selectedQuestions = shuffleQuestionsAndOptions(
            shuffled.slice(0, examQuestionCount),
            activeQuizzes.some(quiz => quiz.shuffleOptions ?? true)
        );
        setQuestions(selectedQuestions);
        const limit = getExamTimeLimit(selectedQuestions.length);
        setTimeLeft(limit);
        setTotalTimeLimit(limit);

        setIsStarted(true);
    };

    useEffect(() => {
        async function fetch() {
            setLoading(true);
            try {
                const subjectQuizzes = await getVisibleQuizzesBySubject(subject);
                const sortedQuizzes = [...subjectQuizzes].sort((a, b) => {
                    const aVal = a.chapter !== undefined && a.chapter !== null && (a.chapter as any) !== "" ? Number(a.chapter) : Infinity;
                    const bVal = b.chapter !== undefined && b.chapter !== null && (b.chapter as any) !== "" ? Number(b.chapter) : Infinity;
                    if (aVal === bVal) {
                        return (a.title || "").localeCompare(b.title || "");
                    }
                    return aVal - bVal;
                });
                setQuizzes(sortedQuizzes);

                const initialSelected: Record<string, boolean> = {};
                sortedQuizzes.forEach(q => {
                    if (q.id) initialSelected[q.id] = true;
                });
                setSelectedQuizzes(initialSelected);
            } catch (error) {
                console.error("Error loading mock exam quizzes:", error);
            } finally {
                setLoading(false);
            }
        }
        fetch();
        getMockExamLeaderboard(subject).then(setLeaderboard);
    }, [subject]);

    useEffect(() => {
        if (loading || checkedProgressKeyRef.current === progressStorageKey) return;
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
            console.error("Error reading saved mock exam progress:", error);
            localStorage.removeItem(progressStorageKey);
        }
    }, [loading, progressStorageKey]);

    useEffect(() => {
        if (!isStarted || isSubmitted) return;
        try {
            localStorage.setItem(progressStorageKey, JSON.stringify({
                questions,
                answers,
                revealed,
                activeQuestionIndex,
                timeLeft,
                totalTimeLimit,
                answerRevealMode
            }));
        } catch (error) {
            console.error("Error saving mock exam progress:", error);
        }
    }, [isStarted, isSubmitted, progressStorageKey, questions, answers, revealed, activeQuestionIndex, timeLeft, totalTimeLimit, answerRevealMode]);

    useEffect(() => {
        let timer: NodeJS.Timeout;
        if (isStarted && !isSubmitted && timeLeft > 0) {
            timer = setInterval(() => {
                setTimeLeft(prev => prev - 1);
            }, 1000);
        } else if (timeLeft === 0 && isStarted && !isSubmitted) {
            handleSubmit();
        }
        return () => clearInterval(timer);
    }, [isStarted, isSubmitted, timeLeft]);

    useEffect(() => {
        if (!isStarted || isSubmitted || confirmOpen || questions.length === 0) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            const target = event.target;
            if (
                target instanceof HTMLElement &&
                target.closest("textarea, select, [contenteditable='true'], input:not([type='radio']):not([type='checkbox'])")
            ) {
                return;
            }

            if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                event.preventDefault();
                const nextIndex = event.key === "ArrowRight"
                    ? Math.min(questions.length - 1, activeQuestionIndex + 1)
                    : Math.max(0, activeQuestionIndex - 1);
                setActiveQuestionIndex(nextIndex);
                return;
            }

            if (!/^[1-4]$/.test(event.key)) return;
            const question = questions[activeQuestionIndex];
            const option = question?.options?.[Number(event.key) - 1];
            if (!question || question.type === "open" || option === undefined) return;
            if (answerRevealMode === "immediate" && revealed[activeQuestionIndex]) return;

            event.preventDefault();
            if (question.type === "multiple") {
                setAnswers(prev => {
                    const selected = Array.isArray(prev[activeQuestionIndex])
                        ? prev[activeQuestionIndex] as string[]
                        : [];
                    return {
                        ...prev,
                        [activeQuestionIndex]: selected.includes(option)
                            ? selected.filter(answer => answer !== option)
                            : [...selected, option]
                    };
                });
            } else {
                setAnswers(prev => ({ ...prev, [activeQuestionIndex]: option }));
                if (answerRevealMode === "immediate") {
                    setRevealed(prev => ({ ...prev, [activeQuestionIndex]: true }));
                }
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isStarted, isSubmitted, confirmOpen, questions, activeQuestionIndex, answerRevealMode, revealed]);

    useEffect(() => {
        if (!isStarted || isSubmitted) return;
        if (previousActiveQuestionIndex.current !== activeQuestionIndex) {
            document.getElementById(`mock-question-${activeQuestionIndex}`)?.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });
        }
        previousActiveQuestionIndex.current = activeQuestionIndex;
    }, [isStarted, isSubmitted, activeQuestionIndex]);

    const handleSubmit = async () => {
        if (isSubmitted) return;
        try {
            localStorage.removeItem(progressStorageKey);
        } catch (error) {
            console.error("Error clearing saved mock exam progress:", error);
        }

        let calculatedScore = 0;
        const totalScoredQuestions = questions.filter(question => question.type !== "open").length;
        questions.forEach((q, idx) => {
            if (q.type === "open") return;
            const userAns = answers[idx];
            const correctArr = Array.isArray(q.correctAnswer) ? q.correctAnswer : [q.correctAnswer || ""];
            const isItemCorrect = q.type === 'multiple'
                ? arraysEqual(userAns as string[], correctArr)
                : correctArr.includes(userAns as string);

            if (isItemCorrect) calculatedScore++;
        });

        setScore(calculatedScore);
        setIsSubmitted(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });

        if (user) {
            if (totalScoredQuestions > 0) {
                await saveMockExamResult({
                    subject,
                    userId: user.uid,
                    userName: user.displayName || "Anonymous",
                    score: calculatedScore,
                    totalQuestions: totalScoredQuestions,
                    timeTakenMs: (totalTimeLimit - timeLeft) * 1000
                });
                getMockExamLeaderboard(subject).then(setLeaderboard);
            }

            await createNotification({
                userId: user.uid,
                type: 'quiz_complete',
                title: translateUI(language, 'Kết quả thi thử', 'Mock Exam Result'),
                message: `${translateUI(language, 'Bạn đã hoàn thành thi thử môn', 'You completed mock exam for')} ${subject}: ${calculatedScore}/${totalScoredQuestions}`,
                link: `/mock-exam/${encodeURIComponent(subject)}`
            });

            // Award Monkoins
            if (userData) {
                const earnedCoins = totalScoredQuestions > 0
                    ? Math.round((calculatedScore / totalScoredQuestions) * 1000)
                    : 0;
                if (earnedCoins > 0) {
                    try {
                        const { earnMonkoins } = await import("@/services/monkoinService");
                        await earnMonkoins(earnedCoins, `mock-exam:${subject}:${crypto.randomUUID()}`);
                        if (refreshUserData) await refreshUserData();
                        toast.success(translateUI(language, "Bạn nhận được {__AI_UI_0__} Monkoins!", "You earned {__AI_UI_0__} Monkoins!", [(earnedCoins)], [(earnedCoins)]));
                    } catch (err) {
                        console.error("Error adding coins", err);
                    }
                }
            }
        }

        if (totalScoredQuestions > 0 && calculatedScore / totalScoredQuestions >= 0.8) {
            triggerConfetti();
        }
    };

    const triggerConfetti = () => {
        confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
    };

    const answeredCount = questions.filter((_, index) => {
        const answer = answers[index];
        return answer !== undefined && (Array.isArray(answer) ? answer.length > 0 : String(answer).trim() !== "");
    }).length;

    if (loading) return <div className="min-h-screen flex items-center justify-center">Loading exam...</div>;

    if (!user) {
        return (
            <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
                <Navbar />
                <main className="pt-40 flex items-center justify-center p-6">
                    <Card className="max-w-md w-full p-8 text-center space-y-6">
                        <LogIn className="h-16 w-16 text-indigo-600 mx-auto" />
                        <h2 className="text-2xl font-bold">Đăng nhập để thi thử</h2>
                        <p className="text-zinc-500">Bạn cần đăng nhập để hệ thống ghi nhận kết quả và xếp hạng.</p>
                        <Button onClick={() => login()} className="w-full h-12 rounded-xl bg-indigo-600">Đăng nhập</Button>
                    </Card>
                </main>
            </div>
        );
    }

    if (!isStarted) {
        return (
            <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
                <Navbar />
                <main className="pt-24 px-3 sm:px-5 md:px-6 max-w-2xl mx-auto pb-16 sm:pb-20">
                    <Card className="p-4 sm:p-7 md:p-10 space-y-5 sm:space-y-8 rounded-2xl sm:rounded-[2.5rem] md:rounded-[3rem] shadow-2xl border-none bg-white dark:bg-zinc-900">
                        <div className="text-center">
                            <div className="mx-auto w-16 h-16 sm:w-24 sm:h-24 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 rounded-2xl sm:rounded-[2rem] flex items-center justify-center mb-3 sm:mb-4 shadow-inner transform -rotate-6">
                                <Trophy className="h-8 w-8 sm:h-12 sm:w-12" />
                            </div>
                            <h1 className="text-xl sm:text-3xl md:text-4xl font-black text-zinc-900 dark:text-zinc-50 leading-tight break-words [overflow-wrap:anywhere]">
                                {translateUI(language, "Thi thử môn {__AI_UI_0__}", "Mock Exam: {__AI_UI_0__}", [(subject)], [(subject)])}
                            </h1>
                            <p className="text-zinc-500 text-xs sm:text-sm mt-2 leading-relaxed">
                                {translateUI(language, 'Chọn các chương bạn muốn thi thử, sau đó chọn đề 40 hoặc 60 câu.', 'Select chapters to include, then choose a 40-question or 60-question exam.')}
                            </p>
                        </div>

                        {quizzes.length === 0 ? (
                            <div className="text-center py-6 text-zinc-400">
                                {translateUI(language, 'Môn học này chưa có chương nào để thi thử.', 'No chapters available for this subject yet.')}
                            </div>
                        ) : (
                            <div className="space-y-4 border-y border-zinc-100 dark:border-zinc-800 py-6">
                                <div className="flex items-center justify-between">
                                    <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest">
                                        {translateUI(language, "Chọn chương để thi ({__AI_UI_0__})", "Select chapters ({__AI_UI_0__})", [(quizzes.length)], [(quizzes.length)])}
                                    </p>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            if (allSelected) {
                                                const noneSelected: Record<string, boolean> = {};
                                                quizzes.forEach(q => { if (q.id) noneSelected[q.id] = false; });
                                                setSelectedQuizzes(noneSelected);
                                            } else {
                                                const allSelected: Record<string, boolean> = {};
                                                quizzes.forEach(q => { if (q.id) allSelected[q.id] = true; });
                                                setSelectedQuizzes(allSelected);
                                            }
                                        }}
                                        className="text-xs font-bold text-indigo-600 hover:text-indigo-750 h-8 px-3 rounded-xl hover:bg-indigo-50 dark:hover:bg-indigo-950/20"
                                    >
                                        {allSelected
                                            ? (translateUI(language, 'Bỏ chọn tất cả', 'Deselect All'))
                                            : (translateUI(language, 'Chọn tất cả', 'Select All'))}
                                    </Button>
                                </div>

                                <div className="max-h-[260px] overflow-y-auto space-y-2.5 pr-2 scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-850">
                                    {quizzes.map((quiz) => {
                                        const validCount = quiz.questions?.filter((q: any) =>
                                            q.type === 'open' || (q.correctAnswer && q.correctAnswer.length > 0)
                                        ).length || 0;
                                        const isChecked = !!selectedQuizzes[quiz.id!];

                                        return (
                                            <motion.div
                                                key={quiz.id}
                                                whileHover={{ scale: 1.005 }}
                                                onClick={() => {
                                                    setSelectedQuizzes(prev => ({
                                                        ...prev,
                                                        [quiz.id!]: !prev[quiz.id!]
                                                    }));
                                                }}
                                                className={`flex items-center justify-between gap-2 p-3 sm:p-3.5 rounded-2xl border-2 transition-all cursor-pointer select-none ${isChecked
                                                        ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-900/20'
                                                        : 'border-zinc-150 dark:border-zinc-800/80 bg-white dark:bg-zinc-900/40 hover:border-zinc-200 dark:hover:border-zinc-700'
                                                    }`}
                                            >
                                                <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
                                                    <div className={`w-5 h-5 rounded flex items-center justify-center border transition-all ${isChecked
                                                            ? 'bg-indigo-500 border-indigo-500 text-white'
                                                            : 'border-zinc-300 dark:border-zinc-700'
                                                        }`}>
                                                        {isChecked && <Check className="w-4 h-4 stroke-[3px]" />}
                                                    </div>
                                                    <div className="flex items-start gap-2 min-w-0">
                                                        <BookOpen className="h-4 w-4 text-indigo-500 shrink-0" />
                                                        <span className="text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-100 leading-snug break-words [overflow-wrap:anywhere]">
                                                            {quiz.chapter !== undefined && quiz.chapter !== null && (quiz.chapter as any) !== "" ? (
                                                                <span className="text-indigo-600 dark:text-indigo-400 font-extrabold mr-1">
                                                                    [{translateUI(language, "Chương {__AI_UI_0__}", "Ch {__AI_UI_0__}", [(quiz.chapter)], [(quiz.chapter)])}]
                                                                </span>
                                                            ) : null}
                                                            <span>{quiz.title}</span>
                                                        </span>
                                                    </div>
                                                </div>
                                                <span className="text-[10px] sm:text-xs font-semibold px-2 sm:px-2.5 py-1 bg-zinc-100 dark:bg-zinc-800 text-zinc-500 rounded-lg shrink-0 whitespace-nowrap">
                                                    {validCount} {translateUI(language, 'câu', 'qs')}
                                                </span>
                                            </motion.div>
                                        );
                                    })}
                                </div>

                                <div className="p-3 sm:p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/40 border border-zinc-150 dark:border-zinc-800 space-y-2 text-xs sm:text-sm mt-4">
                                    <div className="flex justify-between items-start gap-3">
                                        <span className="text-zinc-500 font-medium leading-snug">
                                            {translateUI(language, 'Đã chọn:', 'Selected Chapters:')}
                                        </span>
                                        <span className="font-bold text-zinc-800 dark:text-zinc-200 text-right whitespace-nowrap">
                                            {selectedCount} / {quizzes.length} {translateUI(language, 'chương', 'chapters')}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-start gap-3">
                                        <span className="text-zinc-500 font-medium leading-snug">
                                            {translateUI(language, 'Tổng số câu hỏi sẽ thi:', 'Total questions:')}
                                        </span>
                                        <span className="font-bold text-indigo-600 dark:text-indigo-400 text-right whitespace-nowrap">
                                            {examQuestionCount} {translateUI(language, 'câu hỏi', 'questions')}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-start gap-3">
                                        <span className="text-zinc-500 font-medium leading-snug">
                                            {translateUI(language, 'Thời gian làm bài:', 'Time Limit:')}
                                        </span>
                                        <span className="font-bold text-zinc-800 dark:text-zinc-200 text-right whitespace-nowrap">
                                            {Math.round(getExamTimeLimit(examQuestionCount) / 60)} {translateUI(language, 'phút', 'minutes')}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-3">
                            {([40, 60] as const).map((count) => {
                                const available = count <= totalSelectedQuestionsCount;
                                const selected = examQuestionCount === count;
                                return (
                                    <button
                                        key={count}
                                        type="button"
                                        disabled={!available}
                                        onClick={() => setExamQuestionCount(count)}
                                        className={`rounded-2xl border-2 p-4 text-center transition-all ${
                                            selected
                                                ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300"
                                                : "border-zinc-200 bg-white text-zinc-700 hover:border-indigo-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                                        } disabled:cursor-not-allowed disabled:opacity-50`}
                                    >
                                        <span className="block text-xl font-black">{count}</span>
                                        <span className="text-xs font-bold">
                                            {translateUI(language, "câu hỏi", "questions")}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <AnswerRevealModeSelector
                            value={answerRevealMode}
                            onChange={setAnswerRevealMode}
                            language={language}
                        />
                        <Button
                            onClick={handleStartExam}
                            disabled={selectedCount === 0 || totalSelectedQuestionsCount < examQuestionCount}
                            className="w-full h-14 sm:h-16 rounded-2xl sm:rounded-3xl bg-indigo-600 text-lg sm:text-xl font-bold hover:scale-[1.01] active:scale-95 transition-all shadow-xl shadow-indigo-500/20 disabled:opacity-50 disabled:pointer-events-none"
                        >
                            {translateUI(language, 'Bắt đầu thi ngay', 'Start Exam Now')}
                        </Button>
                    </Card>

                    <div className="mt-12 space-y-6">
                        <h3 className="text-xl font-black flex items-center gap-2 px-2">
                            <Trophy className="h-5 w-5 text-yellow-500" /> BXH {subject}
                        </h3>
                        <div className="space-y-3">
                            {leaderboard.map((r, i) => (
                                <div key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:gap-4 p-3 sm:p-4 bg-white dark:bg-zinc-900 rounded-2xl shadow-sm border border-zinc-100 dark:border-zinc-800">
                                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                                        <span className={`w-8 h-8 rounded-full flex items-center justify-center font-bold shrink-0 ${i === 0 ? 'bg-yellow-100 text-yellow-700' : 'bg-zinc-100 text-zinc-600'}`}>{i + 1}</span>
                                        <span className="font-bold break-words [overflow-wrap:anywhere] text-sm sm:text-base min-w-0">{r.userName}</span>
                                    </div>
                                    <div className="flex items-center gap-2 sm:gap-4 md:gap-6 shrink-0">
                                        <span className="text-indigo-600 font-black text-xs sm:text-sm md:text-base whitespace-nowrap">{r.score}/{r.totalQuestions}</span>
                                        <span className="text-[9px] sm:text-xs text-zinc-400 font-mono whitespace-nowrap">{formatCountdown(Math.floor(r.timeTakenMs / 1000))}</span>
                                    </div>
                                </div>
                            ))}
                            {leaderboard.length === 0 && <p className="text-center py-8 text-zinc-400">Chưa có ai thi thử môn này. Hãy là người đầu tiên!</p>}
                        </div>
                    </div>
                </main>
            </div>
        );
    }



    return (
        <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
            <Navbar />

            <main className="pt-24 px-3 sm:px-5 md:px-6 max-w-4xl mx-auto pb-16 sm:pb-20">
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] items-center bg-indigo-50 dark:bg-indigo-900/20 p-2.5 sm:p-3 md:p-4 rounded-xl sticky top-20 z-10 backdrop-blur-md shadow-sm gap-2">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                        <div className="w-8 h-8 sm:w-9 sm:h-9 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 rounded-xl flex items-center justify-center shrink-0">
                            <BookOpen className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest leading-none mb-1">
                                {translateUI(language, 'Đang thi thử môn', 'Mock exam')}
                            </p>
                            <p className="text-xs sm:text-sm font-black truncate max-w-[150px] sm:max-w-[220px] md:max-w-[260px] text-zinc-900 dark:text-zinc-50">{subject}</p>
                        </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3">
                        <span className={`flex items-center gap-1.5 sm:gap-2 rounded-xl px-2.5 sm:px-3 py-1.5 font-mono text-base sm:text-lg font-bold ${timeLeft < 300 ? 'bg-red-50 text-red-600 animate-pulse' : 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400'}`}>
                            <Timer className="h-4 w-4" />
                            {formatCountdown(timeLeft)}
                        </span>
                        {!isSubmitted && (
                            <div className="flex items-center gap-2 sm:gap-3">
                                <span className="text-xs sm:text-sm whitespace-nowrap text-[rgb(var(--muted-foreground))]">
                                    {answeredCount} / {questions.length}
                                </span>
                                <Button
                                    size="sm"
                                    onClick={() => setConfirmOpen(true)}
                                    className="rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold h-8 px-2.5 sm:px-3"
                                >
                                    {translateUI(language, 'Nộp bài', 'Submit')}
                                </Button>
                            </div>
                        )}
                    </div>
                </div>

                {!isSubmitted && questions.length > 0 && (
                    <div className="space-y-6 pt-6">
                        <div className="p-3 sm:p-4 md:p-6 bg-white dark:bg-zinc-900 rounded-2xl sm:rounded-[2rem] border border-zinc-150 dark:border-zinc-800 shadow-sm space-y-3 sm:space-y-4">
                            <div className="flex justify-between items-center gap-2 text-[10px] sm:text-xs font-bold text-zinc-400 uppercase tracking-widest">
                                <span>{translateUI(language, 'Bản đồ câu hỏi', 'Question Map')}</span>
                                <span className="text-indigo-600 dark:text-indigo-400 text-right">
                                    {answeredCount} / {questions.length} {translateUI(language, 'đã làm', 'answered')}
                                </span>
                            </div>
                            <div className="grid grid-cols-[repeat(auto-fit,minmax(2.25rem,2.75rem))] justify-start gap-1.5 sm:gap-2 md:gap-3">
                                {questions.map((_, index) => {
                                    const answer = answers[index];
                                    const isAnswered = answer !== undefined && (Array.isArray(answer)
                                        ? answer.length > 0
                                        : String(answer).trim() !== "");
                                    const isActive = index === activeQuestionIndex;
                                    return (
                                        <button
                                            key={index}
                                            onClick={() => setActiveQuestionIndex(index)}
                                            className={`w-9 h-9 sm:w-10 sm:h-10 md:w-12 md:h-12 rounded-lg sm:rounded-xl md:rounded-2xl font-bold text-sm md:text-base transition-all flex items-center justify-center border-2 ${
                                                isActive
                                                    ? 'border-indigo-500 bg-indigo-600 text-white shadow-lg shadow-indigo-500/30 sm:scale-105 z-10'
                                                    : isAnswered
                                                        ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-400 hover:border-indigo-300'
                                                        : 'border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400 hover:border-zinc-300'
                                            }`}
                                        >
                                            {index + 1}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div
                            id={`mock-question-${activeQuestionIndex}`}
                            className="transition-all duration-300"
                        >
                            <ExamQuestion
                                index={activeQuestionIndex}
                                question={questions[activeQuestionIndex]}
                                selected={answers[activeQuestionIndex]}
                                onChange={(val: any) => {
                                    setAnswers(prev => ({ ...prev, [activeQuestionIndex]: val }));
                                    if (answerRevealMode === "immediate" && questions[activeQuestionIndex]?.type === "single") {
                                        setRevealed(prev => ({ ...prev, [activeQuestionIndex]: true }));
                                    }
                                }}
                                onCheck={answerRevealMode === "immediate" ? () => setRevealed(prev => ({ ...prev, [activeQuestionIndex]: true })) : undefined}
                                readOnly={isSubmitted || !!revealed[activeQuestionIndex]}
                                isCorrect={revealed[activeQuestionIndex] ? (() => {
                                    const q = questions[activeQuestionIndex];
                                    if (q.type === "open") return undefined;
                                    if (q.type === 'multiple') return arraysEqual(answers[activeQuestionIndex], q.correctAnswer);
                                    return (q.correctAnswer || []).includes(answers[activeQuestionIndex]);
                                })() : undefined}
                                language={language}
                            />
                        </div>

                        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 bg-white dark:bg-zinc-900 p-3 sm:p-4 md:p-6 rounded-2xl sm:rounded-[2rem] border border-zinc-150 dark:border-zinc-800 shadow-md">
                            <Button
                                variant="outline"
                                disabled={activeQuestionIndex === 0}
                                onClick={() => setActiveQuestionIndex(index => Math.max(0, index - 1))}
                                className="rounded-xl sm:rounded-2xl px-2 sm:px-4 md:px-6 font-bold h-11 sm:h-12 text-xs sm:text-sm min-w-0"
                            >
                                <ArrowLeft className="h-5 w-5 mr-1 hidden sm:block" />
                                <span className="truncate">{translateUI(language, 'Quay lại', 'Previous')}</span>
                            </Button>

                            <span className="font-extrabold text-xs sm:text-sm md:text-base text-zinc-500 dark:text-zinc-400 text-center whitespace-nowrap px-1">
                                <span className="text-zinc-900 dark:text-zinc-100">{activeQuestionIndex + 1}</span> / {questions.length}
                                <span className="hidden sm:block text-[10px] font-medium text-zinc-400">
                                    {translateUI(language, "← → · 1–4: đáp án A–D", "← → · 1–4: answers A–D")}
                                </span>
                            </span>

                            {activeQuestionIndex < questions.length - 1 ? (
                                <Button
                                    onClick={() => setActiveQuestionIndex(index => Math.min(questions.length - 1, index + 1))}
                                    className="justify-self-end rounded-xl sm:rounded-2xl px-2 sm:px-4 md:px-6 font-bold h-11 sm:h-12 text-xs sm:text-sm min-w-0 bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg shadow-indigo-500/20"
                                >
                                    <span className="truncate">{translateUI(language, 'Tiếp theo', 'Next')}</span>
                                    <ArrowRight className="h-5 w-5 ml-1 hidden sm:block" />
                                </Button>
                            ) : (
                                <Button
                                    onClick={() => setConfirmOpen(true)}
                                    className="justify-self-end rounded-xl sm:rounded-2xl px-2 sm:px-4 md:px-6 font-bold h-11 sm:h-12 text-xs sm:text-sm min-w-0 bg-green-600 text-white hover:bg-green-700 shadow-lg shadow-green-500/25"
                                >
                                    <span className="truncate">{translateUI(language, 'Nộp bài', 'Submit')}</span>
                                </Button>
                            )}
                        </div>
                    </div>
                )}

                {isSubmitted && (
                    <>
                        <div className="mt-4 sm:mt-6 p-4 sm:p-8 md:p-10 bg-indigo-900/10 border border-indigo-500/20 rounded-2xl sm:rounded-[2rem] text-center space-y-4 sm:space-y-6">
                            <div className="mx-auto w-14 h-14 sm:w-16 sm:h-16 bg-yellow-100 text-yellow-600 rounded-2xl flex items-center justify-center">
                                <Trophy className="h-7 w-7 sm:h-8 sm:w-8" />
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black">{translateUI(language, 'Kết quả thi thử', 'Mock Exam Result')}</h2>
                            <p className="text-4xl sm:text-5xl font-black text-indigo-600 break-words">
                                {score} <span className="text-xl sm:text-2xl text-zinc-400">/ {scoredQuestionCount}</span>
                            </p>
                            {questions.length > scoredQuestionCount && (
                                <p className="text-sm text-[rgb(var(--muted-foreground))]">
                                    {translateUI(language, `${questions.length - scoredQuestionCount} câu tự luận không tính điểm.`, `${questions.length - scoredQuestionCount} open-ended questions are not scored.`)}
                                </p>
                            )}
                            {scoredQuestionCount === 0 && (
                                <p className="text-sm text-[rgb(var(--muted-foreground))]">
                                    {translateUI(language, "Bài thi này không có câu được chấm tự động.", "This exam has no automatically graded questions.")}
                                </p>
                            )}
                            <div className="flex flex-col sm:flex-row justify-center gap-2.5 sm:gap-4">
                                <Button variant="outline" onClick={() => window.location.reload()} className="w-full sm:w-auto h-11 sm:h-12 rounded-xl sm:rounded-2xl px-4 sm:px-8 text-sm sm:text-base font-bold">
                                    {translateUI(language, 'Thử lại bài mới', 'Try another exam')}
                                </Button>
                                <Button onClick={() => router.push('/courses')} className="w-full sm:w-auto h-11 sm:h-12 rounded-xl sm:rounded-2xl px-4 sm:px-8 text-sm sm:text-base font-bold bg-indigo-600">
                                    {translateUI(language, 'Về trang chủ', 'Go to courses')}
                                </Button>
                            </div>
                        </div>
                        <div className="space-y-6 pt-6">
                            {questions.map((question, index) => {
                                const isCorrect = (() => {
                                    if (question.type === "open") return undefined;
                                    if (question.type === 'multiple') return arraysEqual(answers[index], question.correctAnswer);
                                    return (question.correctAnswer || []).includes(answers[index]);
                                })();
                                return (
                                    <ExamQuestion
                                        key={index}
                                        index={index}
                                        question={question}
                                        selected={answers[index]}
                                        readOnly
                                        isCorrect={isCorrect}
                                        language={language}
                                    />
                                );
                            })}
                        </div>
                    </>
                )}

                <ConfirmDialog
                    isOpen={confirmOpen}
                    onCancel={() => setConfirmOpen(false)}
                    onConfirm={() => {
                        setConfirmOpen(false);
                        handleSubmit();
                    }}
                    title={translateUI(language, "Nộp bài thi?", "Submit Exam?")}
                    description={questions.length - answeredCount > 0
                        ? (translateUI(language, "Bạn còn {__AI_UI_0__} câu hỏi chưa chọn đáp án. Bạn có chắc chắn muốn nộp bài thi không?", "You have {__AI_UI_0__} unanswered questions. Are you sure you want to submit the exam?", [(questions.length - answeredCount)], [(questions.length - answeredCount)]))
                        : (translateUI(language, "Bạn đã hoàn thành tất cả câu hỏi. Bạn có chắc chắn muốn nộp bài thi không?", "You have answered all questions. Are you sure you want to submit the exam?"))
                    }
                />

                <ConfirmDialog
                    isOpen={resumeDialogOpen}
                    title={translateUI(language, "Bạn đang làm dở bài", "You have an unfinished exam")}
                    description={translateUI(language, "Bạn có muốn tiếp tục bài thi thử đang làm dở không?", "Would you like to continue your unfinished mock exam?")}
                    confirmText={translateUI(language, "Làm tiếp", "Continue")}
                    cancelText={translateUI(language, "Làm bài mới", "Start a new exam")}
                    onConfirm={() => {
                        if (!resumeProgress) return;
                        resumeActionRef.current = true;
                        setQuestions(resumeProgress.questions);
                        setAnswers(resumeProgress.answers || {});
                        setRevealed(resumeProgress.revealed || {});
                        const restoredIndex = Math.min(
                            Math.max(resumeProgress.activeQuestionIndex || 0, 0),
                            resumeProgress.questions.length - 1
                        );
                        setActiveQuestionIndex(restoredIndex);
                        previousActiveQuestionIndex.current = restoredIndex;
                        setTimeLeft(Math.max(resumeProgress.timeLeft || 0, 0));
                        setTotalTimeLimit(resumeProgress.totalTimeLimit || getExamTimeLimit(resumeProgress.questions.length));
                        setAnswerRevealMode(resumeProgress.answerRevealMode || "after-submit");
                        setIsStarted(true);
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
                            console.error("Error clearing saved mock exam progress:", error);
                        }
                        setResumeProgress(null);
                    }}
                />
            </main>
        </div>
    );
}
