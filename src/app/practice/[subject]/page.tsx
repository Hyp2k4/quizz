"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { useEffect, useState, use, useRef, Suspense } from "react";
import {
    getAllSubjectQuestions,
    getVisibleQuizzesBySubject,
    createNotification,
    getSubjectWrongQuestions,
    syncSubjectWrongQuestions
} from "@/services/quizService";
import { Navbar } from "@/components/layout/Navbar";
import { AnswerRevealModeSelector, type AnswerRevealMode } from "@/components/quiz/AnswerRevealModeSelector";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { useRouter, useSearchParams } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { toast } from "sonner";
import { db } from "@/lib/firebase";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

import {
    Trophy, CheckCircle, XCircle, AlertCircle, PlayCircle,
    BookOpen, LogIn, ArrowLeft, ArrowRight, Home, LayoutGrid, Zap, Check, Lightbulb
} from "lucide-react";
import confetti from "canvas-confetti";
import { motion, AnimatePresence } from "framer-motion";
import { Character, Expression } from "@/components/character/Character";

// Helper to compare arrays
const arraysEqual = (a: any[], b: any[]) => {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    const sortedA = [...a].sort();
    const sortedB = [...b].sort();
    return sortedA.every((val, index) => val === sortedB[index]);
};

function PracticeQuestion({
    question,
    index,
    selected,
    onChange,
    isRevealed = false,
    onReveal,
    language = 'vi'
}: any) {
    const [showHint, setShowHint] = useState(false);
    if (!question) return null;
    const isMultiple = question.type === 'multiple';
    const isOpen = question.type === 'open';

    const handleMultiChange = (opt: string, checked: boolean) => {
        if (isRevealed) return;
        const current = Array.isArray(selected) ? selected : [];
        if (checked) {
            onChange([...current, opt]);
        } else {
            onChange(current.filter(i => i !== opt));
        }
    };

    const isCorrect = isRevealed ? (() => {
        if (isOpen) return undefined;
        if (isMultiple) return arraysEqual(selected, question.correctAnswer);
        return (question.correctAnswer || []).includes(selected);
    })() : undefined;

    return (
        <Card className={`mb-6 border-l-4 shadow-md transition-colors ${isRevealed && isCorrect !== undefined ? (isCorrect ? 'border-l-green-500 bg-green-50/5' : 'border-l-red-500 bg-red-50/5') : 'border-l-indigo-500'}`}>
            <CardContent className="pt-6">
                <div className="flex gap-4">
                    <div className={`h-8 w-8 rounded-full flex items-center justify-center font-bold shrink-0 ${isRevealed && isCorrect !== undefined ? (isCorrect ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700') : 'bg-indigo-100 text-indigo-700'}`}>
                        {isRevealed && isCorrect !== undefined ? (isCorrect ? <CheckCircle className="h-5 w-5" /> : <XCircle className="h-5 w-5" />) : index + 1}
                    </div>
                    <div className="w-full">
                        <h3
                            className="font-semibold text-lg mb-4 text-zinc-800 dark:text-zinc-100"
                            style={{ fontSize: question.fontSize ? `${question.fontSize}px` : undefined, lineHeight: 1.5 }}
                            dangerouslySetInnerHTML={{ __html: question.text }}
                        />

                        {question.imageUrl && (
                            <div className="mb-6 rounded-2xl overflow-hidden bg-zinc-50 border border-zinc-100 dark:border-zinc-800">
                                <img src={question.imageUrl} alt="Question" className="max-h-[400px] w-auto mx-auto object-contain" />
                            </div>
                        )}

                        <div className="space-y-3">
                            {isOpen ? (
                                <div className="space-y-3">
                                    {isRevealed ? (
                                        <div className="w-full rounded-xl border bg-white dark:bg-black/20 overflow-hidden">
                                            <div className="p-4 border-b border-zinc-100 dark:border-zinc-800">
                                                <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-2">{translateUI(language, 'Bài làm của bạn', 'Your Answer')}</p>
                                                <p className="text-zinc-800 dark:text-zinc-200 text-base leading-relaxed">
                                                    {(selected as string || "").trim() || <span className="italic text-zinc-400">{translateUI(language, '(Không có câu trả lời)', '(No answer)')}</span>}
                                                </p>
                                            </div>
                                            <div className="space-y-2 bg-amber-50 p-4 dark:bg-amber-950/20">
                                                <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                                                    {translateUI(language, "Tự luận không được chấm tự động — hãy tự đối chiếu đáp án.", "Open-ended answers are not auto-graded — compare with the model answer yourself.")}
                                                </p>
                                                <p
                                                    className="text-sm font-medium text-zinc-800 dark:text-zinc-100 leading-relaxed"
                                                    dangerouslySetInnerHTML={{ __html: Array.isArray(question.correctAnswer) ? question.correctAnswer[0] : (question.correctAnswer || '') }}
                                                />
                                                {question.answerImageUrl && (
                                                    <img src={question.answerImageUrl} alt="Answer" className="mt-3 max-h-[250px] w-auto rounded-xl object-contain" />
                                                )}
                                            </div>
                                        </div>
                                    ) : (
                                        <textarea
                                            className="w-full p-3 rounded-lg border bg-white dark:bg-black/20 min-h-[100px] outline-none focus:ring-2 ring-indigo-500/20 transition-all"
                                            placeholder={translateUI(language, "Nhập câu trả lời của bạn...", "Type your answer...")}
                                            value={selected as string || ''}
                                            onChange={(e) => onChange(e.target.value)}
                                        />
                                    )}
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 gap-3">
                                    {question.options?.map((opt: string, i: number) => {
                                        const isSelected = isMultiple ? (selected as string[])?.includes(opt) : selected === opt;
                                        const isActuallyCorrect = isRevealed && (isMultiple ? question.correctAnswer?.includes(opt) : question.correctAnswer?.[0] === opt);

                                        let optionClass = `flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${isRevealed ? 'cursor-default' : 'hover:bg-indigo-50 dark:hover:bg-zinc-800'}`;

                                        if (isRevealed) {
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
                                                    onChange={() => !isRevealed && (isMultiple ? handleMultiChange(opt, !isSelected) : onChange(opt))}
                                                    disabled={isRevealed}
                                                    className="mt-0.5 w-4 h-4 text-indigo-600 shrink-0"
                                                />
                                                <span
                                                    className="text-sm font-medium"
                                                    dangerouslySetInnerHTML={{ __html: opt }}
                                                    style={{ fontSize: question.answerFontSize ? `${question.answerFontSize}px` : undefined }}
                                                />
                                            </label>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {question.hint && !isRevealed && (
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

                        {isRevealed && !isOpen && (
                            <motion.div
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="mt-6 p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-900/10 border border-indigo-100 dark:border-indigo-800"
                            >
                                <div className="flex items-center gap-2 mb-2 text-indigo-600 dark:text-indigo-400 font-bold text-sm">
                                    <AlertCircle className="h-4 w-4" />
                                    {translateUI(language, 'Giải thích & Đáp án', 'Explanation & Answer')}
                                </div>
                                <div className="text-sm space-y-2">
                                    <p><span className="font-bold">{translateUI(language, 'Đáp án đúng', 'Correct Answer')}:</span> {Array.isArray(question.correctAnswer) ? question.correctAnswer.join(", ") : question.correctAnswer}</p>
                                    {question.explanation && <p className="text-zinc-600 dark:text-zinc-400 italic">"{question.explanation}"</p>}
                                </div>
                            </motion.div>
                        )}
                        {isRevealed && isOpen && question.explanation && (
                            <motion.div
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="mt-3 p-3 rounded-2xl bg-sky-50 dark:bg-sky-900/10 border border-sky-100 dark:border-sky-800"
                            >
                                <div className="flex items-center gap-2 mb-1 text-sky-600 dark:text-sky-400 font-bold text-xs">
                                    <AlertCircle className="h-3.5 w-3.5" />
                                    {translateUI(language, 'Giải thích', 'Explanation')}
                                </div>
                                <p className="text-sm text-zinc-600 dark:text-zinc-400 italic">"{question.explanation}"</p>
                            </motion.div>
                        )}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

function PracticeContent({ params }: { params: Promise<{ subject: string }> }) {
    const { subject: rawSubject } = use(params);
    const subject = decodeURIComponent(rawSubject);
    const router = useRouter();
    const searchParams = useSearchParams();
    const mode = searchParams.get('mode');
    const progressStorageKey = `lustio:practice-progress:${encodeURIComponent(subject)}:${mode || "all"}`;
    const { user, userData, login, refreshUserData } = useAuth();
    const { language } = useLanguage();

    const [quizzes, setQuizzes] = useState<any[]>([]);
    const [selectedQuizzes, setSelectedQuizzes] = useState<Record<string, boolean>>({});
    const [questions, setQuestions] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isStarted, setIsStarted] = useState(false);
    const [answers, setAnswers] = useState<Record<number, any>>({});
    const [revealed, setRevealed] = useState<Record<number, boolean>>({});
    const [score, setScore] = useState(0);
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [answerRevealMode, setAnswerRevealMode] = useState<AnswerRevealMode>("after-submit");
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [unansweredCount, setUnansweredCount] = useState(0);
    const [resumeProgress, setResumeProgress] = useState<{
        questions: typeof questions;
        answers: typeof answers;
        revealed: typeof revealed;
        currentQuestionIndex: number;
        answerRevealMode: AnswerRevealMode;
    } | null>(null);
    const [resumeDialogOpen, setResumeDialogOpen] = useState(false);
    const resumeActionRef = useRef(false);
    const checkedProgressKeyRef = useRef<string | null>(null);

    useEffect(() => {
        async function fetch() {
            setLoading(true);
            try {
                if (mode === 'wrong' && user) {
                    const qs = await getSubjectWrongQuestions(user.uid, subject);
                    setQuestions(qs.filter(question => question && question.type !== "open"));
                } else {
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

                    // Default: select all
                    const initialSelected: Record<string, boolean> = {};
                    sortedQuizzes.forEach(q => {
                        if (q.id) initialSelected[q.id] = true;
                    });
                    setSelectedQuizzes(initialSelected);
                }
            } catch (error) {
                console.error("Error fetching subject data:", error);
            } finally {
                setLoading(false);
            }
        }
        if (user || mode !== 'wrong') {
            fetch();
        }
    }, [subject, mode, user]);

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
            console.error("Error reading saved practice progress:", error);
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
                currentQuestionIndex,
                answerRevealMode
            }));
        } catch (error) {
            console.error("Error saving practice progress:", error);
        }
    }, [isStarted, isSubmitted, progressStorageKey, questions, answers, revealed, currentQuestionIndex, answerRevealMode]);

    useEffect(() => {
        const questionCount = questions.length;
        if (!isStarted || isSubmitted || confirmOpen || questionCount === 0) return;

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
                const question = questions[currentQuestionIndex];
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
                        if (mode === "wrong" && user && subject) {
                            const correctAnswers = Array.isArray(question.correctAnswer)
                                ? question.correctAnswer
                                : [question.correctAnswer || ""];
                            void syncSubjectWrongQuestions(user.uid, subject, [{
                                question,
                                isCorrect: correctAnswers.includes(option)
                            }]);
                        }
                    }
                }
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [questions, currentQuestionIndex, answerRevealMode, revealed, isStarted, isSubmitted, confirmOpen, mode, user, subject]);

    const handleStartPractice = () => {
        try {
            localStorage.removeItem(progressStorageKey);
        } catch (error) {
            console.error("Error clearing saved practice progress:", error);
        }
        setResumeProgress(null);

        let allQuestions: any[] = [];
        quizzes.forEach(quiz => {
            const validQs = (quiz.questions || []).filter((q: any) =>
                q.type === 'open' || (q.correctAnswer && q.correctAnswer.length > 0)
            );
            allQuestions = [...allQuestions, ...validQs];
        });

        if (allQuestions.length === 0) {
            toast.error(translateUI(language, "Môn học này không có câu hỏi hợp lệ!", "This subject has no valid questions!"));
            return;
        }

        const shuffled = [...allQuestions];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        setQuestions(shuffled.filter(Boolean));
        setIsStarted(true);
    };

    const handleCheckCurrent = async (answerOverride?: any) => {
        const q = questions[currentQuestionIndex];
        if (!q) return;
        if (q.type === "open") {
            setRevealed(prev => ({ ...prev, [currentQuestionIndex]: true }));
            return;
        }
        const userAns = answerOverride ?? answers[currentQuestionIndex];
        const correctArr = Array.isArray(q.correctAnswer) ? q.correctAnswer : [q.correctAnswer || ""];
        const isCorrect = q.type === 'multiple'
            ? arraysEqual(userAns as string[], correctArr)
            : correctArr.includes(userAns as string);

        setRevealed(prev => ({ ...prev, [currentQuestionIndex]: true }));

        if (mode === 'wrong' && user && subject) {
            await syncSubjectWrongQuestions(user.uid, subject, [{ question: q, isCorrect }]);
        }
    };

    const onPreSubmit = () => {
        const total = questions.length;
        let answered = 0;
        questions.forEach((_, idx) => {
            const ans = answers[idx];
            if (ans !== undefined && (Array.isArray(ans) ? ans.length > 0 : String(ans).trim() !== "")) {
                answered++;
            }
        });
        setUnansweredCount(total - answered);
        setConfirmOpen(true);
    };

    const handleSubmit = async () => {
        try {
            localStorage.removeItem(progressStorageKey);
        } catch (error) {
            console.error("Error clearing saved practice progress:", error);
        }

        let calculatedScore = 0;
        const totalScoredQuestions = questions.filter(question => question.type !== "open").length;
        const allRevealed: Record<number, boolean> = {};

        questions.forEach((q, idx) => {
            allRevealed[idx] = true;
            if (q.type === "open") return;
            const userAns = answers[idx];
            const correctArr = Array.isArray(q.correctAnswer) ? q.correctAnswer : [q.correctAnswer || ""];
            const isCorrect = q.type === 'multiple'
                ? arraysEqual(userAns as string[], correctArr)
                : correctArr.includes(userAns as string);

            if (isCorrect) {
                calculatedScore++;
            }
        });

        setScore(calculatedScore);
        setRevealed(allRevealed);
        setIsSubmitted(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });

        if (user && subject) {
            const syncData = questions.flatMap((q, idx) => {
                if (q.type === "open") return [];
                const userAns = answers[idx];
                const correctArr = Array.isArray(q.correctAnswer) ? q.correctAnswer : [q.correctAnswer || ""];
                const isCorrect = q.type === 'multiple'
                    ? arraysEqual(userAns as string[], correctArr)
                    : correctArr.includes(userAns as string);
                return [{ question: q, isCorrect }];
            });
            if (syncData.length) await syncSubjectWrongQuestions(user.uid, subject, syncData);
        }

        if (userData && user) {
            const earnedCoins = totalScoredQuestions > 0
                ? Math.round((calculatedScore / totalScoredQuestions) * 1000)
                : 0;
            if (earnedCoins > 0) {
                try {
                    const { earnMonkoins } = await import("@/services/monkoinService");
                    await earnMonkoins(earnedCoins, `practice:${subject}:${crypto.randomUUID()}`);
                    if (refreshUserData) await refreshUserData();
                    toast.success(translateUI(language, "Hoàn thành! Bạn nhận được {__AI_UI_0__} Monkoins!", "Completed! You earned {__AI_UI_0__} Monkoins!", [(earnedCoins)], [(earnedCoins)]));
                } catch (err) {
                    console.error("Error adding coins", err);
                }
            }
        }
    };

    if (loading) return (
        <div className="min-h-screen flex flex-col items-center justify-center gap-4">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-sky-600"></div>
            <p className="text-zinc-500 font-medium animate-pulse">Đang chuẩn bị bộ câu hỏi môn {subject}...</p>
        </div>
    );

    if (!user) {
        return (
            <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex flex-col">
                <Navbar />
                <main className="flex-1 flex items-center justify-center p-6">
                    <Card className="max-w-md w-full p-10 text-center space-y-8 rounded-[3rem] shadow-2xl border-none">
                        <div className="mx-auto w-24 h-24 bg-sky-50 dark:bg-sky-900/20 text-sky-600 rounded-[2rem] flex items-center justify-center mb-2 shadow-inner transform -rotate-6">
                            <LogIn className="h-12 w-12" />
                        </div>
                        <h2 className="text-3xl font-black">Đăng nhập để luyện tập</h2>
                        <p className="text-zinc-500">Hãy đăng nhập để theo dõi tiến độ luyện tập của bạn.</p>
                        <Button onClick={() => login()} className="w-full h-14 rounded-2xl bg-sky-600 text-lg font-bold shadow-lg shadow-sky-500/20">Đăng nhập ngay</Button>
                    </Card>
                </main>
            </div>
        );
    }

    if (!isStarted) {
        if (mode !== 'wrong') {
            const noQuizzes = quizzes.length === 0;
            const totalSelected = quizzes.reduce((sum, q) =>
                sum + (q.questions?.filter((question: any) =>
                    question.type === 'open' || (question.correctAnswer && question.correctAnswer.length > 0)
                ).length || 0), 0);

            return (
                <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
                    <Navbar />
                    <main className="pt-32 px-6 max-w-3xl mx-auto pb-20">
                        <Card className="p-8 md:p-10 space-y-8 rounded-[3rem] shadow-2xl border-none bg-white dark:bg-zinc-900/80 backdrop-blur-xl">
                            <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left justify-between pb-6 border-b border-zinc-100 dark:border-zinc-800">
                                <div className="flex items-center gap-4">
                                    <div className="w-16 h-16 bg-sky-50 dark:bg-sky-900/20 text-sky-600 rounded-2xl flex items-center justify-center shadow-inner shrink-0">
                                        <Zap className="h-8 w-8 text-yellow-500" />
                                    </div>
                                    <div>
                                        <h1 className="text-3xl font-black text-zinc-900 dark:text-zinc-50">
                                            {translateUI(language, "Luyện tập môn {__AI_UI_0__}", "Practice: {__AI_UI_0__}", [(subject)], [(subject)])}
                                        </h1>
                                        <p className="text-zinc-500 text-sm mt-1">
                                            {translateUI(language, 'Bộ câu hỏi gồm tất cả câu hợp lệ trong môn học.', 'The practice set includes all valid questions in this subject.')}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {noQuizzes ? (
                                <div className="text-center py-10 space-y-6">
                                    <div className="mx-auto w-20 h-20 bg-zinc-100 dark:bg-zinc-800 text-zinc-400 rounded-3xl flex items-center justify-center">
                                        <BookOpen className="h-10 w-10" />
                                    </div>
                                    <p className="text-zinc-500 max-w-sm mx-auto">
                                        {translateUI(language, 'Môn học này hiện chưa có chương/bài tập nào để luyện tập.', 'This subject does not have any chapters/exercises to practice yet.')}
                                    </p>
                                    <Button onClick={() => router.back()} className="rounded-2xl px-8 h-12 bg-sky-600">
                                        {translateUI(language, 'Quay lại', 'Go Back')}
                                    </Button>
                                </div>
                            ) : (
                                <div className="space-y-6">
                                    {/* Selection Info Box */}
                                    <div className="p-5 rounded-3xl bg-zinc-50 dark:bg-zinc-900/40 border border-zinc-100 dark:border-zinc-800 space-y-3">
                                        <div className="flex justify-between items-center text-sm">
                                            <span className="text-zinc-500 font-medium">
                                                {translateUI(language, 'Phạm vi:', 'Scope:')}
                                            </span>
                                            <span className="font-bold text-zinc-800 dark:text-zinc-200">
                                                {translateUI(language, 'Tất cả chương', 'All chapters')}
                                            </span>
                                        </div>
                                        <div className="flex justify-between items-center text-sm">
                                            <span className="text-zinc-500 font-medium">
                                                {translateUI(language, 'Tổng số câu hỏi hiện có:', 'Available pool:')}
                                            </span>
                                            <span className="font-bold text-zinc-800 dark:text-zinc-200">
                                                {totalSelected} {translateUI(language, 'câu hỏi', 'questions')}
                                            </span>
                                        </div>
                                        <div className="flex justify-between items-center text-sm pt-2 border-t border-zinc-200/50 dark:border-zinc-800/50">
                                            <span className="text-zinc-500 font-bold">
                                                {translateUI(language, 'Số câu trong bài luyện tập:', 'Questions in practice set:')}
                                            </span>
                                            <span className="font-black text-sky-600 dark:text-sky-400 text-base">
                                                {totalSelected} {translateUI(language, 'câu hỏi', 'questions')}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Start & Back Buttons */}
                                    <div className="flex flex-col gap-3 pt-2">
                                        <AnswerRevealModeSelector
                                            value={answerRevealMode}
                                            onChange={setAnswerRevealMode}
                                            language={language}
                                        />
                                        <Button
                                            onClick={handleStartPractice}
                                            disabled={totalSelected === 0}
                                            className="w-full h-16 rounded-3xl bg-sky-600 text-xl font-bold hover:scale-102 transition-all shadow-xl shadow-sky-500/20"
                                        >
                                            {translateUI(language, 'Bắt đầu luyện tập', 'Start Practice')}
                                        </Button>
                                        <Button variant="ghost" onClick={() => router.back()} className="text-zinc-400 hover:text-zinc-600 h-12">
                                            {translateUI(language, 'Quay lại', 'Back')}
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </Card>
                    </main>
                </div>
            );
        }

        // Keep wrong questions start screen simple as before
        const noQuestions = questions.length === 0;
        return (
            <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
                <Navbar />
                <main className="pt-32 px-6 max-w-2xl mx-auto pb-20">
                    <Card className="p-10 text-center space-y-8 rounded-[3rem] shadow-2xl border-none">
                        <div className="mx-auto w-24 h-24 bg-sky-50 dark:bg-sky-900/20 text-sky-600 rounded-[2rem] flex items-center justify-center mb-2 shadow-inner">
                            <LayoutGrid className="h-12 w-12" />
                        </div>
                        <div className="space-y-4">
                            <h1 className="text-4xl font-black text-zinc-900 dark:text-zinc-50">
                                {translateUI(language, "Ôn tập câu sai: {__AI_UI_0__}", "Review Errors: {__AI_UI_0__}", [(subject)], [(subject)])}
                            </h1>
                            <p className="text-zinc-500 leading-relaxed">
                                {noQuestions
                                    ? (translateUI(language, 'Chúc mừng! Bạn hiện tại không có câu hỏi nào bị trả lời sai trong môn học này.', 'Congratulations! You currently have no incorrect questions in this subject.'))
                                    : (translateUI(language, 'Bạn đang ôn tập lại toàn bộ câu hỏi đã từng trả lời sai của môn học này. Hãy trả lời chính xác để tự động loại bỏ chúng khỏi danh sách ôn tập!', 'You are reviewing all questions you previously answered incorrectly. Answer correctly to automatically remove them from the review list!'))}
                            </p>
                            {!noQuestions && (
                                <div className="flex justify-center gap-6 py-4">
                                    <div className="flex items-center gap-2 text-zinc-600 font-bold bg-zinc-100 dark:bg-zinc-800 px-4 py-2 rounded-2xl">
                                        <BookOpen className="h-5 w-5 text-sky-500" /> {questions.length} {translateUI(language, 'Câu hỏi', 'Questions')}
                                    </div>
                                    <div className="flex items-center gap-2 text-zinc-600 font-bold bg-zinc-100 dark:bg-zinc-800 px-4 py-2 rounded-2xl">
                                        <Zap className="h-5 w-5 text-yellow-500" /> {translateUI(language, 'Không giới hạn', 'Unlimited')}
                                    </div>
                                </div>
                            )}
                        </div>
                        {noQuestions ? (
                            <Button onClick={() => router.push('/review')} className="w-full h-16 rounded-3xl bg-sky-600 text-xl font-bold hover:scale-105 transition-transform shadow-xl shadow-sky-500/20">
                                {translateUI(language, 'Quay lại trang Ôn tập', 'Back to Review')}
                            </Button>
                        ) : (
                            <>
                                <AnswerRevealModeSelector
                                    value={answerRevealMode}
                                    onChange={setAnswerRevealMode}
                                    language={language}
                                />
                                <Button onClick={() => setIsStarted(true)} className="w-full h-16 rounded-3xl bg-sky-600 text-xl font-bold hover:scale-105 transition-transform shadow-xl shadow-sky-500/20">
                                    {translateUI(language, 'Bắt đầu ôn tập', 'Start Review')}
                                </Button>
                            </>
                        )}
                        <Button variant="ghost" onClick={() => router.back()} className="text-zinc-400">Quay lại</Button>
                    </Card>
                </main>
            </div>
        );
    }

    const answeredCount = questions.filter((_, index) => {
        const answer = answers[index];
        return answer !== undefined && (Array.isArray(answer)
            ? answer.length > 0
            : String(answer).trim() !== "");
    }).length;
    const scoredQuestionCount = questions.filter(question => question.type !== "open").length;
    const activeAnswer = answers[currentQuestionIndex];
    const hasActiveAnswer = Array.isArray(activeAnswer)
        ? activeAnswer.length > 0
        : String(activeAnswer ?? "").trim() !== "";

    return (
        <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
            <Navbar />



            <main className="pt-24 md:pt-32 px-4 md:px-6 max-w-4xl mx-auto pb-20 space-y-6">
                <div className="flex flex-col sm:flex-row justify-between items-center bg-indigo-50 dark:bg-indigo-900/20 p-3 md:p-4 rounded-xl sticky top-20 z-10 backdrop-blur-md shadow-sm gap-2 sm:gap-0">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 rounded-xl flex items-center justify-center shrink-0">
                            <LayoutGrid className="h-5 w-5" />
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest leading-none mb-1">
                                {translateUI(language, 'Đang luyện tập môn', 'Practicing')}
                            </p>
                            <p className="text-sm font-black truncate max-w-[180px] text-zinc-900 dark:text-zinc-50">{subject}</p>
                        </div>
                    </div>
                    {!isSubmitted && (
                        <div className="flex items-center gap-3">
                            <span className="text-sm text-[rgb(var(--muted-foreground))]">
                                {answeredCount} / {questions.length}
                            </span>
                            <Button
                                size="sm"
                                onClick={onPreSubmit}
                                className="rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold h-8 px-3"
                            >
                                {translateUI(language, 'Nộp bài', 'Submit')}
                            </Button>
                        </div>
                    )}
                </div>

                {isSubmitted && (
                    <div className="mt-8 mb-8 p-8 md:p-10 bg-indigo-50 dark:bg-indigo-900/10 rounded-[2rem] text-center space-y-6 border border-indigo-100 dark:border-indigo-800 shadow-lg animation-scale-in">
                        <div className="h-20 w-20 bg-yellow-100 text-yellow-600 rounded-3xl flex items-center justify-center mx-auto shadow-inner transform -rotate-6">
                            <Trophy className="h-10 w-10" />
                        </div>
                        <h2 className="text-3xl font-black text-zinc-900 dark:text-zinc-50">{translateUI(language, 'Hoàn thành Luyện tập!', 'Practice Completed!')}</h2>
                        <div className="text-5xl font-black text-indigo-600 dark:text-indigo-400">
                            {score} <span className="text-2xl text-zinc-400">/ {scoredQuestionCount}</span>
                        </div>
                        {questions.length > scoredQuestionCount && (
                            <p className="text-sm text-[rgb(var(--muted-foreground))]">
                                {translateUI(language, `${questions.length - scoredQuestionCount} câu tự luận không tính điểm.`, `${questions.length - scoredQuestionCount} open-ended questions are not scored.`)}
                            </p>
                        )}
                        <div className="flex justify-center gap-4 pt-4">
                            <Button onClick={() => window.location.reload()} className="h-12 rounded-2xl px-8 font-bold bg-indigo-600 hover:bg-indigo-700">
                                {translateUI(language, 'Luyện tập lại', 'Practice Again')}
                            </Button>
                            <Button variant="outline" onClick={() => router.push('/courses')} className="h-12 rounded-2xl px-8 font-bold">
                                {translateUI(language, 'Về trang chủ', 'Go to Home')}
                            </Button>
                        </div>
                    </div>
                )}

                <div className="space-y-6 pt-6 transition-all">
                    {!isSubmitted && questions.length > 0 && (
                        <div className="space-y-6">
                            {/* Question Map */}
                            <div className="p-4 md:p-6 bg-white dark:bg-zinc-900 rounded-[2rem] border border-zinc-150 dark:border-zinc-800 shadow-sm space-y-4">
                                <div className="flex justify-between items-center text-xs font-bold text-zinc-400 uppercase tracking-widest">
                                    <span>{translateUI(language, 'Bản đồ câu hỏi', 'Question Map')}</span>
                                    <span className="text-indigo-600 dark:text-indigo-400">
                                        {answeredCount} / {questions.length} {translateUI(language, 'đã làm', 'answered')}
                                    </span>
                                </div>
                                <div className="flex flex-wrap gap-2 md:gap-3">
                                    {questions.map((_, idx) => {
                                        const ans = answers[idx];
                                        const isAnswered = ans !== undefined && (Array.isArray(ans) ? ans.length > 0 : String(ans).trim() !== "");
                                        const isActive = idx === currentQuestionIndex;
                                        return (
                                            <button
                                                key={idx}
                                                onClick={() => setCurrentQuestionIndex(idx)}
                                                className={`w-10 h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl font-bold text-sm md:text-base transition-all flex items-center justify-center border-2 ${isActive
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

                            {/* Active Question */}
                            <PracticeQuestion
                                index={currentQuestionIndex}
                                question={questions[currentQuestionIndex]}
                                selected={answers[currentQuestionIndex] || (questions[currentQuestionIndex]?.type === 'multiple' ? [] : "")}
                                onChange={(val: any) => {
                                    setAnswers(prev => ({ ...prev, [currentQuestionIndex]: val }));
                                    if (answerRevealMode === "immediate" && questions[currentQuestionIndex]?.type === "single") {
                                        void handleCheckCurrent(val);
                                    }
                                }}
                                onReveal={() => setRevealed(prev => ({ ...prev, [currentQuestionIndex]: true }))}
                                isRevealed={!!revealed[currentQuestionIndex]}
                                language={language}
                            />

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
                                    <span className="text-zinc-900 dark:text-zinc-100">{currentQuestionIndex + 1}</span> / {questions.length}
                                    <span className="block text-[10px] font-medium text-zinc-400">
                                        {translateUI(language, "← → · 1–4: đáp án A–D", "← → · 1–4: answers A–D")}
                                    </span>
                                </span>

                                <div className="flex gap-2">
                                    {answerRevealMode === "immediate" &&
                                        (questions[currentQuestionIndex]?.type === 'open' || questions[currentQuestionIndex]?.type === 'multiple') &&
                                        !revealed[currentQuestionIndex] && (
                                        <Button
                                            onClick={() => handleCheckCurrent()}
                                            disabled={
                                                answers[currentQuestionIndex] === undefined ||
                                                (Array.isArray(answers[currentQuestionIndex]) && answers[currentQuestionIndex].length === 0) ||
                                                String(answers[currentQuestionIndex] ?? "").trim() === ""
                                            }
                                            className="rounded-2xl px-4 md:px-6 font-bold h-12 bg-yellow-500 text-white hover:bg-yellow-600 shadow-lg shadow-yellow-500/20"
                                        >
                                            {questions[currentQuestionIndex]?.type === "open"
                                                ? translateUI(language, "Hiện đáp án mẫu", "Show model answer")
                                                : translateUI(language, 'Kiểm tra', 'Check')}
                                        </Button>
                                    )}

                                    {currentQuestionIndex < questions.length - 1 ? (
                                        <Button
                                            onClick={() => {
                                                const currentQ = questions[currentQuestionIndex];
                                                if (
                                                    answerRevealMode === "immediate" &&
                                                    !revealed[currentQuestionIndex] &&
                                                    (currentQ?.type === 'open' || (currentQ?.type === 'multiple' && hasActiveAnswer))
                                                ) return;
                                                setCurrentQuestionIndex(prev => Math.min(questions.length - 1, prev + 1));
                                            }}
                                            disabled={
                                                answerRevealMode === "immediate" &&
                                                !revealed[currentQuestionIndex] &&
                                                (questions[currentQuestionIndex]?.type === 'open' ||
                                                    (questions[currentQuestionIndex]?.type === 'multiple' && hasActiveAnswer))
                                            }
                                            className="rounded-2xl px-4 md:px-6 font-bold h-12 bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg shadow-indigo-500/20"
                                        >
                                            {translateUI(language, 'Tiếp theo', 'Next')}
                                            <ArrowRight className="h-5 w-5 ml-1 hidden sm:block" />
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
                        </div>
                    )}

                    {isSubmitted && questions.map((q, i) => (
                        <PracticeQuestion
                            key={i}
                            index={i}
                            question={q}
                            selected={answers[i] || (q?.type === 'multiple' ? [] : "")}
                            onChange={(val: any) => setAnswers(prev => ({ ...prev, [i]: val }))}
                            isRevealed={revealed[i]}
                            language={language}
                        />
                    ))}
                </div>

                <ConfirmDialog
                    isOpen={confirmOpen}
                    title={translateUI(language, "Nộp bài luyện tập?", "Submit Practice?")}
                    description={unansweredCount > 0
                        ? (translateUI(language, "Bạn còn {__AI_UI_0__} câu chưa chọn đáp án. Bạn có chắc chắn muốn nộp bài?", "You have {__AI_UI_0__} unanswered questions. Are you sure you want to submit?", [(unansweredCount)], [(unansweredCount)]))
                        : (translateUI(language, "Bạn có chắc chắn muốn hoàn thành bài luyện tập?", "Are you sure you want to finish the practice?"))
                    }
                    confirmText={translateUI(language, "Nộp bài", "Submit")}
                    variant={unansweredCount > 0 ? 'danger' : 'info'}
                    onConfirm={() => {
                        setConfirmOpen(false);
                        handleSubmit();
                    }}
                    onCancel={() => setConfirmOpen(false)}
                />

                <ConfirmDialog
                    isOpen={resumeDialogOpen}
                    title={translateUI(language, "Bạn đang làm dở bài", "You have an unfinished practice")}
                    description={translateUI(language, "Bạn có muốn tiếp tục bài luyện tập đang làm dở không?", "Would you like to continue your unfinished practice?")}
                    confirmText={translateUI(language, "Làm tiếp", "Continue")}
                    cancelText={translateUI(language, "Làm bài mới", "Start a new practice")}
                    onConfirm={() => {
                        if (!resumeProgress) return;
                        resumeActionRef.current = true;
                        setQuestions(resumeProgress.questions);
                        setAnswers(resumeProgress.answers || {});
                        setRevealed(resumeProgress.revealed || {});
                        setCurrentQuestionIndex(Math.min(
                            Math.max(resumeProgress.currentQuestionIndex || 0, 0),
                            resumeProgress.questions.length - 1
                        ));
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
                            console.error("Error clearing saved practice progress:", error);
                        }
                        setResumeProgress(null);
                    }}
                />

            </main>
        </div>
    );
}

export default function SubjectPracticePage({ params }: { params: Promise<{ subject: string }> }) {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex flex-col items-center justify-center gap-4">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-sky-600"></div>
            </div>
        }>
            <PracticeContent params={params} />
        </Suspense>
    );
}
