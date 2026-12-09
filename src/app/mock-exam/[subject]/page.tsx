"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { useEffect, useState, use, useRef } from "react";
import {
    getMockExamQuestions,
    saveMockExamResult,
    getMockExamLeaderboard,
    createNotification,
    getQuizzesBySubject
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
import { getOpenGradingConfig } from "@/services/openGradingService";
import { gradeOpenAnswer } from "@/utils/openGrading";

// Helper to format time for countdown (MM:SS)
const formatCountdown = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
};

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
        <Card className={`mb-6 border-l-4 shadow-md transition-colors ${readOnly ? (isCorrect ? 'border-l-green-500 bg-green-50/10' : 'border-l-red-500 bg-red-50/10') : 'border-l-indigo-500'}`}>
            <CardContent className="pt-6">
                <div className="flex gap-4">
                    <div className={`h-8 w-8 rounded-full flex items-center justify-center font-bold shrink-0 shadow-sm ${readOnly ? (isCorrect ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700') : 'bg-indigo-100 text-indigo-700'}`}>
                        {readOnly ? (isCorrect ? <CheckCircle className="h-5 w-5" /> : <XCircle className="h-5 w-5" />) : index + 1}
                    </div>
                    <div className="w-full min-w-0">
                        <h3
                            className="font-semibold text-lg mb-4 text-zinc-800 dark:text-zinc-100 break-words"
                            style={{ fontSize: question.fontSize ? `${question.fontSize}px` : undefined, lineHeight: 1.5 }}
                            dangerouslySetInnerHTML={{ __html: question.text }}
                        />

                        {question.imageUrl && (
                            <div className="mb-6 rounded-2xl overflow-hidden bg-zinc-50 border border-zinc-100 dark:border-zinc-800">
                                <img src={question.imageUrl} alt="Question" className="max-h-[400px] w-auto mx-auto object-contain" />
                            </div>
                        )}

                        <div className="grid grid-cols-1 gap-3">
                            {isOpen ? (
                                readOnly ? (
                                    <div className="w-full p-3 rounded-lg border border-zinc-100 dark:border-zinc-800 bg-white dark:bg-black/20 min-h-[100px]">
                                        <p className="mb-4 text-zinc-800 dark:text-zinc-200 text-base leading-relaxed">
                                            {(() => {
                                                const uStr = selected as string || "";
                                                const cStr = Array.isArray(question.correctAnswer) ? question.correctAnswer[0] : (question.correctAnswer || "");
                                                const cWords = cStr.toLowerCase().split(/\s+/).filter(Boolean);
                                                
                                                return uStr.split(/(\s+)/).map((wordOrSpace, idx) => {
                                                    if (!wordOrSpace.trim()) return <span key={idx}>{wordOrSpace}</span>;
                                                    
                                                    // Remove punctuation for checking if needed, but simple includes is ok
                                                    const cleanWord = wordOrSpace.toLowerCase().replace(/[.,!?;:()]/g, "");
                                                    const isMatch = cWords.some((cw: string) => cw.replace(/[.,!?;:()]/g, "") === cleanWord);
                                                    
                                                    return (
                                                        <span key={idx} className={isMatch ? "text-green-600 font-bold bg-green-100 dark:bg-green-900/30 px-1 rounded" : ""}>
                                                            {wordOrSpace}
                                                        </span>
                                                    );
                                                });
                                            })()}
                                        </p>
                                        
                                        <div className="mt-4 p-4 bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-900/50 rounded-xl">
                                            <p className="text-sm font-bold text-indigo-800 dark:text-indigo-400 mb-1">Đáp án mẫu:</p>
                                            <p className="text-indigo-700 dark:text-indigo-300">{Array.isArray(question.correctAnswer) ? question.correctAnswer[0] : question.correctAnswer}</p>
                                            <p className="text-sm mt-3 font-medium text-indigo-700 dark:text-indigo-300 bg-white dark:bg-black/20 inline-block px-3 py-1 rounded-lg">
                                                Tỉ lệ khớp: {(() => {
                                                    const uStr = selected as string || "";
                                                    const cStr = Array.isArray(question.correctAnswer) ? question.correctAnswer[0] : (question.correctAnswer || "");
                                                    const cWords = cStr.toLowerCase().replace(/[.,!?;:()]/g, "").split(/\s+/).filter(Boolean);
                                                    const uWords = uStr.toLowerCase().replace(/[.,!?;:()]/g, "").split(/\s+/).filter(Boolean);
                                                    let matches = 0;
                                                    const cWordsTemp = [...cWords];
                                                    uWords.forEach(w => {
                                                        const idx = cWordsTemp.indexOf(w);
                                                        if (idx !== -1) {
                                                            matches++;
                                                            cWordsTemp.splice(idx, 1);
                                                        }
                                                    });
                                                    return cWords.length > 0 ? Math.round((matches / cWords.length) * 100) : 0;
                                                })()}%
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        <textarea
                                            className="w-full p-3 rounded-lg border border-zinc-100 dark:border-zinc-800 bg-white dark:bg-black/20 min-h-[100px] focus:border-indigo-500 outline-none transition-all"
                                            placeholder={translateUI(language, "Nhập câu trả lời...", "Type answer...")}
                                            value={selected as string || ''}
                                            onChange={(e) => !readOnly && onChange(e.target.value)}
                                            disabled={readOnly}
                                        />
                                        {!readOnly && onCheck && String(selected || "").trim() !== "" && (
                                            <div className="flex justify-end">
                                                <Button size="sm" onClick={onCheck} className="rounded-full">
                                                    {translateUI(language, 'Kiểm tra đáp án', 'Check answer')}
                                                </Button>
                                            </div>
                                        )}
                                    </>
                                )
                            ) : (
                                question.options?.map((opt: string, i: number) => {
                                    const isSelected = isMultiple ? (selected as string[])?.includes(opt) : selected === opt;
                                    const isActuallyCorrect = readOnly && (isMultiple ? question.correctAnswer?.includes(opt) : question.correctAnswer?.[0] === opt);

                                    let optionClass = `flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${readOnly ? 'cursor-default' : 'hover:bg-indigo-50 dark:hover:bg-zinc-800'}`;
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
                                                className="text-sm break-words"
                                                dangerouslySetInnerHTML={{ __html: opt }}
                                                style={{ fontSize: question.answerFontSize ? `${question.answerFontSize}px` : undefined }}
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
    const router = useRouter();
    const { user, userData, login, refreshUserData } = useAuth();
    const { language } = useLanguage();

    const [quizzes, setQuizzes] = useState<any[]>([]);
    const [selectedQuizzes, setSelectedQuizzes] = useState<Record<string, boolean>>({});
    const [examQuestionLimit, setExamQuestionLimit] = useState<40 | 60>(40);
    const [questions, setQuestions] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isStarted, setIsStarted] = useState(false);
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
    const [openGradingCfg, setOpenGradingCfg] = useState<any>(null);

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

    const handleStartExam = () => {
        const activeQuizzes = quizzes.filter(q => selectedQuizzes[q.id!]);
        let pool: any[] = [];
        activeQuizzes.forEach(quiz => {
            const valid = quiz.questions.filter((q: any) =>
                q.type === 'open' || (q.correctAnswer && q.correctAnswer.length > 0)
            );
            pool = [...pool, ...valid];
        });

        if (pool.length === 0) {
            toast.error(translateUI(language, "Vui lòng chọn chương có câu hỏi để thi!", "Please select chapters containing questions to start the exam!"));
            return;
        }

        // Pick up to the selected limit of questions randomly
        const shuffled = pool.sort(() => Math.random() - 0.5);
        const examQuestions = shuffled.slice(0, examQuestionLimit);

        setQuestions(examQuestions);

        // Calculate limit: 40 qs -> 60 mins, 60 qs -> 90 mins
        const chosenLimit = examQuestionLimit;
        const timeLimitForMode = chosenLimit === 40 ? 3600 : 5400;

        // Scale time limit down if there are fewer questions than the selected limit
        const limit = examQuestions.length >= chosenLimit
            ? timeLimitForMode
            : Math.max(300, Math.round((examQuestions.length / chosenLimit) * timeLimitForMode));

        setTimeLeft(limit);
        setTotalTimeLimit(limit);

        setIsStarted(true);
    };

    useEffect(() => {
        async function fetch() {
            setLoading(true);
            try {
                getOpenGradingConfig().then(setOpenGradingCfg).catch(() => {});
                const subjectQuizzes = await getQuizzesBySubject(subject, undefined, 100);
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

        let calculatedScore = 0;
        questions.forEach((q, idx) => {
            const userAns = answers[idx];
            const correctArr = Array.isArray(q.correctAnswer) ? q.correctAnswer : [q.correctAnswer || ""];
            let isItemCorrect = false;

            if (q.type === 'multiple') isItemCorrect = arraysEqual(userAns as string[], correctArr);
            else if (q.type === 'single') isItemCorrect = correctArr.includes(userAns as string);
            else {
                isItemCorrect = gradeOpenAnswer((userAns as string) || "", (correctArr[0] as string) || "", openGradingCfg || undefined).isCorrect;
            }

            if (isItemCorrect) calculatedScore++;
        });

        setScore(calculatedScore);
        setIsSubmitted(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });

        if (user) {
            await saveMockExamResult({
                subject,
                userId: user.uid,
                userName: user.displayName || "Anonymous",
                score: calculatedScore,
                totalQuestions: questions.length,
                timeTakenMs: (totalTimeLimit - timeLeft) * 1000
            });
            getMockExamLeaderboard(subject).then(setLeaderboard);

            await createNotification({
                userId: user.uid,
                type: 'quiz_complete',
                title: translateUI(language, 'Kết quả thi thử', 'Mock Exam Result'),
                message: `${translateUI(language, 'Bạn đã hoàn thành thi thử môn', 'You completed mock exam for')} ${subject}: ${calculatedScore}/${questions.length}`,
                link: `/mock-exam/${encodeURIComponent(subject)}`
            });

            // Award Snowy Coins
            if (userData) {
                const earnedCoins = Math.round((calculatedScore / questions.length) * 1000);
                if (earnedCoins > 0) {
                    try {
                        const { doc, updateDoc, increment } = await import("firebase/firestore");
                        const { db } = await import("@/lib/firebase");
                        const userRef = doc(db, "users", user.uid);
                        await updateDoc(userRef, {
                            snowyCoins: increment(earnedCoins)
                        });
                        if (refreshUserData) await refreshUserData();
                        toast.success(translateUI(language, "Bạn nhận được {__AI_UI_0__} Snowy Coins! ❄️", "You earned {__AI_UI_0__} Snowy Coins! ❄️", [(earnedCoins)], [(earnedCoins)]));
                    } catch (err) {
                        console.error("Error adding coins", err);
                    }
                }
            }
        }

        if (calculatedScore / questions.length >= 0.8) {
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
                <main className="pt-32 px-4 sm:px-6 max-w-2xl mx-auto pb-20">
                    <Card className="p-6 sm:p-10 space-y-6 sm:space-y-8 rounded-[2rem] sm:rounded-[3rem] shadow-2xl border-none bg-white dark:bg-zinc-900">
                        <div className="text-center">
                            <div className="mx-auto w-20 h-20 sm:w-24 sm:h-24 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 rounded-[1.5rem] sm:rounded-[2rem] flex items-center justify-center mb-4 shadow-inner transform -rotate-6">
                                <Trophy className="h-10 w-10 sm:h-12 sm:w-12" />
                            </div>
                            <h1 className="text-2xl sm:text-4xl font-black text-zinc-900 dark:text-zinc-50 leading-tight">
                                {translateUI(language, "Thi thử môn {__AI_UI_0__}", "Mock Exam: {__AI_UI_0__}", [(subject)], [(subject)])}
                            </h1>
                            <p className="text-zinc-500 text-sm mt-2">
                                {translateUI(language, 'Chọn các chương bạn muốn thi thử. Hệ thống sẽ lấy ngẫu nhiên tối đa 40 câu hỏi và tính giờ làm bài.', 'Select chapters to include in your mock exam. Up to 40 random questions will be drawn with a countdown timer.')}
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
                                                className={`flex items-center justify-between p-3.5 rounded-2xl border-2 transition-all cursor-pointer select-none ${isChecked
                                                        ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-900/20'
                                                        : 'border-zinc-150 dark:border-zinc-800/80 bg-white dark:bg-zinc-900/40 hover:border-zinc-200 dark:hover:border-zinc-700'
                                                    }`}
                                            >
                                                <div className="flex items-center gap-3">
                                                    <div className={`w-5 h-5 rounded flex items-center justify-center border transition-all ${isChecked
                                                            ? 'bg-indigo-500 border-indigo-500 text-white'
                                                            : 'border-zinc-300 dark:border-zinc-700'
                                                        }`}>
                                                        {isChecked && <Check className="w-4 h-4 stroke-[3px]" />}
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <BookOpen className="h-4 w-4 text-indigo-500 shrink-0" />
                                                        <span className="text-sm font-bold text-zinc-800 dark:text-zinc-100 line-clamp-1 flex items-center gap-1">
                                                            {quiz.chapter !== undefined && quiz.chapter !== null && (quiz.chapter as any) !== "" ? (
                                                                <span className="text-indigo-600 dark:text-indigo-400 font-extrabold mr-1 shrink-0">
                                                                    [{translateUI(language, "Chương {__AI_UI_0__}", "Ch {__AI_UI_0__}", [(quiz.chapter)], [(quiz.chapter)])}]
                                                                </span>
                                                            ) : null}
                                                            <span>{quiz.title}</span>
                                                        </span>
                                                    </div>
                                                </div>
                                                <span className="text-xs font-semibold px-2.5 py-1 bg-zinc-100 dark:bg-zinc-800 text-zinc-500 rounded-lg shrink-0">
                                                    {validCount} {translateUI(language, 'câu', 'qs')}
                                                </span>
                                            </motion.div>
                                        );
                                    })}
                                </div>

                                {/* Select questions limit and time limit */}
                                <div className="space-y-3 pt-2">
                                    <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest">
                                        {translateUI(language, 'Chọn số câu hỏi và thời gian thi', 'Select question count and time limit')}
                                    </p>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div
                                            onClick={() => setExamQuestionLimit(40)}
                                            className={`p-4 rounded-2xl border-2 transition-all cursor-pointer text-center flex flex-col items-center justify-center gap-1 ${examQuestionLimit === 40
                                                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20 shadow-sm shadow-indigo-500/10'
                                                    : 'border-zinc-150 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 hover:border-zinc-200 dark:hover:border-zinc-700'
                                                }`}
                                        >
                                            <span className="text-2xl font-black text-indigo-600 dark:text-indigo-400">40</span>
                                            <span className="text-sm font-bold text-zinc-800 dark:text-zinc-200">{translateUI(language, '40 câu hỏi', '40 questions')}</span>
                                            <span className="text-xs text-zinc-500">{translateUI(language, 'Thời gian: 60 phút', 'Time: 60 mins')}</span>
                                        </div>
                                        <div
                                            onClick={() => setExamQuestionLimit(60)}
                                            className={`p-4 rounded-2xl border-2 transition-all cursor-pointer text-center flex flex-col items-center justify-center gap-1 ${examQuestionLimit === 60
                                                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20 shadow-sm shadow-indigo-500/10'
                                                    : 'border-zinc-150 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 hover:border-zinc-200 dark:hover:border-zinc-700'
                                                }`}
                                        >
                                            <span className="text-2xl font-black text-indigo-600 dark:text-indigo-400">60</span>
                                            <span className="text-sm font-bold text-zinc-800 dark:text-zinc-200">{translateUI(language, '60 câu hỏi', '60 questions')}</span>
                                            <span className="text-xs text-zinc-500">{translateUI(language, 'Thời gian: 90 phút', 'Time: 90 mins')}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/40 border border-zinc-150 dark:border-zinc-800 space-y-2 text-sm mt-4">
                                    <div className="flex justify-between items-center">
                                        <span className="text-zinc-500 font-medium">
                                            {translateUI(language, 'Đã chọn:', 'Selected Chapters:')}
                                        </span>
                                        <span className="font-bold text-zinc-800 dark:text-zinc-200">
                                            {selectedCount} / {quizzes.length} {translateUI(language, 'chương', 'chapters')}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-zinc-500 font-medium">
                                            {translateUI(language, "Tổng số câu hỏi sẽ thi (tối đa {__AI_UI_0__}):", "Exam questions pool (max {__AI_UI_0__}):", [(examQuestionLimit)], [(examQuestionLimit)])}
                                        </span>
                                        <span className="font-bold text-indigo-600 dark:text-indigo-400">
                                            {Math.min(examQuestionLimit, totalSelectedQuestionsCount)} {translateUI(language, 'câu hỏi', 'questions')}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-zinc-500 font-medium">
                                            {translateUI(language, 'Thời gian làm bài:', 'Time Limit:')}
                                        </span>
                                        <span className="font-bold text-zinc-800 dark:text-zinc-200">
                                            {Math.round((Math.min(examQuestionLimit, totalSelectedQuestionsCount) >= examQuestionLimit ? (examQuestionLimit === 40 ? 3600 : 5400) : Math.max(300, Math.round((Math.min(examQuestionLimit, totalSelectedQuestionsCount) / examQuestionLimit) * (examQuestionLimit === 40 ? 3600 : 5400)))) / 60)} {translateUI(language, 'phút', 'minutes')}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        )}

                        <AnswerRevealModeSelector
                            value={answerRevealMode}
                            onChange={setAnswerRevealMode}
                            language={language}
                        />
                        <Button
                            onClick={handleStartExam}
                            disabled={selectedCount === 0 || totalSelectedQuestionsCount === 0}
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
                                <div key={r.id} className="flex items-center justify-between p-4 bg-white dark:bg-zinc-900 rounded-2xl shadow-sm border border-zinc-100 dark:border-zinc-800">
                                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                                        <span className={`w-8 h-8 rounded-full flex items-center justify-center font-bold shrink-0 ${i === 0 ? 'bg-yellow-100 text-yellow-700' : 'bg-zinc-100 text-zinc-600'}`}>{i + 1}</span>
                                        <span className="font-bold truncate text-sm sm:text-base">{r.userName}</span>
                                    </div>
                                    <div className="flex items-center gap-4 sm:gap-6 shrink-0">
                                        <span className="text-indigo-600 font-black text-sm sm:text-base">{r.score}/{r.totalQuestions}</span>
                                        <span className="text-[10px] sm:text-xs text-zinc-400 font-mono">{formatCountdown(Math.floor(r.timeTakenMs / 1000))}</span>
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

            <main className="pt-24 md:pt-32 px-4 md:px-6 max-w-4xl mx-auto pb-20">
                <div className="flex flex-col sm:flex-row justify-between items-center bg-indigo-50 dark:bg-indigo-900/20 p-3 md:p-4 rounded-xl sticky top-20 z-10 backdrop-blur-md shadow-sm gap-2 sm:gap-0">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 rounded-xl flex items-center justify-center">
                            <BookOpen className="h-5 w-5" />
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest leading-none mb-1">
                                {translateUI(language, 'Đang thi thử môn', 'Mock exam')}
                            </p>
                            <p className="text-sm font-black truncate max-w-[180px] text-zinc-900 dark:text-zinc-50">{subject}</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-4">
                        <span className={`flex items-center gap-2 rounded-xl px-3 py-1.5 font-mono text-lg font-bold ${timeLeft < 300 ? 'bg-red-50 text-red-600 animate-pulse' : 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400'}`}>
                            <Timer className="h-4 w-4" />
                            {formatCountdown(timeLeft)}
                        </span>
                        {!isSubmitted && (
                            <div className="flex items-center gap-3">
                                <span className="text-sm text-[rgb(var(--muted-foreground))]">
                                    {answeredCount} / {questions.length}
                                </span>
                                <Button
                                    size="sm"
                                    onClick={() => setConfirmOpen(true)}
                                    className="rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold h-8 px-3"
                                >
                                    {translateUI(language, 'Nộp bài', 'Submit')}
                                </Button>
                            </div>
                        )}
                    </div>
                </div>

                {!isSubmitted && questions.length > 0 && (
                    <div className="space-y-6 pt-6">
                        <div className="p-4 md:p-6 bg-white dark:bg-zinc-900 rounded-[2rem] border border-zinc-150 dark:border-zinc-800 shadow-sm space-y-4">
                            <div className="flex justify-between items-center text-xs font-bold text-zinc-400 uppercase tracking-widest">
                                <span>{translateUI(language, 'Bản đồ câu hỏi', 'Question Map')}</span>
                                <span className="text-indigo-600 dark:text-indigo-400">
                                    {answeredCount} / {questions.length} {translateUI(language, 'đã làm', 'answered')}
                                </span>
                            </div>
                            <div className="flex flex-wrap gap-2 md:gap-3">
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
                                            className={`w-10 h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl font-bold text-sm md:text-base transition-all flex items-center justify-center border-2 ${
                                                isActive
                                                    ? 'border-indigo-500 bg-indigo-600 text-white shadow-lg shadow-indigo-500/30 scale-110 z-10'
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
                                    if (q.type === 'multiple') return arraysEqual(answers[activeQuestionIndex], q.correctAnswer);
                                    if (q.type === 'single') return (q.correctAnswer || []).includes(answers[activeQuestionIndex]);
                                    const userAnswer = answers[activeQuestionIndex] || "";
                                    const correctAnswer = Array.isArray(q.correctAnswer) ? (q.correctAnswer[0] || "") : (q.correctAnswer || "");
                                    return gradeOpenAnswer(userAnswer, correctAnswer, openGradingCfg || undefined).isCorrect;
                                })() : undefined}
                                language={language}
                            />
                        </div>

                        <div className="flex justify-between items-center bg-white dark:bg-zinc-900 p-4 md:p-6 rounded-[2rem] border border-zinc-150 dark:border-zinc-800 shadow-md">
                            <Button
                                variant="outline"
                                disabled={activeQuestionIndex === 0}
                                onClick={() => setActiveQuestionIndex(index => Math.max(0, index - 1))}
                                className="rounded-2xl px-4 md:px-6 font-bold h-12"
                            >
                                <ArrowLeft className="h-5 w-5 mr-1 hidden sm:block" />
                                {translateUI(language, 'Quay lại', 'Previous')}
                            </Button>

                            <span className="font-extrabold text-sm md:text-base text-zinc-500 dark:text-zinc-400 text-center">
                                <span className="text-zinc-900 dark:text-zinc-100">{activeQuestionIndex + 1}</span> / {questions.length}
                                <span className="block text-[10px] font-medium text-zinc-400">
                                    {translateUI(language, "← → · 1–4: đáp án A–D", "← → · 1–4: answers A–D")}
                                </span>
                            </span>

                            {activeQuestionIndex < questions.length - 1 ? (
                                <Button
                                    onClick={() => setActiveQuestionIndex(index => Math.min(questions.length - 1, index + 1))}
                                    className="rounded-2xl px-4 md:px-6 font-bold h-12 bg-indigo-600 text-white hover:bg-indigo-700 shadow-lg shadow-indigo-500/20"
                                >
                                    {translateUI(language, 'Tiếp theo', 'Next')}
                                    <ArrowRight className="h-5 w-5 ml-1 hidden sm:block" />
                                </Button>
                            ) : (
                                <Button
                                    onClick={() => setConfirmOpen(true)}
                                    className="rounded-2xl px-4 md:px-6 font-bold h-12 bg-green-600 text-white hover:bg-green-700 shadow-lg shadow-green-500/25"
                                >
                                    {translateUI(language, 'Nộp bài', 'Submit')}
                                </Button>
                            )}
                        </div>
                    </div>
                )}

                {isSubmitted && (
                    <>
                        <div className="mt-6 p-8 md:p-10 bg-indigo-900/10 border border-indigo-500/20 rounded-[2rem] text-center space-y-6">
                            <div className="mx-auto w-16 h-16 bg-yellow-100 text-yellow-600 rounded-2xl flex items-center justify-center">
                                <Trophy className="h-8 w-8" />
                            </div>
                            <h2 className="text-2xl font-black">{translateUI(language, 'Kết quả thi thử', 'Mock Exam Result')}</h2>
                            <p className="text-5xl font-black text-indigo-600">
                                {score} <span className="text-2xl text-zinc-400">/ {questions.length}</span>
                            </p>
                            <div className="flex justify-center gap-4">
                                <Button variant="outline" onClick={() => window.location.reload()} className="h-12 rounded-2xl px-8 font-bold">
                                    {translateUI(language, 'Thử lại bài mới', 'Try another exam')}
                                </Button>
                                <Button onClick={() => router.push('/courses')} className="h-12 rounded-2xl px-8 font-bold bg-indigo-600">
                                    {translateUI(language, 'Về trang chủ', 'Go to courses')}
                                </Button>
                            </div>
                        </div>
                        <div className="space-y-6 pt-6">
                            {questions.map((question, index) => {
                                const isCorrect = (() => {
                                    if (question.type === 'multiple') return arraysEqual(answers[index], question.correctAnswer);
                                    if (question.type === 'single') return (question.correctAnswer || []).includes(answers[index]);
                                    const userAnswer = answers[index] || "";
                                    const correctAnswer = Array.isArray(question.correctAnswer)
                                        ? (question.correctAnswer[0] || "")
                                        : (question.correctAnswer || "");
                                    return gradeOpenAnswer(userAnswer, correctAnswer, openGradingCfg || undefined).isCorrect;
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
            </main>
        </div>
    );
}
