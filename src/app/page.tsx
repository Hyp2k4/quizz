"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, GraduationCap, Sparkles, Trophy, UploadCloud } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { getQuizzes, QuizData } from "@/services/quizService";

export default function LandingPage() {
    const { language } = useLanguage();
    const { user, guestName, setGuestName } = useAuth();
    const router = useRouter();
    const [guestDraft, setGuestDraft] = useState(guestName || "");
    const [featured, setFeatured] = useState<QuizData[]>([]);
    const [loadingFeatured, setLoadingFeatured] = useState(true);
    const [featuredError, setFeaturedError] = useState(false);

    useEffect(() => {
        getQuizzes()
            .then(quizzes => setFeatured(
                [...quizzes]
                    .sort((a, b) => (b.views || 0) - (a.views || 0))
                    .slice(0, 3)
            ))
            .catch(error => {
                console.error("Could not load featured quizzes:", error);
                setFeaturedError(true);
            })
            .finally(() => setLoadingFeatured(false));
    }, []);

    const handleGuestStart = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const name = guestDraft.trim();
        if (name) setGuestName(name);
        router.push("/courses");
    };

    return (
        <div className="min-h-screen overflow-hidden bg-[rgb(var(--background))]">
            <Navbar />

            <main>
                <section className="px-4 pb-12 pt-28 sm:px-6 sm:pt-32">
                    <div className="winter-hero relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] shadow-[0_28px_70px_rgba(19,53,82,0.22)]">
                        <div className="winter-hero-stars pointer-events-none absolute inset-0" />
                        <Image
                            src="/winter-learning.svg"
                            alt=""
                            width={760}
                            height={540}
                            priority
                            className="pointer-events-none absolute bottom-0 right-0 hidden w-[42%] max-w-[540px] opacity-100 lg:block"
                        />
                        <div className="relative z-10 max-w-3xl px-6 py-12 sm:px-10 sm:py-16 lg:px-14 lg:py-20">
                            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-sky-50 backdrop-blur">
                                <Sparkles className="h-4 w-4 text-sky-200" />
                                {translateUI(language, "Không gian học tập mùa đông", "A brighter way to learn")}
                            </div>
                            <h1 className="max-w-2xl text-4xl font-black leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
                                {translateUI(language, "Học vui, nhớ lâu", "Learn with joy")}
                                <span className="mt-2 block text-sky-200">
                                    {translateUI(language, "Khám phá tri thức mỗi ngày", "Discover something new")}
                                </span>
                            </h1>
                            <p className="mt-5 max-w-xl text-base leading-7 text-sky-50/85 sm:text-lg">
                                {translateUI(language, "Tạo quiz, luyện tập cùng cộng đồng và theo dõi tiến độ học tập trong một không gian gọn gàng, thân thiện.", "Create quizzes, practice with the community, and track your progress in one welcoming space.")}
                            </p>

                            <form onSubmit={handleGuestStart} className="mt-8 flex max-w-xl flex-col gap-3 rounded-2xl border border-white/20 bg-white/10 p-2 backdrop-blur sm:flex-row">
                                <label className="sr-only" htmlFor="guest-name">
                                    {translateUI(language, "Tên hiển thị", "Display name")}
                                </label>
                                <Input
                                    id="guest-name"
                                    value={guestDraft}
                                    onChange={event => setGuestDraft(event.target.value)}
                                    maxLength={40}
                                    placeholder={user
                                        ? (translateUI(language, "Tên hiển thị (không bắt buộc)", "Display name (optional)"))
                                        : (translateUI(language, "Tên của bạn (không bắt buộc)", "Your name (optional)"))}
                                    className="h-12 border-white/30 bg-white text-slate-900 placeholder:text-slate-500 sm:flex-1"
                                />
                                <Button type="submit" className="h-12 shrink-0 gap-2 rounded-xl bg-sky-200 px-5 text-sky-950 hover:bg-white">
                                    {translateUI(language, "Bắt đầu học", "Start learning")}
                                    <ArrowRight className="h-4 w-4" />
                                </Button>
                            </form>

                            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-sky-100/80">
                                <span>{translateUI(language, "Không cần tài khoản để học thử", "Try a quiz without an account")}</span>
                                <span className="hidden h-1 w-1 rounded-full bg-sky-200/70 sm:block" />
                                <Link href="/courses" className="font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">
                                    {translateUI(language, "Khám phá tất cả quiz", "Browse all quizzes")}
                                </Link>
                            </div>
                        </div>
                    </div>
                </section>

                <section className="px-4 pb-14 sm:px-6">
                    <div className="mx-auto grid max-w-7xl gap-4 md:grid-cols-2">
                        <Link href="/community" className="feature-banner group flex items-center gap-4 rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] p-5 transition-all hover:-translate-y-0.5 hover:shadow-lg sm:p-6">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-200">
                                <Trophy className="h-6 w-6" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h2 className="font-bold">{translateUI(language, "Khám phá bài học nổi bật", "Explore popular quizzes")}</h2>
                                <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">
                                    {translateUI(language, "Tìm chủ đề mới và thách đấu bạn bè.", "Find a new topic and challenge a friend.")}
                                </p>
                            </div>
                            <ArrowRight className="h-5 w-5 shrink-0 text-[rgb(var(--muted-foreground))] transition-transform group-hover:translate-x-1 group-hover:text-[rgb(var(--primary))]" />
                        </Link>
                        <Link href="/classroom" className="feature-banner group flex items-center gap-4 rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] p-5 transition-all hover:-translate-y-0.5 hover:shadow-lg sm:p-6">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-200">
                                <GraduationCap className="h-6 w-6" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h2 className="font-bold">{translateUI(language, "Dạy và học theo lớp", "Learn together in class")}</h2>
                                <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">
                                    {translateUI(language, "Giao bài, theo dõi hạn nộp và tiến độ.", "Assign quizzes and follow class progress.")}
                                </p>
                            </div>
                            <ArrowRight className="h-5 w-5 shrink-0 text-[rgb(var(--muted-foreground))] transition-transform group-hover:translate-x-1 group-hover:text-[rgb(var(--primary))]" />
                        </Link>
                    </div>
                </section>

                <section id="features" className="px-4 pb-20 pt-6 sm:px-6">
                    <div className="mx-auto max-w-7xl">
                        <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                            <div>
                                <p className="text-sm font-bold uppercase tracking-[0.16em] text-[rgb(var(--primary))]">
                                    {translateUI(language, "Bắt đầu khám phá", "Start exploring")}
                                </p>
                                <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                                    {translateUI(language, "Quiz được yêu thích", "Popular quizzes")}
                                </h2>
                            </div>
                            <Link href="/courses" className="inline-flex items-center gap-2 text-sm font-semibold text-[rgb(var(--primary))] hover:underline">
                                {translateUI(language, "Xem tất cả", "View all")}
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                        </div>

                        {loadingFeatured ? (
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {[1, 2, 3].map(item => <div key={item} className="h-56 animate-pulse rounded-2xl bg-[rgb(var(--secondary))]" />)}
                            </div>
                        ) : featuredError ? (
                            <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-6 py-8 text-center text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
                                <p className="font-semibold">{translateUI(language, "Không thể tải quiz nổi bật lúc này.", "Featured quizzes could not be loaded.")}</p>
                                <Link href="/courses" className="mt-3 inline-block font-semibold underline underline-offset-4">
                                    {translateUI(language, "Duyệt tất cả quiz", "Browse all quizzes")}
                                </Link>
                            </div>
                        ) : featured.length ? (
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {featured.map((quiz, index) => (
                                    <Link key={quiz.id} href={`/courses/${quiz.id}`} className="group">
                                        <article className="h-full overflow-hidden rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] shadow-sm transition-all group-hover:-translate-y-1 group-hover:shadow-xl">
                                            <div className={`relative flex h-28 items-end overflow-hidden p-5 ${index === 0 ? "bg-gradient-to-br from-sky-700 to-blue-500" : index === 1 ? "bg-gradient-to-br from-indigo-800 to-sky-600" : "bg-gradient-to-br from-cyan-700 to-blue-500"}`}>
                                                <div className="absolute -right-4 -top-10 h-40 w-40 rounded-full border-[18px] border-white/10" />
                                                <div className="absolute right-8 top-5 h-16 w-16 rounded-full bg-white/10" />
                                                <span className="relative rounded-full border border-white/30 bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
                                                    {quiz.subject || (translateUI(language, "Tổng hợp", "General"))}
                                                </span>
                                            </div>
                                            <div className="p-5">
                                                <h3 className="line-clamp-2 min-h-14 text-lg font-bold leading-7 group-hover:text-[rgb(var(--primary))]">{quiz.title}</h3>
                                                <p className="mt-2 line-clamp-2 min-h-10 text-sm text-[rgb(var(--muted-foreground))]">
                                                    {quiz.description || (translateUI(language, "Bài trắc nghiệm do cộng đồng chia sẻ.", "A quiz shared by the community."))}
                                                </p>
                                                <div className="mt-5 flex items-center justify-between border-t border-[rgb(var(--border))] pt-4 text-xs text-[rgb(var(--muted-foreground))]">
                                                    <span className="inline-flex items-center gap-1.5"><BookOpen className="h-3.5 w-3.5" />{quiz.questions.length} {translateUI(language, "câu hỏi", "questions")}</span>
                                                    <span>{quiz.views || 0} {translateUI(language, "lượt xem", "views")}</span>
                                                </div>
                                            </div>
                                        </article>
                                    </Link>
                                ))}
                            </div>
                        ) : (
                            <div className="rounded-2xl border border-dashed border-[rgb(var(--border))] bg-[rgb(var(--card))] px-6 py-12 text-center">
                                <UploadCloud className="mx-auto mb-3 h-8 w-8 text-[rgb(var(--muted-foreground))]" />
                                <p className="font-semibold">{translateUI(language, "Chưa có quiz nổi bật. Hãy tạo bài đầu tiên!", "No featured quizzes yet. Create the first one!")}</p>
                                <Link href="/questionbuilder"><Button className="mt-4">{translateUI(language, "Tạo quiz", "Create a quiz")}</Button></Link>
                            </div>
                        )}
                    </div>
                </section>
            </main>
        </div>
    );
}
