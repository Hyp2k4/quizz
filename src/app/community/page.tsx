"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Search, Sparkles, TrendingUp } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { useLanguage } from "@/contexts/LanguageContext";
import { getQuizzes, QuizData } from "@/services/quizService";
import { LustioMascot } from "@/components/character/LustioMascot";

export default function CommunityPage() {
    const { language } = useLanguage();
    const [quizzes, setQuizzes] = useState<QuizData[]>([]);
    const [search, setSearch] = useState("");
    const [subject, setSubject] = useState("");
    const [sort, setSort] = useState<"popular" | "newest">("popular");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    useEffect(() => {
        getQuizzes()
            .then(setQuizzes)
            .catch(error => {
                console.error("Could not load community quizzes:", error);
                setError(true);
            })
            .finally(() => setLoading(false));
    }, []);

    const subjects = useMemo(
        () => Array.from(new Set(quizzes.map(quiz => quiz.subject).filter((value): value is string => !!value))).sort(),
        [quizzes]
    );

    const visibleQuizzes = useMemo(() => {
        const searchTerm = search.trim().toLocaleLowerCase();
        return quizzes
            .filter(quiz => {
                const matchesSearch = !searchTerm
                    || quiz.title.toLocaleLowerCase().includes(searchTerm)
                    || quiz.description?.toLocaleLowerCase().includes(searchTerm)
                    || quiz.authorName?.toLocaleLowerCase().includes(searchTerm);
                return matchesSearch && (!subject || quiz.subject === subject);
            })
            .sort((a, b) => sort === "popular"
                ? (b.views || 0) - (a.views || 0)
                : toMillis(b.createdAt) - toMillis(a.createdAt));
    }, [quizzes, search, subject, sort]);

    return (
        <div className="min-h-screen bg-[rgb(var(--background))]">
            <Navbar />
            <main className="mx-auto max-w-7xl px-4 pb-20 pt-32 md:px-6">
                <section className="winter-hero relative mb-10 overflow-hidden rounded-[2rem] p-6 md:p-10">
                    <div className="winter-hero-stars pointer-events-none absolute inset-0" />
                    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                        <div className="hero-cloud animate-float-gentle absolute right-[24%] top-6 hidden h-8 w-20 rounded-full lg:block" />
                        <span className="animate-twinkle absolute right-[34%] top-12 hidden h-2.5 w-2.5 rotate-45 bg-yellow-300/90 sm:block" />
                        <span className="animate-twinkle absolute right-[12%] top-10 hidden h-2 w-2 rotate-45 bg-white/80 sm:block" style={{ animationDelay: "1.2s" }} />
                    </div>
                    <div className="pointer-events-none absolute bottom-2 right-4 hidden h-[90%] w-[36%] items-end justify-center lg:flex">
                        <div className="mascot-aura absolute inset-4 rounded-full blur-2xl" />
                        <LustioMascot className="pixel-art animate-float-gentle relative h-full w-full drop-shadow-[6px_6px_0_rgba(var(--shadow-rgb),0.25)]" mood="happy" />
                    </div>
                    <div className="relative z-10 max-w-3xl">
                        <div className="mb-3 inline-flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-sky-200">
                            <Sparkles className="h-4 w-4" />
                            {translateUI(language, "Cộng đồng học tập", "Learning community")}
                        </div>
                        <h1 className="max-w-2xl text-3xl font-black tracking-tight text-white md:text-5xl">
                            {translateUI(language, "Khám phá bài học từ cộng đồng", "Discover community-made quizzes")}
                        </h1>
                        <p className="mt-4 max-w-2xl text-sky-50/85">
                            {translateUI(language, "Tìm bài trắc nghiệm theo môn học, luyện tập miễn phí và chia sẻ kiến thức cùng mọi người.", "Find quizzes by subject, practice for free, and learn together.")}
                        </p>
                        <Link href="/questionbuilder">
                            <Button className="mt-6 gap-2 rounded-xl bg-sky-100 text-sky-950 hover:bg-white">
                                {translateUI(language, "Tạo bài trắc nghiệm", "Create a quiz")}
                                <ArrowRight className="h-4 w-4" />
                            </Button>
                        </Link>
                    </div>
                </section>

                <section aria-label={translateUI(language, "Bộ lọc bài học", "Quiz filters")}>
                    <div className="mb-6 flex flex-col gap-3 md:flex-row">
                        <div className="relative flex-1">
                            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[rgb(var(--muted-foreground))]" />
                            <input
                                aria-label={translateUI(language, "Tìm bài trắc nghiệm", "Search quizzes")}
                                value={search}
                                onChange={event => setSearch(event.target.value)}
                                placeholder={translateUI(language, "Tìm bài học, môn học, tác giả...", "Search quizzes, subjects, authors...")}
                                className="h-12 w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] pl-11 pr-4 outline-none focus:border-[rgb(var(--primary))]"
                            />
                        </div>
                        <select
                            aria-label={translateUI(language, "Sắp xếp bài học", "Sort quizzes")}
                            value={sort}
                            onChange={event => setSort(event.target.value as "popular" | "newest")}
                            className="h-12 rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] px-4"
                        >
                            <option value="popular">{translateUI(language, "Phổ biến", "Popular")}</option>
                            <option value="newest">{translateUI(language, "Mới nhất", "Newest")}</option>
                        </select>
                    </div>
                    {subjects.length > 0 && (
                        <div className="mb-8 flex flex-wrap gap-2">
                            <button
                                onClick={() => setSubject("")}
                                className={`rounded-full border px-4 py-2 text-sm font-medium ${!subject ? "border-sky-600 bg-sky-600 text-white" : "border-[rgb(var(--border))] bg-[rgb(var(--card))]"}`}
                            >
                                {translateUI(language, "Tất cả môn", "All subjects")}
                            </button>
                            {subjects.map(item => (
                                <button
                                    key={item}
                                    onClick={() => setSubject(item)}
                                    className={`rounded-full border px-4 py-2 text-sm font-medium ${subject === item ? "border-sky-600 bg-sky-600 text-white" : "border-[rgb(var(--border))] bg-[rgb(var(--card))]"}`}
                                >
                                    {item}
                                </button>
                            ))}
                        </div>
                    )}
                </section>

                {loading ? (
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {[1, 2, 3].map(item => <div key={item} className="h-56 animate-pulse rounded-2xl bg-[rgb(var(--secondary))]" />)}
                    </div>
                ) : error ? (
                    <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
                        {translateUI(language, "Không thể tải bài học cộng đồng. Vui lòng thử lại sau.", "Could not load community quizzes. Please try again later.")}
                    </p>
                ) : visibleQuizzes.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[rgb(var(--border))] p-12 text-center">
                        <BookOpen className="mx-auto mb-4 h-10 w-10 text-[rgb(var(--muted-foreground))]" />
                        <p className="font-semibold">{translateUI(language, "Chưa tìm thấy bài học phù hợp.", "No matching quizzes found.")}</p>
                    </div>
                ) : (
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {visibleQuizzes.map(quiz => (
                            <Card key={quiz.id} className="overflow-hidden border-[rgb(var(--border))] transition-shadow hover:shadow-lg">
                                <CardContent className="flex h-full flex-col p-6">
                                    <div className="mb-4 flex items-center justify-between gap-3">
                                        <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
                                            {quiz.subject || (translateUI(language, "Tổng hợp", "General"))}
                                        </span>
                                        <span className="flex items-center gap-1 text-xs text-[rgb(var(--muted-foreground))]">
                                            <TrendingUp className="h-3.5 w-3.5" /> {quiz.views || 0}
                                        </span>
                                    </div>
                                    <h2 className="text-xl font-bold">{quiz.title}</h2>
                                    <p className="mt-2 line-clamp-3 flex-1 text-sm text-[rgb(var(--muted-foreground))]">
                                        {quiz.description || (translateUI(language, "Bài trắc nghiệm cộng đồng.", "A community quiz."))}
                                    </p>
                                    <div className="mt-5 flex items-center justify-between border-t border-[rgb(var(--border))] pt-4 text-xs text-[rgb(var(--muted-foreground))]">
                                        <span>{quiz.questions.length} {translateUI(language, "câu hỏi", "questions")}</span>
                                        <span>{quiz.authorName || (translateUI(language, "Cộng đồng", "Community"))}</span>
                                    </div>
                                    <Link href={`/courses/${quiz.id}`} className="mt-4">
                                        <Button className="w-full gap-2">
                                            {translateUI(language, "Học thử", "Practice")}
                                            <ArrowRight className="h-4 w-4" />
                                        </Button>
                                    </Link>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}
            </main>
        </div>
    );
}

function toMillis(value: unknown): number {
    if (!value) return 0;
    if (typeof value === "object" && "toMillis" in value && typeof value.toMillis === "function") {
        return value.toMillis();
    }
    const date = new Date(String(value));
    return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}
