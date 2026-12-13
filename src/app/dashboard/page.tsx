"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { useEffect, useState } from "react";
import { getUserQuizResults, QuizResult, getQuizById, QuizData } from "@/services/quizService";
import { useAuth } from "@/contexts/AuthContext";
import { Navbar } from "@/components/layout/Navbar";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Trophy, Clock, ChevronRight, BookOpen, BarChart3, Target, CheckCircle2, XCircle, Flame, Heart, Star } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LustioMascot } from "@/components/character/LustioMascot";
import {
    AppRatingStatus,
    AppRatingSummary,
    AppReviewType,
    getAppRating,
    getAppRatingSummary,
    saveAppRating,
} from "@/services/appRatingService";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/Textarea";

export default function DashboardPage() {
    const { user, loading: authLoading } = useAuth();
    const { t, language } = useLanguage();
    const [results, setResults] = useState<(QuizResult & { quiz?: QuizData })[]>([]);
    const [loading, setLoading] = useState(true);
    const [appRating, setAppRating] = useState(0);
    const [appComment, setAppComment] = useState("");
    const [appReviewType, setAppReviewType] = useState<AppReviewType>("learner");
    const [appReviewStatus, setAppReviewStatus] = useState<AppRatingStatus | null>(null);
    const [appSummary, setAppSummary] = useState<AppRatingSummary>({ average: 0, count: 0, comments: [] });
    const [subjectChartMode, setSubjectChartMode] = useState<'bar' | 'detail'>('bar');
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

    useEffect(() => {
        if (!user) return;
        void Promise.all([getAppRating(user.uid), getAppRatingSummary()])
            .then(([ownRating, summary]) => {
                if (ownRating) {
                    setAppRating(ownRating.rating);
                    setAppComment(ownRating.comment);
                    setAppReviewType(ownRating.reviewType);
                    setAppReviewStatus(ownRating.status);
                }
                setAppSummary(summary);
            })
            .catch(error => console.error("Could not load app ratings:", error));
    }, [user]);

    const saveAppReview = async () => {
        if (!user) return;
        if (appRating < 1) {
            toast.error(translateUI(language, "Hãy chọn từ 1 đến 5 trái tim.", "Please choose from 1 to 5 hearts."));
            return;
        }
        try {
            const wasApproved = appReviewStatus === "approved";
            await saveAppRating({
                userId: user.uid,
                userName: user.displayName || "Anonymous",
                rating: appRating,
                comment: appComment,
                reviewType: appReviewType,
                status: "pending",
            });
            setAppReviewStatus("pending");
            if (wasApproved) {
                try {
                    setAppSummary(await getAppRatingSummary());
                } catch (error) {
                    console.error("Could not refresh approved review summary:", error);
                }
            }
            toast.success(translateUI(language, "Đã gửi đánh giá. Đánh giá sẽ hiển thị sau khi được duyệt.", "Review submitted. It will appear after approval."));
        } catch (error) {
            console.error(error);
            toast.error(translateUI(language, "Không thể gửi đánh giá.", "Could not submit your rating."));
        }
    };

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
    const correctAnswers = totalCorrect;
    const incorrectAnswers = Math.max(0, totalQuestions - totalCorrect);
    const accuracyCorrectPercent = totalQuestions ? Math.round((correctAnswers / totalQuestions) * 100) : 0;
    const bestResult = results.reduce<(QuizResult & { quiz?: QuizData }) | null>((best, result) => {
        if (!result.totalQuestions) return best;
        if (!best) return result;
        return result.score / result.totalQuestions > best.score / best.totalQuestions ? result : best;
    }, null);
    const subjectStats = Object.entries(subjectTotals)
        .filter(([, value]) => value.total > 0)
        .sort((a, b) => b[1].correct / b[1].total - a[1].correct / a[1].total)
        .slice(0, 6);
    const chapterTotals = results.reduce<Record<string, { correct: number; total: number }>>((totals, result) => {
        const title = result.quiz?.title || result.quizTitle;
        const chapter = result.quiz?.chapter;
        const name = chapter !== undefined && chapter !== null && String(chapter) !== ""
            ? `${translateUI(language, "Chương", "Chapter")} ${chapter} · ${title || translateUI(language, "Bài học", "Quiz")}`
            : title;
        if (name && result.totalQuestions > 0) {
            const current = totals[name] || { correct: 0, total: 0 };
            current.correct += result.score;
            current.total += result.totalQuestions;
            totals[name] = current;
        }
        return totals;
    }, {});
    const chapterStats = Object.entries(chapterTotals)
        .sort((a, b) => b[1].correct / b[1].total - a[1].correct / a[1].total)
        .slice(0, 6);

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

                <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card className="retro-panel pixel-corners border-[rgb(var(--border))]">
                        <CardContent className="p-5">
                            <div className="flex items-center justify-between">
                                <p className="text-sm font-bold text-[rgb(var(--muted-foreground))]">{translateUI(language, 'Lượt luyện tập', 'Practice attempts')}</p>
                                <Flame className="h-5 w-5 text-orange-500" />
                            </div>
                            <p className="mt-3 text-4xl font-black text-sky-600 dark:text-sky-300">{results.length}</p>
                        </CardContent>
                    </Card>
                    <Card className="retro-panel pixel-corners border-[rgb(var(--border))]">
                        <CardContent className="p-5">
                            <div className="flex items-center justify-between">
                                <p className="text-sm font-bold text-[rgb(var(--muted-foreground))]">{translateUI(language, 'Độ chính xác', 'Accuracy')}</p>
                                <Target className="h-5 w-5 text-violet-500" />
                            </div>
                            <p className="mt-3 text-4xl font-black text-violet-600 dark:text-violet-300">{averageScore}%</p>
                        </CardContent>
                    </Card>
                    <Card className="retro-panel pixel-corners border-[rgb(var(--border))]">
                        <CardContent className="p-5">
                            <div className="flex items-center justify-between">
                                <p className="text-sm font-bold text-[rgb(var(--muted-foreground))]">{translateUI(language, 'Câu trả lời đúng', 'Correct answers')}</p>
                                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                            </div>
                            <p className="mt-3 text-4xl font-black text-emerald-600 dark:text-emerald-300">{correctAnswers}</p>
                        </CardContent>
                    </Card>
                    <Card className="retro-panel pixel-corners border-[rgb(var(--border))]">
                        <CardContent className="p-5">
                            <div className="flex items-center justify-between">
                                <p className="text-sm font-bold text-[rgb(var(--muted-foreground))]">{translateUI(language, 'Cần ôn tiếp', 'Suggested focus')}</p>
                                <XCircle className="h-5 w-5 text-red-500" />
                            </div>
                            <p className="mt-3 truncate text-xl font-black">{weakestSubject || (translateUI(language, 'Chưa đủ dữ liệu', 'Not enough data'))}</p>
                        </CardContent>
                    </Card>
                </section>

                <section className="mb-10 grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
                    <Card className="retro-panel">
                        <CardContent className="p-5 sm:p-7">
                            <div className="mb-5 flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-black uppercase tracking-[0.16em] text-amber-600">CHAPTER SUMMARY</p>
                                    <h2 className="mt-1 text-xl font-black">{translateUI(language, "Điểm trung bình theo chương", "Average score by chapter")}</h2>
                                </div>
                                <BarChart3 className="h-7 w-7 text-amber-500" />
                            </div>
                            {chapterStats.length ? (
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {chapterStats.map(([name, value]) => {
                                        const percent = Math.round((value.correct / value.total) * 100);
                                        return (
                                            <div key={name} className="rounded-2xl border-2 border-[rgb(var(--border))]/50 p-4">
                                                <p className="mb-3 line-clamp-2 min-h-10 text-sm font-black">{name}</p>
                                                <div className="mb-2 flex justify-between text-xs font-black">
                                                    <span>{value.correct}/{value.total}</span>
                                                    <span className="text-amber-600">{percent}%</span>
                                                </div>
                                                <div className="h-4 border-2 border-[rgb(var(--border))]/40 bg-[rgb(var(--muted))]/40">
                                                    <div className="h-full bg-gradient-to-r from-amber-500 to-yellow-300" style={{ width: `${percent}%` }} />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <p className="py-8 text-center text-sm text-[rgb(var(--muted-foreground))]">
                                    {translateUI(language, "Chưa có dữ liệu theo chương.", "No chapter data yet.")}
                                </p>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="retro-panel">
                        <CardContent className="p-5 sm:p-7">
                            <div className="mb-4 flex items-center gap-3">
                                <LustioMascot className="h-16 w-16" mood="happy" />
                                <div>
                                    <p className="text-xs font-black uppercase tracking-[0.16em] text-red-500">APP REVIEW</p>
                                    <h2 className="text-xl font-black">{translateUI(language, "Đánh giá ứng dụng", "Rate this app")}</h2>
                                </div>
                            </div>
                            <div className="mb-4 flex items-center justify-between">
                                <div className="flex gap-1">
                                    {[1, 2, 3, 4, 5].map(value => (
                                        <button
                                            key={value}
                                            type="button"
                                            aria-label={`${value} ${translateUI(language, "trái tim", "hearts")}`}
                                            onClick={() => setAppRating(value)}
                                            className="p-1 transition-transform hover:scale-110"
                                        >
                                            <Heart className={`h-8 w-8 ${value <= appRating ? "fill-red-500 text-red-500" : "text-zinc-300 dark:text-zinc-600"}`} />
                                        </button>
                                    ))}
                                </div>
                                <span className="text-sm font-black text-amber-600">
                                    {appSummary.average ? appSummary.average.toFixed(1) : "0"} <Star className="inline h-4 w-4 fill-amber-400 text-amber-400" /> · {appSummary.count}
                                </span>
                            </div>
                            <label className="mb-2 block text-sm font-bold" htmlFor="review-type">
                                {translateUI(language, "Bạn đánh giá với vai trò", "I am reviewing as a")}
                            </label>
                            <select
                                id="review-type"
                                value={appReviewType}
                                onChange={event => setAppReviewType(event.target.value as AppReviewType)}
                                className="mb-3 w-full rounded-xl border-2 border-[rgb(var(--border))]/50 bg-[rgb(var(--background))] px-3 py-2 text-sm font-semibold"
                            >
                                <option value="learner">{translateUI(language, "Người học", "Learner")}</option>
                                <option value="quiz_creator">{translateUI(language, "Người tạo quiz", "Quiz creator")}</option>
                            </select>
                            <Textarea
                                value={appComment}
                                onChange={event => setAppComment(event.target.value)}
                                maxLength={500}
                                placeholder={translateUI(language, "Chia sẻ cảm nhận của bạn về Monkey Quizzes...", "Share your feedback about Monkey Quizzes...")}
                                className="min-h-24"
                            />
                            <Button onClick={() => void saveAppReview()} className="mt-3 w-full">
                                {translateUI(language, "Gửi đánh giá", "Submit review")}
                            </Button>
                            {appReviewStatus && (
                                <p className="mt-2 text-center text-xs font-semibold text-[rgb(var(--muted-foreground))]">
                                    {appReviewStatus === "approved"
                                        ? translateUI(language, "Đánh giá của bạn đã được duyệt và hiển thị công khai.", "Your review is approved and public.")
                                        : appReviewStatus === "rejected"
                                            ? translateUI(language, "Đánh giá chưa được duyệt. Bạn có thể sửa và gửi lại.", "Your review was not approved. Edit it and submit again.")
                                            : translateUI(language, "Đánh giá đang chờ admin duyệt.", "Your review is waiting for admin approval.")}
                                </p>
                            )}
                            {appSummary.comments.length > 0 && (
                                <div className="mt-5 space-y-2 border-t-2 border-[rgb(var(--border))]/30 pt-4">
                                    <p className="text-xs font-black uppercase text-[rgb(var(--muted-foreground))]">
                                        {translateUI(language, "Nhận xét cộng đồng", "Community reviews")}
                                    </p>
                                    {appSummary.comments.slice(0, 3).map((item, index) => (
                                        <div key={`${item.userName}-${index}`} className="rounded-xl border-2 border-[rgb(var(--border))]/40 p-3">
                                            <div className="mb-1 flex items-center justify-between gap-2">
                                                <span className="truncate text-sm font-black">{item.userName}</span>
                                                <span className="flex gap-0.5 text-red-500">
                                                    {Array.from({ length: item.rating }).map((_, heartIndex) => (
                                                        <Heart key={heartIndex} className="h-3.5 w-3.5 fill-current" />
                                                    ))}
                                                </span>
                                            </div>
                                            <p className="line-clamp-2 text-xs font-semibold text-[rgb(var(--muted-foreground))]">{item.comment}</p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </section>

                <section className="mb-10 grid gap-5 lg:grid-cols-[1.45fr_0.75fr]">
                    <Card className="retro-panel pixel-corners border-[rgb(var(--border))]">
                        <CardContent className="p-5 sm:p-7">
                            <div className="mb-6 flex items-center justify-between">
                                <div>
                                    <p className="text-xs font-black uppercase tracking-[0.18em] text-sky-600 dark:text-sky-300">LEVEL PROGRESS</p>
                                    <h2 className="mt-1 text-xl font-black">{translateUI(language, 'Kết quả theo môn học', 'Results by subject')}</h2>
                                </div>
                                <div className="flex gap-2">
                                    <Button size="sm" variant={subjectChartMode === 'bar' ? 'primary' : 'outline'} onClick={() => setSubjectChartMode('bar')}>
                                        <BarChart3 className="mr-1 h-4 w-4" /> {translateUI(language, 'Cột', 'Bars')}
                                    </Button>
                                    <Button size="sm" variant={subjectChartMode === 'detail' ? 'primary' : 'outline'} onClick={() => setSubjectChartMode('detail')}>
                                        {translateUI(language, 'Chi tiết', 'Details')}
                                    </Button>
                                </div>
                            </div>
                            {subjectStats.length ? (
                                <div className={subjectChartMode === 'bar' ? "space-y-5" : "grid gap-3 sm:grid-cols-2"}>
                                    {subjectStats.map(([subjectName, value]) => {
                                        const percent = Math.round((value.correct / value.total) * 100);
                                        return (
                                            <div key={subjectName} className={subjectChartMode === 'detail' ? "rounded-2xl border-2 border-[rgb(var(--border))]/50 p-4" : ""}>
                                                <div className="mb-2 flex items-center justify-between gap-4 text-sm">
                                                    <span className="max-w-[70%] truncate font-bold">{subjectName}</span>
                                                    <span className="font-black text-sky-600 dark:text-sky-300">{percent}%</span>
                                                </div>
                                                <div className="h-5 overflow-hidden rounded-md border-2 border-sky-900/10 bg-sky-100 dark:bg-sky-950/50">
                                                    <div
                                                        className="h-full border-r-2 border-sky-900/20 bg-gradient-to-r from-sky-500 to-cyan-400 shadow-[inset_0_-4px_0_rgba(30,64,175,0.18)] transition-all duration-700"
                                                        style={{ width: `${percent}%` }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <p className="py-10 text-center text-sm text-[rgb(var(--muted-foreground))]">
                                    {translateUI(language, 'Chưa có dữ liệu theo môn.', 'No subject data yet.')}
                                </p>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="retro-panel pixel-corners border-[rgb(var(--border))]">
                        <CardContent className="flex h-full flex-col items-center justify-center p-5 sm:p-7">
                            <p className="mb-5 text-xs font-black uppercase tracking-[0.18em] text-violet-600 dark:text-violet-300">SCORE RING</p>
                            <div
                                className="relative flex h-44 w-44 items-center justify-center rounded-full shadow-[5px_5px_0_rgba(79,70,229,0.16)]"
                                style={{
                                    background: `conic-gradient(#22c55e 0 ${accuracyCorrectPercent}%, #ef4444 ${accuracyCorrectPercent}% 100%)`
                                }}
                            >
                                <div className="flex h-[132px] w-[132px] flex-col items-center justify-center rounded-full border-2 border-[rgb(var(--border))] bg-[rgb(var(--card))]">
                                    <span className="text-4xl font-black">{accuracyCorrectPercent}%</span>
                                    <span className="mt-1 text-xs font-bold text-[rgb(var(--muted-foreground))]">
                                        {translateUI(language, 'Độ chính xác', 'Accuracy')}
                                    </span>
                                </div>
                            </div>
                            <div className="mt-6 flex w-full justify-center gap-6 text-sm">
                                <span className="flex items-center gap-2 font-bold"><span className="h-3 w-3 rounded-sm bg-emerald-500" />{correctAnswers} đúng</span>
                                <span className="flex items-center gap-2 font-bold"><span className="h-3 w-3 rounded-sm bg-red-500" />{incorrectAnswers} sai</span>
                            </div>
                            {bestResult && (
                                <p className="mt-5 text-center text-xs text-[rgb(var(--muted-foreground))]">
                                    {translateUI(language, 'Kết quả tốt nhất:', 'Best result:')} <strong>{bestResult.score}/{bestResult.totalQuestions}</strong>
                                </p>
                            )}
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
