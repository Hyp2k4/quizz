"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { useEffect, useMemo, useState } from "react";
import { getUserQuizResults, QuizResult, getQuizById, QuizData } from "@/services/quizService";
import { useAuth } from "@/contexts/AuthContext";
import { Navbar } from "@/components/layout/Navbar";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ArcadePageHeader } from "@/components/ui/ArcadePageHeader";
import {
    BarChart3,
    CheckCircle2,
    XCircle,
    Flame,
    Heart,
    Star,
    Activity,
    TrendingUp,
} from "lucide-react";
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

const DAYS = 7;

function toLocalDateKey(dateInput: unknown): string | null {
    if (!dateInput) return null;
    const d =
        typeof dateInput === "object" &&
        dateInput !== null &&
        "toDate" in dateInput &&
        typeof (dateInput as { toDate?: unknown }).toDate === "function"
            ? (dateInput as { toDate: () => Date }).toDate()
            : new Date(String(dateInput));

    if (Number.isNaN(d.getTime())) return null;
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

interface StatCardProps {
    title: string;
    value: string | number;
    sub?: string;
    icon: React.ElementType;
    color: string;
    trend?: { label: string; value: number; positive: boolean };
}

function StatCard({ title, value, sub, icon: Icon, color, trend }: StatCardProps) {
    return (
        <Card className="overflow-hidden relative group">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                <Icon className="h-10 w-10" />
            </div>
            <CardContent className="p-6">
                <div className="flex items-center justify-between">
                    <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--muted-foreground))]">{title}</p>
                        <div className="flex items-baseline gap-1 mt-2">
                            <span className="text-3xl font-black">{value}</span>
                            {sub && <span className="text-sm text-[rgb(var(--muted-foreground))]">{sub}</span>}
                        </div>
                        {trend && (
                            <div className="mt-3 flex items-center gap-1 text-xs font-bold">
                                {trend.positive ? (
                                    <TrendingUp className="h-3 w-3 text-emerald-500" />
                                ) : (
                                    <TrendingUp className="h-3 w-3 text-red-500 rotate-180" />
                                )}
                                <span className={trend.positive ? "text-emerald-600" : "text-red-600"}>
                                    {trend.label}
                                </span>
                            </div>
                        )}
                    </div>
                    <div className="h-12 w-12 rounded-2xl flex items-center justify-center bg-[rgb(var(--muted))]/30 border border-[rgb(var(--border))]/20">
                        <Icon className="h-5 w-5" style={{ color }} />
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

function buildDailyData(results: (QuizResult & { quiz?: QuizData })[], language: string) {
    const now = new Date();
    const labels: string[] = [];
    const scores: number[] = [];
    const attempts: number[] = [];

    for (let i = DAYS - 1; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const key = toLocalDateKey(d);

        const dayResults = results.filter((r) => toLocalDateKey(r.createdAt) === key);

        const total = dayResults.reduce((s, r) => s + r.totalQuestions, 0);
        const correct = dayResults.reduce((s, r) => s + r.score, 0);
        labels.push(d.toLocaleDateString(language === "vi" ? "vi-VN" : "en-US", { weekday: "short" }));
        scores.push(total ? Math.round((correct / total) * 100) : 0);
        attempts.push(dayResults.length);
    }

    return { labels, scores, attempts };
}

