"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getQuizzes, getQuizResults, QuizData, QuizResult } from "@/services/quizService";
import { Navbar } from "@/components/layout/Navbar";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import Link from "next/link";
import { ArrowRight, BookOpen, Info, Search, Key, Sparkles, Filter, ChevronDown, ChevronUp, Share2, X, Trophy, Zap } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { CourseDetailsModal } from "@/components/quiz/CourseDetailsModal";
import { getQuizByAccessCode } from "@/services/quizService";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { LustioMascot } from "@/components/character/LustioMascot";

export default function CoursesPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-[rgb(var(--background))] flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-sky-600"></div>
            </div>
        }>
            <CoursesContent />
        </Suspense>
    );
}

function CoursesContent() {
    const { t, language } = useLanguage();
    const [quizzes, setQuizzes] = useState<QuizData[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedQuiz, setSelectedQuiz] = useState<QuizData | null>(null);
    const [isDetailsOpen, setIsDetailsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [joinCode, setJoinCode] = useState("");
    const [isJoining, setIsJoining] = useState(false);
    const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
    const [modalSubject, setModalSubject] = useState<{subject: string, quizzes: QuizData[]} | null>(null);
    const [quizAverages, setQuizAverages] = useState<Record<string, number>>({});
    const [subjectAverages, setSubjectAverages] = useState<Record<string, number>>({});
    const router = useRouter();
    const searchParams = useSearchParams();

    useEffect(() => {
        const subjectParam = searchParams.get("subject");
        if (subjectParam) {
            setSelectedSubject(subjectParam);
        }
    }, [searchParams]);

    const handleShareSubject = (subject: string) => {
        const url = `${window.location.origin}/courses?subject=${encodeURIComponent(subject)}`;
        navigator.clipboard.writeText(url);
        toast.success(translateUI(language, "Đã sao chép liên kết môn {__AI_UI_0__}!", "{__AI_UI_0__} subject link copied!", [(subject)], [(subject)]));
    };

    const handleShare = (quizId: string) => {
        const url = `${window.location.origin}/courses/${quizId}`;
        navigator.clipboard.writeText(url);
        toast.success(translateUI(language, "Đã sao chép liên kết khóa học!", "Course link copied!"));
    };

    useEffect(() => {
        async function fetch() {
            try {
                const data = await getQuizzes();
                setQuizzes(data);
                const resultGroups = await Promise.all(
                    data.map(async quiz => ({
                        quiz,
                        results: quiz.id ? await getQuizResults(quiz.id) : []
                    }))
                );
                const quizAverageMap: Record<string, number> = {};
                const subjectTotals: Record<string, { correct: number; total: number }> = {};
                resultGroups.forEach(({ quiz, results }) => {
                    const correct = results.reduce((sum: number, result: QuizResult) => sum + result.score, 0);
                    const total = results.reduce((sum: number, result: QuizResult) => sum + result.totalQuestions, 0);
                    if (quiz.id && total > 0) quizAverageMap[quiz.id] = Math.round((correct / total) * 100);
                    const subject = quiz.subject?.trim() || "Others";
                    const current = subjectTotals[subject] || { correct: 0, total: 0 };
                    current.correct += correct;
                    current.total += total;
                    subjectTotals[subject] = current;
                });
                setQuizAverages(quizAverageMap);
                setSubjectAverages(Object.fromEntries(
                    Object.entries(subjectTotals).map(([subject, value]) => [
                        subject,
                        value.total > 0 ? Math.round((value.correct / value.total) * 100) : 0
                    ])
                ));
            } catch (e) {
                console.error(e);
            } finally {
                setLoading(false);
            }
        }
        fetch();
    }, []);

    const filteredQuizzes = quizzes.filter(q => {
        const matchesSearch = q.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            q.description?.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesSubject = !selectedSubject || q.subject === selectedSubject;
        return matchesSearch && matchesSubject;
    });

    const handleJoinWithCode = async () => {
        if (!joinCode.trim()) return;
        setIsJoining(true);
        try {
            const quiz = await getQuizByAccessCode(joinCode.trim());
            if (quiz) {
                toast.success(`${translateUI(language, 'Tìm thấy khóa học', 'Course found')}: ${quiz.title}`);
                router.push(`/courses/${quiz.id}?code=${joinCode.trim().toUpperCase()}`);
            } else {
                toast.error(translateUI(language, "Mã truy cập không hợp lệ hoặc không tồn tại.", "Invalid or non-existent access code."));
            }
        } catch (error) {
            toast.error(translateUI(language, "Lỗi khi kiểm tra mã truy cập.", "Error verifying access code."));
        } finally {
            setIsJoining(false);
        }
    };

    return (
        <div className="min-h-screen bg-[rgb(var(--background))]">
            <Navbar />
            <main className="pt-32 px-6 max-w-7xl mx-auto pb-20">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
                    <div className="space-y-2">
                        <div className="flex items-center gap-2 text-sky-500 font-bold text-sm uppercase tracking-widest">
                            <Sparkles className="h-4 w-4" /> {translateUI(language, 'Khám phá tri thức', 'Discover Knowledge')}
                        </div>
                        <h1 className="text-4xl md:text-5xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">
                            {t.navbar.allCourses}
                        </h1>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-4 w-full md:w-auto items-center">
                        {selectedSubject && (
                            <div className="flex items-center gap-2 px-4 py-2 bg-sky-50 dark:bg-sky-900/30 text-sky-600 dark:text-sky-400 rounded-2xl border border-sky-100 dark:border-sky-800 text-sm font-bold">
                                <span>{translateUI(language, 'Môn học', 'Subject')}: {selectedSubject}</span>
                                <button onClick={() => setSelectedSubject(null)} className="hover:text-sky-800 dark:hover:text-sky-200">
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        )}
                        <div className="relative group flex-1 sm:w-80">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-zinc-400 group-focus-within:text-sky-500 transition-colors" />
                            <input
                                placeholder={translateUI(language, "Tìm kiếm khóa học...", "Search courses...")}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full h-12 pl-12 pr-4 bg-white dark:bg-zinc-900 border-2 border-zinc-100 dark:border-zinc-800 focus:border-sky-500 rounded-2xl text-sm outline-none transition-all shadow-sm"
                            />
                        </div>
                        
                        <div className="relative flex-1 sm:w-64 flex gap-2">
                            <div className="relative flex-1">
                                <Key className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-zinc-400" />
                                <input
                                    placeholder={t.visibility.accessCode + "..."}
                                    value={joinCode}
                                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                                    className="w-full h-12 pl-12 pr-4 bg-sky-50 dark:bg-sky-950/20 border-2 border-sky-100 dark:border-sky-900/30 focus:border-sky-500 rounded-2xl text-sm outline-none transition-all"
                                />
                            </div>
                            <Button 
                                disabled={isJoining || !joinCode}
                                onClick={handleJoinWithCode}
                                className="h-12 px-6 rounded-2xl bg-sky-600 hover:bg-sky-700 shadow-lg shadow-sky-500/20"
                            >
                                {isJoining ? "..." : (translateUI(language, "Vào", "Join"))}
                            </Button>
                        </div>
                    </div>
                </div>

                {loading ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {[1, 2, 3].map(i => (
                            <div key={i} className="h-64 rounded-3xl bg-zinc-100 dark:bg-zinc-800 animate-pulse" />
                        ))}
                    </div>
                ) : (
                    <>
                        {filteredQuizzes.length === 0 ? (
                            <motion.div 
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="text-center py-32 bg-zinc-50 dark:bg-zinc-900/50 rounded-[3rem] border-2 border-dashed border-zinc-100 dark:border-zinc-800"
                            >
                                <div className="mx-auto w-20 h-20 bg-zinc-100 dark:bg-zinc-800 text-zinc-400 rounded-3xl flex items-center justify-center mb-6">
                                    <Filter className="h-10 w-10" />
                                </div>
                                <h3 className="text-xl font-bold mb-2 text-zinc-900 dark:text-zinc-50">
                                    {translateUI(language, 'Không tìm thấy khóa học nào', 'No courses found')}
                                </h3>
                                <p className="text-zinc-500 max-w-xs mx-auto">
                                    {translateUI(language, 'Hãy thử thay đổi từ khóa tìm kiếm hoặc kiểm tra lại mã truy cập riêng tư của bạn.', 'Try changing your search keywords or checking your private access code.')}
                                </p>
                                <Button 
                                    variant="ghost" 
                                    className="mt-6 text-sky-600 font-bold"
                                    onClick={() => { setSearchQuery(""); setJoinCode(""); }}
                                >
                                    {translateUI(language, 'Xóa tất cả lọc', 'Clear all filters')}
                                </Button>
                            </motion.div>
                        ) : (
                            <>
                                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                    {Object.entries(
                                        filteredQuizzes.reduce((acc, quiz) => {
                                            const subject = quiz.subject?.trim() || (translateUI(language, "Khác", "Others"));
                                            if (!acc[subject]) acc[subject] = [];
                                            acc[subject].push(quiz);
                                            return acc;
                                        }, {} as Record<string, QuizData[]>)
                                    ).map(([subject, rawQuizzes]) => {
                                        const imageUrl = rawQuizzes[0]?.imageUrl;
                                        return (
                                            <div
                                                key={subject}
                                                onClick={() => setModalSubject({ subject, quizzes: rawQuizzes })}
                                                className="group relative h-[260px] w-full cursor-pointer overflow-hidden rounded-[20px] border-2 border-[rgba(var(--border),0.32)] shadow-[0_5px_0_rgba(var(--shadow-rgb),0.14),0_14px_28px_-10px_rgba(var(--shadow-rgb),0.18)] transition-all hover:-translate-y-1.5 hover:border-[rgba(var(--primary),0.6)] hover:shadow-[0_8px_0_rgba(var(--shadow-rgb),0.18),0_20px_34px_-10px_rgba(var(--shadow-rgb),0.24)] sm:h-[280px]"
                                            >
                                                <div 
                                                    className={`absolute inset-0 bg-cover bg-center transition-transform duration-500 group-hover:scale-105 ${imageUrl ? "" : "bg-gradient-to-br from-sky-800 via-blue-700 to-cyan-600"}`}
                                                    style={imageUrl ? { backgroundImage: `url('${imageUrl}')` } : undefined}
                                                />
                                                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/10 group-hover:from-black/80 transition-colors duration-300" />
                                                
                                                {/* Content */}
                                                <div className="absolute inset-0 z-10 flex flex-col items-start p-5 text-left">
                                                    <div className="flex w-full items-start justify-between">
                                                        <div className="flex h-14 w-14 items-center justify-center rounded-xl border-2 border-white/80 bg-[rgb(var(--card))]/95 shadow-[0_3px_0_rgba(var(--shadow-rgb),0.24)]">
                                                            <LustioMascot className="pixel-art h-12 w-12" mood="happy" />
                                                        </div>
                                                        <span className="rounded-xl border-2 border-white/80 bg-yellow-400 px-3 py-1 text-sm font-black text-indigo-950 shadow-[0_3px_0_rgba(var(--shadow-rgb),0.26)]">
                                                            LV.{rawQuizzes.length}
                                                        </span>
                                                    </div>
                                                    
                                                    <h3 className="mt-auto text-[26px] font-black leading-[1.08] text-white line-clamp-2 drop-shadow-[2px_3px_0_rgba(15,23,42,0.85)]">
                                                        {subject}
                                                    </h3>
                                                    <div className="mt-3 flex items-center gap-2">
                                                        <span className="rounded-lg border border-white/60 bg-sky-600/95 px-3 py-1 text-xs font-black text-white shadow-[0_2px_0_rgba(0,0,0,0.28)]">
                                                            {rawQuizzes.length} {translateUI(language, 'chương/đề', 'chapters')}
                                                        </span>
                                                        {subjectAverages[subject] !== undefined && (
                                                            <span className="rounded-lg border border-white/60 bg-amber-400 px-3 py-1 text-xs font-black text-indigo-950 shadow-[0_2px_0_rgba(0,0,0,0.28)]">
                                                                {subjectAverages[subject]}% TB
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                <AnimatePresence>
                                    {modalSubject && (
                                        <motion.div
                                            className="fixed inset-0 bg-zinc-900/40 dark:bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4"
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            exit={{ opacity: 0 }}
                                            onClick={() => setModalSubject(null)}
                                        >
                                            <motion.div
                                                className="relative flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border-2 border-[rgba(var(--border),0.34)] bg-[rgb(var(--card))] shadow-[0_8px_0_rgba(var(--shadow-rgb),0.15),0_24px_56px_rgba(var(--shadow-rgb),0.28)]"
                                                initial={{ scale: 0.95, y: 20 }}
                                                animate={{ scale: 1, y: 0 }}
                                                exit={{ scale: 0.95, y: 20 }}
                                                onClick={e => e.stopPropagation()}
                                            >
                                                {/* Header */}
                                                <div className="p-6 md:p-8 border-b dark:border-zinc-800 flex justify-between items-center bg-zinc-50/50 dark:bg-zinc-900/50 sticky top-0 z-10">
                                                    <div className="flex items-center gap-4">
                                                        <div className="h-12 w-1.5 bg-sky-600 rounded-full" />
                                                        <div>
                                                            <h2 className="mb-1 text-4xl font-black text-[rgb(var(--foreground))]">{modalSubject.subject}</h2>
                                                            <p className="text-base font-bold text-[rgb(var(--muted-foreground))]">
                                                                {modalSubject.quizzes.length} {translateUI(language, 'chương/đề được tìm thấy', 'chapters found')}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="rounded-full bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 h-10 w-10 shrink-0"
                                                            onClick={() => setModalSubject(null)}
                                                        >
                                                            <X className="h-5 w-5" />
                                                        </Button>
                                                    </div>
                                                </div>

                                                {/* Actions */}
                                                <div className="px-6 md:px-8 py-4 border-b dark:border-zinc-800 flex flex-wrap gap-3 bg-white dark:bg-zinc-900 z-10">
                                                    <Button
                                                        onClick={() => router.push(`/practice/${encodeURIComponent(modalSubject.subject)}`)}
                                                        className="bg-sky-600 hover:bg-sky-700 text-white rounded-xl shadow-sm gap-2 h-11 px-6"
                                                    >
                                                        <Zap className="h-5 w-5 text-yellow-300" />
                                                        <span className="font-bold">{translateUI(language, 'Luyện tập tất cả', 'Practice all questions')}</span>
                                                    </Button>
                                                    <Button
                                                        variant="outline"
                                                        onClick={() => router.push(`/mock-exam/${encodeURIComponent(modalSubject.subject)}`)}
                                                        className="rounded-xl gap-2 border-sky-200 text-sky-600 hover:bg-sky-50 h-11 px-6"
                                                    >
                                                        <Trophy className="h-5 w-5" />
                                                        <span className="font-bold">{translateUI(language, 'Thi thử toàn môn', 'Full Mock Exam')}</span>
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        onClick={() => handleShareSubject(modalSubject.subject)}
                                                        className="rounded-xl gap-2 text-zinc-500 hover:text-sky-600 hover:bg-sky-50 h-11"
                                                    >
                                                        <Share2 className="h-5 w-5" />
                                                        <span className="hidden sm:inline font-bold">{translateUI(language, 'Chia sẻ', 'Share')}</span>
                                                    </Button>
                                                </div>

                                                {/* Body */}
                                                <div className="flex-1 overflow-y-auto bg-[rgb(var(--background))]/55 p-6 md:p-8">
                                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                                        {[...modalSubject.quizzes].sort((a, b) => {
                                                            const aVal = a.chapter !== undefined && a.chapter !== null && (a.chapter as any) !== "" ? Number(a.chapter) : Infinity;
                                                            const bVal = b.chapter !== undefined && b.chapter !== null && (b.chapter as any) !== "" ? Number(b.chapter) : Infinity;
                                                            if (aVal === bVal) return (a.title || "").localeCompare(b.title || "");
                                                            return aVal - bVal;
                                                        }).map(quiz => (
                                                            <Card key={quiz.id} className="relative flex flex-col overflow-hidden border-2 border-[rgba(var(--border),0.26)] bg-[rgb(var(--card))] shadow-[0_4px_0_rgba(var(--shadow-rgb),0.1),0_12px_26px_-10px_rgba(var(--shadow-rgb),0.14)] transition-all duration-300 group hover:-translate-y-1 hover:border-[rgba(var(--primary),0.55)] hover:shadow-[0_7px_0_rgba(var(--shadow-rgb),0.14),0_18px_32px_-12px_rgba(var(--shadow-rgb),0.2)]">
                                                                {/* Course Thumbnail */}
                                                                <div 
                                                                    className={`relative h-40 w-full border-b-2 border-[rgba(var(--border),0.2)] bg-cover bg-center ${quiz.imageUrl ? "" : "bg-gradient-to-br from-sky-700 via-blue-600 to-cyan-500"}`}
                                                                    style={quiz.imageUrl ? { backgroundImage: `url('${quiz.imageUrl}')` } : undefined}
                                                                >
                                                                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
                                                                    <div className="absolute bottom-3 left-4 right-4 flex justify-between items-end">
                                                                        {quiz.chapter !== undefined && quiz.chapter !== null && (quiz.chapter as any) !== "" && (
                                                                            <span className="rounded-lg border border-white/70 bg-sky-600 px-3 py-1 text-xs font-black text-white shadow-[0_2px_0_rgba(0,0,0,0.3)]">
                                                                                {translateUI(language, 'CHƯƠNG', 'CH')} {quiz.chapter}
                                                                            </span>
                                                                        )}
                                                                        <span className="ml-auto rounded-lg border border-white/70 bg-indigo-950 px-3 py-1 text-xs font-black text-yellow-300 shadow-[0_2px_0_rgba(0,0,0,0.3)]">
                                                                            {quiz.questions?.length || 0} {translateUI(language, 'CÂU', 'QS')}
                                                                        </span>
                                                                    </div>
                                                                </div>

                                                                <div className="flex flex-1 flex-col p-6">
                                                                    <div className="flex justify-between items-start mb-2">
                                                                        <h3 className="line-clamp-2 text-xl font-black leading-tight text-[rgb(var(--foreground))] group-hover:text-sky-700 dark:group-hover:text-sky-300">
                                                                            {quiz.title}
                                                                        </h3>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            className="h-8 w-8 text-zinc-400 hover:text-sky-600 hover:bg-sky-50 rounded-full shrink-0 -mt-1 -mr-1"
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                quiz.id && handleShare(quiz.id);
                                                                            }}
                                                                        >
                                                                            <Share2 className="h-4 w-4" />
                                                                        </Button>
                                                                    </div>
                                                                    <p className="mb-5 flex-1 line-clamp-2 text-[15px] font-semibold leading-6 text-[rgb(var(--muted-foreground))]">
                                                                        {quiz.description || (translateUI(language, "Không có mô tả", "No description"))}
                                                                    </p>
                                                                    {quiz.id && quizAverages[quiz.id] !== undefined && (
                                                                        <div className="mb-3 flex items-center justify-between border-2 border-amber-300/60 bg-amber-50 px-3 py-2 dark:bg-amber-950/20">
                                                                            <span className="text-xs font-black uppercase text-amber-700 dark:text-amber-300">
                                                                                {translateUI(language, "Điểm trung bình", "Average score")}
                                                                            </span>
                                                                            <span className="text-lg font-black text-amber-600">{quizAverages[quiz.id]}%</span>
                                                                        </div>
                                                                    )}
                                                                    <div className="flex gap-2 mt-auto pt-4 border-t border-zinc-100 dark:border-zinc-800/50">
                                                                        <Button 
                                                                            variant="secondary" 
                                                                            className="h-12 flex-1 text-sm font-black"
                                                                            onClick={() => {
                                                                                setSelectedQuiz(quiz);
                                                                                setIsDetailsOpen(true);
                                                                            }}
                                                                        >
                                                                            {t.common.details}
                                                                        </Button>
                                                                        <Link href={`/courses/${quiz.id}`} className="flex-[1.5]">
                                                                            <Button className="h-12 w-full text-sm font-black bg-sky-600 text-white">
                                                                                {translateUI(language, 'Làm bài', 'Start')}
                                                                            </Button>
                                                                        </Link>
                                                                    </div>
                                                                </div>
                                                            </Card>
                                                        ))}
                                                    </div>
                                                </div>
                                            </motion.div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </>
                        )}
                    </>
                )}

                <CourseDetailsModal
                    isOpen={isDetailsOpen}
                    onClose={() => {
                        setIsDetailsOpen(false);
                        setSelectedQuiz(null);
                    }}
                    quiz={selectedQuiz}
                />
            </main>
        </div>
    );
}
