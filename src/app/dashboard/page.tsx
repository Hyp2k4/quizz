"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { useEffect, useState } from "react";
import { getUserQuizResults, QuizResult, getQuizById, QuizData } from "@/services/quizService";
import { useAuth } from "@/contexts/AuthContext";
import { Navbar } from "@/components/layout/Navbar";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Trophy, Clock, ChevronRight, BookOpen, BarChart3 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function DashboardPage() {
    const { user, loading: authLoading } = useAuth();
    const { t, language } = useLanguage();
    const [results, setResults] = useState<(QuizResult & { quiz?: QuizData })[]>([]);
    const [loading, setLoading] = useState(true);
    const router = useRouter();

    useEffect(() => {
        if (!authLoading && !user) {
            router.push("/");
            return;
        }

        async function fetchResults() {
            if (!user) return;
            try {
                const data = await getUserQuizResults(user.uid);
                
                // Fetch quiz details for each result to get titles
                const quizIds = Array.from(new Set(data.map(result => result.quizId)));
                const quizzes = await Promise.all(quizIds.map(async quizId => ({
                    id: quizId,
                    quiz: await getQuizById(quizId)
                })));
                const quizzesById = new Map(quizzes.map(item => [item.id, item.quiz]));
                const resultsWithQuizzes = data.map(result => ({
                    ...result,
                    quiz: quizzesById.get(result.quizId) || undefined
                }));
                
                setResults(resultsWithQuizzes);
            } catch (error) {
                console.error("Error fetching user results:", error);
            } finally {
                setLoading(false);
            }
        }

        if (user) fetchResults();
    }, [user, authLoading, router]);

    const formatDate = (date: unknown) => {
        if (!date) return "";
        const d = typeof date === "object" && date !== null && "toDate" in date && typeof date.toDate === "function"
            ? date.toDate()
            : new Date(String(date));
        return d.toLocaleDateString(language === "vi" ? "vi-VN" : "en-US", {
            year: 'numeric', 
            month: 'short', 
            day: 'numeric',
            hour: '2-digit', 
            minute: '2-digit' 
        });
    };

    const totalCorrect = results.reduce((sum, result) => sum + result.score, 0);
    const totalQuestions = results.reduce((sum, result) => sum + result.totalQuestions, 0);
    const averageScore = totalQuestions ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
    const uniqueQuizCount = new Set(results.map(result => result.quizId)).size;
    const subjectTotals = results.reduce<Record<string, { correct: number; total: number }>>((totals, result) => {
        if (result.subject && result.totalQuestions > 0) {
            const current = totals[result.subject] || { correct: 0, total: 0 };
            current.correct += result.score;
            current.total += result.totalQuestions;
            totals[result.subject] = current;
        }
        return totals;
    }, {});
    const weakestSubject = Object.entries(subjectTotals)
        .filter(([, value]) => value.total > 0)
        .sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total)[0]?.[0];

    if (authLoading) return <div className="min-h-screen pt-32 text-center">{t.common.loading}</div>;

    return (
        <div className="min-h-screen bg-[rgb(var(--background))]">
            <Navbar />
            <main className="pt-32 px-6 max-w-5xl mx-auto pb-20 animate-blur-reveal">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-4">
                    <div>
                        <h1 className="text-4xl font-black tracking-tight">{translateUI(language, 'Bảng điều khiển học tập', 'Learning Dashboard')}</h1>
                        <p className="text-[rgb(var(--muted-foreground))] mt-2">
                            {translateUI(language, 'Xem lại kết quả và tiến độ học tập của bạn', 'Review your quiz results and learning progress')}
                        </p>
                    </div>
                    <div className="bg-sky-50 dark:bg-sky-950/30 px-6 py-4 rounded-3xl border border-sky-100 dark:border-sky-900/30 flex items-center gap-4">
                        <div className="h-12 w-12 bg-sky-500 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-sky-500/20">
                            <Trophy className="h-6 w-6" />
                        </div>
                        <div>
                            <div className="text-xs font-bold uppercase text-sky-600 dark:text-sky-400">{translateUI(language, 'Bài đã luyện', 'Quizzes practiced')}</div>
                            <div className="text-2xl font-black">{uniqueQuizCount}</div>
                        </div>
                    </div>
                </div>

                <section className="mb-10 grid gap-4 md:grid-cols-3">
                    <Card className="border-[rgb(var(--border))]">
                        <CardContent className="p-5">
                            <p className="text-sm text-[rgb(var(--muted-foreground))]">{translateUI(language, 'Lượt luyện tập', 'Practice attempts')}</p>
                            <p className="mt-1 text-3xl font-black">{results.length}</p>
                        </CardContent>
                    </Card>
                    <Card className="border-[rgb(var(--border))]">
                        <CardContent className="p-5">
                            <p className="text-sm text-[rgb(var(--muted-foreground))]">{translateUI(language, 'Điểm trung bình', 'Average score')}</p>
                            <p className="mt-1 text-3xl font-black">{averageScore}%</p>
                        </CardContent>
                    </Card>
                    <Card className="border-[rgb(var(--border))]">
                        <CardContent className="p-5">
                            <p className="text-sm text-[rgb(var(--muted-foreground))]">{translateUI(language, 'Nên ôn tiếp', 'Suggested focus')}</p>
                            <p className="mt-1 truncate text-xl font-bold">{weakestSubject || (translateUI(language, 'Chưa đủ dữ liệu', 'Not enough data'))}</p>
                        </CardContent>
                    </Card>
                </section>

                <section className="mb-10 flex flex-col gap-4 rounded-3xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] p-5 md:flex-row md:items-center md:justify-between md:p-7">
                    <div>
                        <h2 className="text-xl font-bold">{translateUI(language, 'Bước học tiếp theo', 'Your next step')}</h2>
                        <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">
                            {weakestSubject
                                ? (translateUI(language, "Luyện thêm môn {__AI_UI_0__} để củng cố phần còn yếu.", "Practice {__AI_UI_0__} to strengthen your weak areas.", [(weakestSubject)], [(weakestSubject)]))
                                : (translateUI(language, 'Khám phá bài học hoặc xem lại câu trả lời chưa đúng.', 'Discover a quiz or review your incorrect answers.'))}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        {weakestSubject && (
                            <Link href={`/courses?subject=${encodeURIComponent(weakestSubject)}`}>
                                <Button>{translateUI(language, 'Luyện môn cần cải thiện', 'Practice this subject')}</Button>
                            </Link>
                        )}
                        <Link href="/review">
                            <Button variant="outline">{translateUI(language, 'Ôn câu sai', 'Review mistakes')}</Button>
                        </Link>
                        <Link href="/classroom">
                            <Button variant="outline">{translateUI(language, 'Lớp học', 'Classroom')}</Button>
                        </Link>
                    </div>
                </section>

                {loading ? (
                    <div className="space-y-4">
                        {[1, 2, 3].map(i => (
                            <div key={i} className="h-24 w-full bg-[rgb(var(--secondary))/10] rounded-3xl animate-pulse" />
                        ))}
                    </div>
                ) : results.length === 0 ? (
                    <div className="text-center py-20 bg-[rgb(var(--card))] rounded-[40px] border-2 border-dashed border-[rgb(var(--border))]">
                        <div className="h-20 w-20 bg-zinc-100 dark:bg-zinc-800 rounded-3xl flex items-center justify-center mx-auto mb-6 text-zinc-400">
                            <BookOpen className="h-10 w-10" />
                        </div>
                        <h2 className="text-2xl font-bold mb-2">{translateUI(language, 'Chưa có kết quả nào', 'No results yet')}</h2>
                        <p className="text-[rgb(var(--muted-foreground))] mb-8 max-w-md mx-auto">
                            {translateUI(language, 'Hãy bắt đầu làm bài trắc nghiệm để theo dõi tiến độ của bạn tại đây.', 'Start taking quizzes to track your progress here.')}
                        </p>
                        <Link href="/">
                            <Button className="rounded-full px-8 h-12 font-bold">
                                {translateUI(language, 'Khám phá ngay', 'Explore Now')}
                            </Button>
                        </Link>
                    </div>
                ) : (
                    <div className="grid gap-6">
                        {results.map((result) => (
                            <Card key={result.id} className="overflow-hidden hover:shadow-xl transition-all border-none bg-[rgb(var(--card))] group">
                                <CardContent className="p-0">
                                    <div className="flex flex-col md:flex-row items-stretch md:items-center">
                                        <div className={`w-2 self-stretch ${
                                            (result.score / result.totalQuestions) >= 0.8 ? 'bg-emerald-500' :
                                            (result.score / result.totalQuestions) >= 0.5 ? 'bg-amber-500' :
                                            'bg-red-500'
                                        }`} />
                                        
                                        <div className="flex-1 p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
                                            <div className="space-y-1">
                                                <h3 className="text-xl font-bold group-hover:text-sky-600 transition-colors">
                                                    {result.quiz?.title || (translateUI(language, 'Bài tập đã xóa', 'Deleted Quiz'))}
                                                </h3>
                                                <div className="flex flex-wrap items-center gap-4 text-sm text-[rgb(var(--muted-foreground))]">
                                                    <span className="flex items-center gap-1.5">
                                                        <Clock className="h-4 w-4" />
                                                        {formatDate(result.createdAt)}
                                                    </span>
                                                    <span className="flex items-center gap-1.5">
                                                        <BarChart3 className="h-4 w-4" />
                                                        {result.totalQuestions} {translateUI(language, 'câu hỏi', 'questions')}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-8">
                                                <div className="text-right">
                                                    <div className="text-xs font-bold uppercase text-[rgb(var(--muted-foreground))] mb-1">{translateUI(language, 'Kết quả', 'Result')}</div>
                                                    <div className={`text-3xl font-black ${
                                                        (result.score / result.totalQuestions) >= 0.8 ? 'text-emerald-600' :
                                                        (result.score / result.totalQuestions) >= 0.5 ? 'text-amber-600' :
                                                        'text-red-600'
                                                    }`}>
                                                        {result.score}<span className="text-lg opacity-40">/{result.totalQuestions}</span>
                                                    </div>
                                                </div>
                                                
                                                <Link href={`/courses/${result.quizId}`}>
                                                    <Button variant="outline" size="icon" className="h-12 w-12 rounded-2xl hover:bg-sky-600 hover:text-white hover:border-sky-600 transition-all">
                                                        <ChevronRight className="h-6 w-6" />
                                                    </Button>
                                                </Link>
                                            </div>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}
            </main>
        </div>
    );
}