export default function DashboardPage() {
    const { user, loading: authLoading } = useAuth();
    const { t, language } = useLanguage();
    const [results, setResults] = useState<(QuizResult & { quiz?: QuizData })[]>([]);
    const [loading, setLoading] = useState(true);
    const [subjectChartMode, setSubjectChartMode] = useState<"bar" | "detail">("bar");
    const [appRating, setAppRating] = useState(0);
    const [appComment, setAppComment] = useState("");
    const [appReviewType, setAppReviewType] = useState<AppReviewType>("learner");
    const [appReviewStatus, setAppReviewStatus] = useState<AppRatingStatus | null>(null);
    const [appSummary, setAppSummary] = useState<AppRatingSummary>({ average: 0, count: 0, comments: [] });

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

                const quizIds = Array.from(new Set(data.map((result) => result.quizId)));
                const quizzes = await Promise.all(
                    quizIds.map(async (quizId) => ({
                        id: quizId,
                        quiz: await getQuizById(quizId),
                    }))
                );
                const quizzesById = new Map(quizzes.map((item) => [item.id, item.quiz]));
                const resultsWithQuizzes = data.map((result) => ({
                    ...result,
                    quiz: quizzesById.get(result.quizId) || undefined,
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
            .catch((error) => console.error("Could not load app ratings:", error));
    }, [user]);

    const saveAppReview = async () => {
        if (!user) return;
        if (appRating < 1) {
            toast.error(
                translateUI(language, "Hãy chọn từ 1 đến 5 trái tim.", "Please choose from 1 to 5 hearts.")
            );
            return;
        }
        try {
            await saveAppRating({
                userId: user.uid,
                userName: user.displayName || "Anonymous",
                rating: appRating,
                comment: appComment,
                reviewType: appReviewType,
                status: "pending",
            });
            setAppReviewStatus("pending");
            toast.success(
                translateUI(
                    language,
                    "Đã gửi đánh giá. Đánh giá sẽ hiển thị sau khi được duyệt.",
                    "Review submitted. It will appear after approval."
                )
            );
        } catch (error) {
            console.error(error);
            toast.error(
                translateUI(language, "Không thể gửi đánh giá.", "Could not submit your rating.")
            );
        }
    };

    const totalCorrect = useMemo(() => results.reduce((sum, r) => sum + r.score, 0), [results]);
    const totalQuestions = useMemo(() => results.reduce((sum, r) => sum + r.totalQuestions, 0), [results]);
    const averageScore = totalQuestions ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
    const uniqueQuizCount = useMemo(() => new Set(results.map((r) => r.quizId)).size, [results]);
    const correctAnswers = totalCorrect;
    const incorrectAnswers = Math.max(0, totalQuestions - totalCorrect);
    const accuracyCorrectPercent = totalQuestions ? Math.round((correctAnswers / totalQuestions) * 100) : 0;

    const subjectTotals = useMemo(() => {
        return results.reduce<Record<string, { correct: number; total: number }>>((totals, result) => {
            if (result.subject && result.totalQuestions > 0) {
                const current = totals[result.subject] || { correct: 0, total: 0 };
                current.correct += result.score;
                current.total += result.totalQuestions;
                totals[result.subject] = current;
            }
            return totals;
        }, {});
    }, [results]);

    const subjectStats = useMemo(() => {
        return Object.entries(subjectTotals)
            .filter(([, value]) => value.total > 0)
            .sort((a, b) => b[1].correct / b[1].total - a[1].correct / a[1].total)
            .slice(0, 6);
    }, [subjectTotals]);

    const weakestSubject = useMemo(() => {
        return Object.entries(subjectTotals)
            .filter(([, value]) => value.total > 0)
            .sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total)[0]?.[0];
    }, [subjectTotals]);

    const chapterTotals = useMemo(() => {
        return results.reduce<Record<string, { correct: number; total: number }>>((totals, result) => {
            const title = result.quiz?.title || result.quizTitle;
            const chapter = result.quiz?.chapter;
            const name =
                chapter !== undefined && chapter !== null && String(chapter) !== ""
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
    }, [results, language]);

    const chapterStats = useMemo(() => {
        return Object.entries(chapterTotals)
            .sort((a, b) => b[1].correct / b[1].total - a[1].correct / a[1].total)
            .slice(0, 6);
    }, [chapterTotals]);

    const bestResult = useMemo(() => {
        return results.reduce<(QuizResult & { quiz?: QuizData }) | null>((best, result) => {
            if (!result.totalQuestions) return best;
            if (!best) return result;
            return result.score / result.totalQuestions > best.score / best.totalQuestions ? result : best;
        }, null);
    }, [results]);

    const daily = useMemo(() => buildDailyData(results, language), [results, language]);

    const todayAvg = daily.scores[daily.scores.length - 1] ?? 0;
    const yesterdayAvg = daily.scores[daily.scores.length - 2] ?? 0;
    const diffAvg = todayAvg - yesterdayAvg;
    const trendPositive = todayAvg >= yesterdayAvg;

    if (authLoading || loading) {
        return <div className="min-h-screen pt-32 text-center">{t.common.loading}</div>;
    }

    return (
        <div className="min-h-screen bg-[rgb(var(--background))]">
            <Navbar />

            <main className="pt-28 px-4 sm:px-6 max-w-7xl mx-auto pb-24 animate-blur-reveal space-y-8">
                <ArcadePageHeader
                    eyebrow={translateUI(language, "Tổng quan tiến độ", "Progress overview")}
                    title={translateUI(language, "Bảng điều khiển học tập", "Learning Dashboard")}
                    description={translateUI(
                        language,
                        "Xem lại kết quả, độ chính xác và tiến độ chinh phục kiến thức của bạn",
                        "Review your quiz results, accuracy, and learning progress"
                    )}
                    icon={<LustioMascot className="pixel-art h-11 w-11" mood="happy" />}
                    stats={[
                        {
                            label: translateUI(language, "Bài đã luyện", "Quizzes practiced"),
                            value: uniqueQuizCount,
                            accent: "text-sky-600 dark:text-sky-400",
                        },
                        {
                            label: translateUI(language, "Độ chính xác", "Accuracy"),
                            value: `${averageScore}%`,
                            accent: trendPositive ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400",
                        },
                        {
                            label: translateUI(language, "Lượt luyện tập", "Practice attempts"),
                            value: results.length,
                            accent: "text-amber-600 dark:text-amber-400",
                        },
                        {
                            label: translateUI(language, "Cần ôn tiếp", "Suggested focus"),
                            value: weakestSubject || "—",
                            accent: "text-violet-600 dark:text-violet-400",
                        },
                    ]}
                />

                {/* Key metrics row */}
                <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <StatCard
                        title={translateUI(language, "Lượt luyện tập", "Practice attempts")}
                        value={results.length}
                        icon={Flame}
                        color="#f59e0b"
                    />
                    <StatCard
                        title={translateUI(language, "Câu trả lời đúng", "Correct answers")}
                        value={correctAnswers}
                        icon={CheckCircle2}
                        color="#10b981"
                    />
                    <StatCard
                        title={translateUI(language, "Câu trả lời sai", "Wrong answers")}
                        value={incorrectAnswers}
                        icon={XCircle}
                        color="#ef4444"
                    />
                    <StatCard
                        title={translateUI(language, "Xu hướng hôm nay", "Today trend")}
                        value={`${todayAvg}%`}
                        icon={TrendingUp}
                        color="#3b82f6"
                        trend={{
                            label: `${diffAvg >= 0 ? "+" : ""}${diffAvg}% vs hôm qua`,
                            value: diffAvg,
                            positive: trendPositive,
                        }}
                    />
                </section>

                {/* Charts section */}
                <section className="mb-12 grid gap-8 lg:grid-cols-3">
                    <Card className="lg:col-span-2 overflow-hidden">
                        <CardContent className="p-5 sm:p-7">
                            <div className="flex items-center justify-between mb-6">
                                <div>
                                    <p className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--muted-foreground))]">
                                        {translateUI(language, "Điểm trung bình 7 ngày gần nhất", "7-day average score")}
                                    </p>
                                    <h2 className="mt-1 text-xl font-black">
                                        {translateUI(language, "Điểm trung bình theo chương", "Average score by chapter")}
                                    </h2>
                                </div>
                                <Activity className="h-7 w-7 text-sky-500" />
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
                                                <div className="arcade-progress-track h-4">
                                                    <div className="arcade-progress-fill bg-gradient-to-r from-amber-500 to-yellow-300" style={{ width: `${percent}%` }} />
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
                                placeholder={translateUI(language, "Chia sẻ cảm nhận của bạn về ứng dụng...", "Share your feedback about the app...")}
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
                                    <h2 className="mt-1 text-xl font-black">{translateUI(language, "Kết quả theo môn học", "Results by subject")}</h2>
                                </div>
                                <div className="flex gap-2">
                                    <Button size="sm" variant={subjectChartMode === "bar" ? "primary" : "outline"} onClick={() => setSubjectChartMode("bar")}>
                                        <BarChart3 className="mr-1 h-4 w-4" /> {translateUI(language, "Cột", "Bars")}
                                    </Button>
                                    <Button size="sm" variant={subjectChartMode === "detail" ? "primary" : "outline"} onClick={() => setSubjectChartMode("detail")}>
                                        {translateUI(language, "Chi tiết", "Details")}
                                    </Button>
                                </div>
                            </div>
                            {subjectStats.length ? (
                                <div className={subjectChartMode === "bar" ? "space-y-5" : "grid gap-3 sm:grid-cols-2"}>
                                    {subjectStats.map(([subjectName, value]) => {
                                        const percent = Math.round((value.correct / value.total) * 100);
                                        return (
                                            <div key={subjectName} className={subjectChartMode === "detail" ? "rounded-2xl border-2 border-[rgb(var(--border))]/50 p-4" : ""}>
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
                                    {translateUI(language, "Chưa có dữ liệu theo môn.", "No subject data yet.")}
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
                                        {translateUI(language, "Độ chính xác", "Accuracy")}
                                    </span>
                                </div>
                            </div>
                            <div className="mt-6 flex w-full justify-center gap-6 text-sm">
                                <span className="flex items-center gap-2 font-bold"><span className="h-3 w-3 rounded-sm bg-emerald-500" />{correctAnswers} đúng</span>
                                <span className="flex items-center gap-2 font-bold"><span className="h-3 w-3 rounded-sm bg-red-500" />{incorrectAnswers} sai</span>
                            </div>
                            {bestResult && (
                                <p className="mt-5 text-center text-xs text-[rgb(var(--muted-foreground))]">
                                    {translateUI(language, "Kết quả tốt nhất:", "Best result:")} <strong>{bestResult.score}/{bestResult.totalQuestions}</strong>
                                </p>
                            )}
                        </CardContent>
                    </Card>
                </section>
            </main>
        </div>
    );
}
