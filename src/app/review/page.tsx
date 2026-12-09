"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { useEffect, useState, Suspense } from "react";
import { getUserSubjectWrongQuestions, clearSubjectWrongQuestions } from "@/services/quizService";
import { Navbar } from "@/components/layout/Navbar";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { BookOpen, CheckCircle, XCircle, RotateCcw, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";

export default function ReviewPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-[rgb(var(--background))] flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-sky-600"></div>
            </div>
        }>
            <ReviewContent />
        </Suspense>
    );
}

function ReviewContent() {
    const { user, loading: authLoading } = useAuth();
    const { language, t } = useLanguage();
    const [subjectGroups, setSubjectGroups] = useState<{ subject: string; questions: any[] }[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [resetTarget, setResetTarget] = useState<{ subject: string | null; label: string } | null>(null);
    const [isResetting, setIsResetting] = useState(false);
    const [resetError, setResetError] = useState("");
    const router = useRouter();

    useEffect(() => {
        if (!authLoading && !user) {
            router.push("/");
            return;
        }

        async function fetch() {
            if (!user) return;
            try {
                setLoading(true);
                setSubjectGroups(await getUserSubjectWrongQuestions(user.uid));
            } catch (e) {
                console.error(e);
            } finally {
                setLoading(false);
            }
        }

        if (user) fetch();
    }, [user, authLoading, router]);



    const filteredGroups = subjectGroups.filter(g => 
        g.subject.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const handleResetWrongQuestions = async () => {
        if (!user || !resetTarget) return;

        const { subject } = resetTarget;
        setIsResetting(true);
        setResetError("");
        try {
            await clearSubjectWrongQuestions(user.uid, subject ?? undefined);
            setSubjectGroups(groups => subject
                ? groups.filter(group => group.subject !== subject)
                : []);
            setResetTarget(null);
        } catch (error) {
            console.error("Error resetting wrong questions:", error);
            setResetError(translateUI(language, "Không thể xóa danh sách câu sai. Vui lòng thử lại.", "Could not clear the incorrect questions. Please try again."));
        } finally {
            setIsResetting(false);
        }
    };

    return (
        <div className="min-h-screen bg-[rgb(var(--background))]">
            <Navbar />
            <main className="pt-32 px-6 max-w-7xl mx-auto pb-20">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
                    <div className="space-y-2">
                        <div className="flex items-center gap-2 text-red-500 font-bold text-sm uppercase tracking-widest">
                            <XCircle className="h-4 w-4" /> {translateUI(language, 'Ôn tập câu sai', 'Review Errors')}
                        </div>
                        <h1 className="text-4xl md:text-5xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">
                            {translateUI(language, 'Luyện tập mục tiêu', 'Targeted Practice')}
                        </h1>
                        <p className="text-zinc-500 max-w-xl">
                            {translateUI(language, 'Danh sách các câu hỏi bạn đã làm sai được phân loại theo môn học. Hãy chinh phục lại chúng!', 'List of questions you answered incorrectly, categorized by subject. Conquer them again!')}
                        </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
                        {subjectGroups.length > 0 && (
                            <Button
                                variant="outline"
                                disabled={isResetting}
                                onClick={() => setResetTarget({
                                    subject: null,
                                    label: translateUI(language, "tất cả môn học", "all subjects")
                                })}
                                className="h-12 gap-2 rounded-2xl border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/30"
                            >
                                <Trash2 className="h-4 w-4" />
                                {translateUI(language, "Xóa tất cả câu sai", "Clear all mistakes")}
                            </Button>
                        )}
                        <div className="relative group w-full md:w-80">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-zinc-400 group-focus-within:text-sky-500 transition-colors" />
                            <input
                                placeholder={translateUI(language, "Tìm môn học...", "Search subjects...")}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full h-12 pl-12 pr-4 bg-white dark:bg-zinc-900 border-2 border-zinc-100 dark:border-zinc-800 focus:border-sky-500 rounded-2xl text-sm outline-none transition-all shadow-sm"
                            />
                        </div>
                    </div>
                </div>

                {resetError && (
                    <p role="alert" className="mb-6 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-950/30 dark:text-red-300">
                        {resetError}
                    </p>
                )}

                {loading ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {[1, 2, 3].map(i => (
                            <div key={i} className="h-64 rounded-[2.5rem] bg-zinc-100 dark:bg-zinc-800 animate-pulse" />
                        ))}
                    </div>
                ) : subjectGroups.length === 0 ? (
                    <motion.div 
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="text-center py-32 bg-zinc-50 dark:bg-zinc-900/50 rounded-[3rem] border-2 border-dashed border-zinc-100 dark:border-zinc-800"
                    >
                        <div className="mx-auto w-20 h-20 bg-green-50 dark:bg-green-900/20 text-green-500 rounded-3xl flex items-center justify-center mb-6">
                            <CheckCircle className="h-10 w-10" />
                        </div>
                        <h3 className="text-xl font-bold mb-2 text-zinc-900 dark:text-zinc-50">
                            {translateUI(language, 'Tuyệt vời! Bạn không có câu sai nào', 'Great! No errors found')}
                        </h3>
                        <p className="text-zinc-500 max-w-xs mx-auto">
                            {translateUI(language, 'Bạn đã hoàn thành rất tốt các bài tập. Hãy tiếp tục duy trì phong độ này nhé!', 'You have done a great job on your quizzes. Keep up the good work!')}
                        </p>
                        <Link href="/courses">
                            <Button className="mt-8 rounded-2xl bg-sky-600 px-8">
                                {translateUI(language, 'Khám phá thêm', 'Explore More')}
                            </Button>
                        </Link>
                    </motion.div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                        {filteredGroups.map((group, idx) => (
                            <motion.div
                                key={group.subject}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.1 }}
                            >
                                <Card className="h-full border-none shadow-xl shadow-zinc-200/50 dark:shadow-none bg-white dark:bg-zinc-900 rounded-[2.5rem] overflow-hidden group hover:ring-2 ring-red-500 transition-all duration-300 flex flex-col">
                                    <CardHeader className="p-8 pb-4">
                                        <div className="flex justify-between items-start mb-6">
                                            <div className="w-14 h-14 bg-red-50 dark:bg-red-900/30 text-red-600 rounded-2xl flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform">
                                                <BookOpen className="h-7 w-7 text-red-500" />
                                            </div>
                                            <div className="px-3 py-1 bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400 rounded-full text-xs font-black uppercase tracking-wider">
                                                {group.questions.length} {translateUI(language, 'CÂU HỎI SAI', 'WRONG QUESTIONS')}
                                            </div>
                                        </div>
                                        <CardTitle className="text-2xl font-black truncate text-zinc-900 dark:text-zinc-50 leading-tight">
                                            {group.subject}
                                        </CardTitle>
                                    </CardHeader>
                                    
                                    <CardContent className="px-8 pt-2 flex-1 flex flex-col justify-between gap-6">
                                        <div className="space-y-3">
                                            <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                                                {translateUI(language, 'Xem trước câu hỏi', 'Question Preview')}
                                            </p>
                                            <div className="space-y-2">
                                                {group.questions.slice(0, 3).map((q, qidx) => (
                                                    <div key={qidx} className="flex gap-2 text-sm text-zinc-600 dark:text-zinc-400 items-start">
                                                        <span className="text-red-500 font-bold shrink-0">•</span>
                                                        <span className="truncate">{q.text}</span>
                                                    </div>
                                                ))}
                                                {group.questions.length > 3 && (
                                                    <p className="text-xs text-zinc-400 italic pl-3">
                                                        {translateUI(language, "và {__AI_UI_0__} câu hỏi khác...", "and {__AI_UI_0__} more questions...", [(group.questions.length - 3)], [(group.questions.length - 3)])}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </CardContent>

                                    <CardFooter className="flex-col gap-3 p-8 pt-4">
                                        <Link href={`/practice/${encodeURIComponent(group.subject)}?mode=wrong`} className="w-full">
                                            <Button className="w-full h-14 gap-2 rounded-2xl bg-red-600 hover:bg-red-700 font-bold shadow-lg shadow-red-500/20 text-base">
                                                <RotateCcw className="h-5 w-5" />
                                                {translateUI(language, 'Luyện tập câu sai', 'Practice Wrong Questions')}
                                            </Button>
                                        </Link>
                                        <Button
                                            variant="outline"
                                            disabled={isResetting}
                                            onClick={() => setResetTarget({ subject: group.subject, label: group.subject })}
                                            className="w-full gap-2 rounded-xl border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/30"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                            {translateUI(language, "Xóa câu sai môn này", "Clear this subject")}
                                        </Button>
                                    </CardFooter>
                                </Card>
                            </motion.div>
                        ))}
                    </div>
                )}
            </main>
            <ConfirmDialog
                isOpen={resetTarget !== null}
                title={translateUI(language, "Xóa câu sai?", "Clear incorrect questions?")}
                description={translateUI(language, "Bạn có chắc muốn xóa danh sách câu sai của {__AI_UI_0__}? Thao tác này không thể hoàn tác.", "Are you sure you want to clear the incorrect-question list for {__AI_UI_0__}? This cannot be undone.", [(resetTarget?.label ?? "")], [(resetTarget?.label ?? "")])}
                confirmText={translateUI(language, "Xóa danh sách", "Clear list")}
                cancelText={translateUI(language, "Hủy", "Cancel")}
                variant="danger"
                onConfirm={() => void handleResetWrongQuestions()}
                onCancel={() => setResetTarget(null)}
            />
        </div>
    );
}
