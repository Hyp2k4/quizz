"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { FormEvent, PointerEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ArrowRight,
    BookOpen,
    Brain,
    Coins,
    Flame,
    GraduationCap,
    Layers,
    Mic,
    PauseCircle,
    PlayCircle,
    Quote,
    Sparkles,
    Star,
    Trophy,
    UploadCloud,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { getQuizzes, QuizData } from "@/services/quizService";
import { AppRating, AppRatingSummary, getAppRatingSummary } from "@/services/appRatingService";
import { LustioMascot } from "@/components/character/LustioMascot";
import { AppReviewForm } from "@/components/reviews/AppReviewForm";

const REVIEW_AVATAR_CLASSES = [
    "bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-200",
    "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-200",
    "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/60 dark:text-cyan-200",
    "bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-200",
    "bg-teal-100 text-teal-700 dark:bg-teal-900/60 dark:text-teal-200",
];

const REVIEW_GLOW_CLASSES = [
    "from-sky-400/15 via-transparent to-transparent",
    "from-indigo-400/15 via-transparent to-transparent",
    "from-cyan-400/15 via-transparent to-transparent",
    "from-blue-400/15 via-transparent to-transparent",
    "from-teal-400/15 via-transparent to-transparent",
];

function RatingStars({ rating }: { rating: number }) {
    const fullStars = Math.round(rating);
    return (
        <div className="flex items-center gap-1" aria-label={`${rating} out of 5 stars`}>
            {[1, 2, 3, 4, 5].map(star => (
                <Star
                    key={star}
                    className={`h-3.5 w-3.5 ${star <= fullStars
                        ? "fill-amber-400 text-amber-400"
                        : "text-[rgb(var(--muted-foreground))]/35"
                        }`}
                />
            ))}
            <span className="ml-1 text-xs font-bold text-[rgb(var(--foreground))]">
                {rating.toFixed(1)}
            </span>
        </div>
    );
}

function SmoothReviewStream({
    language,
    summary,
    error,
}: {
    language: ReturnType<typeof useLanguage>["language"];
    summary: AppRatingSummary | null;
    error: boolean;
}) {
    const unitRef = useRef<HTMLDivElement | null>(null);
    const moverRef = useRef<HTMLDivElement | null>(null);

    const offsetRef = useRef(0);
    const unitWidthRef = useRef(0);
    const lastTsRef = useRef<number | null>(null);
    const draggingRef = useRef(false);
    const lastXRef = useRef(0);
    const hoveredRef = useRef(false);

    const [isHolding, setIsHolding] = useState(false);
    const [isHovered, setIsHovered] = useState(false);

    const SPEED_PX_PER_SEC = 36;

    const reviews = summary?.comments ?? [];
    const renderCards = (prefix: string) =>
        reviews.map((item: AppRating, idx) => (
            <article
                key={`${prefix}-${item.userId}-${idx}`}
                className="relative flex w-80 shrink-0 flex-col justify-between overflow-hidden rounded-2xl border-[1.5px] border-[rgba(var(--border),0.22)] bg-[rgb(var(--background))] p-5 shadow-[0_4px_0_rgba(var(--shadow-rgb),0.07),0_12px_26px_-10px_rgba(var(--shadow-rgb),0.12)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[rgba(var(--primary),0.55)] hover:shadow-[0_6px_0_rgba(var(--shadow-rgb),0.1),0_18px_32px_-12px_rgba(var(--shadow-rgb),0.18)] sm:w-[22.5rem] sm:p-6"
            >
                <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${REVIEW_GLOW_CLASSES[idx % REVIEW_GLOW_CLASSES.length]}`} />

                <div className="relative z-10">
                    <div className="flex items-center justify-between gap-2">
                        <RatingStars rating={item.rating} />
                        <Quote className="h-4 w-4 text-[rgb(var(--muted-foreground))]/40" />
                    </div>

                    <p className="mt-4 text-sm leading-relaxed text-[rgb(var(--foreground))]/90 sm:text-[15px]">
                        “{item.comment}”
                    </p>
                </div>

                <div className="relative z-10 mt-6 flex items-center gap-3 border-t border-[rgba(var(--border),0.16)] pt-4">
                    <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-black tracking-wide ${REVIEW_AVATAR_CLASSES[idx % REVIEW_AVATAR_CLASSES.length]}`}
                    >
                        {item.userName
                            .split(" ")
                            .slice(-2)
                            .map(part => part[0])
                            .join("")
                            .toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[rgb(var(--foreground))]">
                            {item.userName}
                        </p>
                        <p className="truncate text-xs text-[rgb(var(--muted-foreground))]">
                            {item.reviewType === "quiz_creator"
                                ? translateUI(language, "Người tạo quiz", "Quiz creator")
                                : translateUI(language, "Người học", "Learner")}
                        </p>
                    </div>
                </div>
            </article>
        ));

    const normalize = useCallback((value: number) => {
        const w = unitWidthRef.current;
        if (!w) return value;
        let mod = value % w;
        if (mod < 0) mod += w;
        return mod;
    }, []);

    const paint = useCallback((val: number) => {
        if (!moverRef.current) return;
        moverRef.current.style.transform = `translate3d(-${val}px, 0, 0)`;
    }, []);

    useEffect(() => {
        const measure = () => {
            if (!unitRef.current) return;
            // Include the gap between unit 1 and unit 2 so the loop seam is exact
            const styles = window.getComputedStyle(moverRef.current!);
            const gap = parseFloat(styles.columnGap || styles.gap || "20") || 20;
            unitWidthRef.current = unitRef.current.getBoundingClientRect().width + gap;
            offsetRef.current = normalize(offsetRef.current);
            paint(offsetRef.current);
        };

        measure();
        const ro = new ResizeObserver(measure);
        if (unitRef.current) ro.observe(unitRef.current);
        window.addEventListener("resize", measure);

        return () => {
            ro.disconnect();
            window.removeEventListener("resize", measure);
        };
    }, [normalize, paint, reviews.length]);

    useEffect(() => {
        let rafId = 0;

        const step = (ts: number) => {
            if (lastTsRef.current !== null) {
                const dt = Math.min((ts - lastTsRef.current) / 1000, 0.1);
                if (!draggingRef.current && !hoveredRef.current) {
                    offsetRef.current = normalize(offsetRef.current + SPEED_PX_PER_SEC * dt);
                    paint(offsetRef.current);
                }
            }
            lastTsRef.current = ts;
            rafId = window.requestAnimationFrame(step);
        };

        rafId = window.requestAnimationFrame(step);
        return () => {
            window.cancelAnimationFrame(rafId);
            lastTsRef.current = null;
        };
    }, [normalize, paint]);

    const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
        draggingRef.current = true;
        lastXRef.current = e.clientX;
        lastTsRef.current = performance.now();
        setIsHolding(true);
        e.currentTarget.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
        if (!draggingRef.current) return;
        const dx = e.clientX - lastXRef.current;
        lastXRef.current = e.clientX;
        offsetRef.current = normalize(offsetRef.current - dx);
        paint(offsetRef.current);
    };

    const onPointerRelease = (e: PointerEvent<HTMLDivElement>) => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        lastTsRef.current = performance.now();
        setIsHolding(false);
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
        }
    };

    const isPaused = isHolding || isHovered;

    return (
        <section
            aria-label={translateUI(language, "Đánh giá từ người học", "Learner reviews")}
            className="px-4 pb-16 sm:px-6"
        >
            <div className="mx-auto max-w-7xl rounded-[1.85rem] border-[1.5px] border-[rgba(var(--border),0.22)] bg-gradient-to-b from-[rgb(var(--card))] to-[rgb(var(--card))]/80 p-5 shadow-[0_6px_0_rgba(var(--shadow-rgb),0.08),0_18px_40px_-12px_rgba(var(--shadow-rgb),0.12)] backdrop-blur sm:p-8">
                <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/20 bg-sky-500/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-sky-700 dark:text-sky-300">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            <span>
                                {summary && summary.count > 0 ? `${summary.average.toFixed(1)} / 5` : "— / 5"}
                            </span>
                            <span>•</span>
                            <span>
                                {summary
                                    ? translateUI(language, `${summary.count} đánh giá đã duyệt`, `${summary.count} approved ratings`)
                                    : translateUI(language, "Đánh giá cộng đồng", "Community ratings")}
                            </span>
                        </div>
                        <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
                            {translateUI(language, "Cảm nhận từ người học & tạo quiz", "Loved by learners and quiz creators")}
                        </h2>
                    </div>

                    <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[rgb(var(--border))] bg-[rgb(var(--background))]/90 px-3.5 py-1.5 text-xs font-medium text-[rgb(var(--muted-foreground))]">
                        {isPaused ? (
                            <>
                                <PauseCircle className="h-4 w-4 text-amber-500" />
                                <span>
                                    {isHolding
                                        ? translateUI(language, "Đang giữ để đọc — thả ra để trôi tiếp", "Holding to read — release to resume")
                                        : translateUI(language, "Tạm dừng khi di chuột", "Paused on hover")}
                                </span>
                            </>
                        ) : (
                            <>
                                <PlayCircle className="h-4 w-4 text-sky-500" />
                                <span>
                                    {translateUI(language, "Nhấn giữ hoặc kéo để đọc kỹ", "Hold or drag to read")}
                                </span>
                            </>
                        )}
                    </div>
                </div>

                {reviews.length ? <div
                    className="relative overflow-hidden select-none touch-pan-y [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]"
                    onMouseEnter={() => {
                        hoveredRef.current = true;
                        setIsHovered(true);
                    }}
                    onMouseLeave={() => {
                        hoveredRef.current = false;
                        setIsHovered(false);
                    }}
                >
                    <div
                        ref={moverRef}
                        onPointerDown={onPointerDown}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerRelease}
                        onPointerCancel={onPointerRelease}
                        className={`flex w-max gap-5 py-2 ${isHolding ? "cursor-grabbing" : "cursor-grab"}`}
                    >
                        <div ref={unitRef} className="flex shrink-0 gap-5">
                            {renderCards("set-a")}
                        </div>
                        <div className="flex shrink-0 gap-5" aria-hidden="true">
                            {renderCards("set-b")}
                        </div>
                    </div>
                </div> : (
                    <p className="rounded-xl border border-dashed border-[rgb(var(--border))] px-5 py-8 text-center text-sm text-[rgb(var(--muted-foreground))]">
                        {error
                            ? translateUI(language, "Không thể tải đánh giá lúc này.", "Reviews are unavailable right now.")
                            : summary
                                ? translateUI(language, "Chưa có đánh giá nào được duyệt.", "No reviews have been approved yet.")
                                : translateUI(language, "Đang tải đánh giá...", "Loading reviews...")}
                    </p>
                )}
            </div>
        </section>
    );
}


export default function LandingPage() {
    const { language } = useLanguage();
    const { user, guestName, setGuestName } = useAuth();
    const router = useRouter();
    const [guestDraft, setGuestDraft] = useState(guestName || "");
    const [featured, setFeatured] = useState<QuizData[]>([]);
    const [loadingFeatured, setLoadingFeatured] = useState(true);
    const [featuredError, setFeaturedError] = useState(false);
    const [reviewSummary, setReviewSummary] = useState<AppRatingSummary | null>(null);
    const [reviewError, setReviewError] = useState(false);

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

    useEffect(() => {
        let active = true;
        getAppRatingSummary()
            .then(summary => {
                if (active) setReviewSummary(summary);
            })
            .catch(error => {
                console.error("Could not load approved reviews:", error);
                if (active) setReviewError(true);
            });
        return () => {
            active = false;
        };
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
                    <div className="winter-hero relative mx-auto max-w-7xl overflow-hidden rounded-[2rem]">
                        <div className="winter-hero-stars pointer-events-none absolute inset-0" />
                        {/* Decorative pixel-arcade clouds & twinkling stars */}
                        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                            <div className="hero-cloud animate-float-gentle absolute right-[24%] top-8 hidden h-9 w-24 rounded-full lg:block" />
                            <div className="hero-cloud animate-float-gentle absolute right-[8%] top-16 hidden h-7 w-16 rounded-full lg:block" style={{ animationDelay: "1.5s" }} />
                            <span className="animate-twinkle absolute right-[36%] top-12 hidden h-3 w-3 rotate-45 bg-yellow-300/90 shadow-[0_0_12px_rgba(253,224,71,0.7)] sm:block" />
                            <span className="animate-twinkle absolute right-[16%] top-10 hidden h-2.5 w-2.5 rotate-45 bg-white/85 sm:block" style={{ animationDelay: "1.1s" }} />
                            <span className="animate-twinkle absolute left-[52%] bottom-20 hidden h-2 w-2 rotate-45 bg-sky-200/85 md:block" style={{ animationDelay: "0.7s" }} />
                        </div>

                        {/* Decorative Mascot Stage */}
                        <div className="pointer-events-none absolute bottom-5 right-6 hidden h-[74%] w-[34%] items-end justify-center lg:flex">
                            <div className="mascot-aura absolute inset-4 rounded-full blur-2xl" />
                            <div className="animate-float-gentle relative flex h-full w-full items-end justify-center">
                                <div className="absolute left-2 top-8 flex items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-3 py-1.5 text-xs font-extrabold text-white shadow-lg backdrop-blur-md">
                                    <Flame className="h-3.5 w-3.5 text-amber-300" />
                                    <span>{translateUI(language, "Chuỗi học tập", "Daily Streak")}</span>
                                </div>
                                <div className="retro-coin absolute bottom-16 right-2 flex items-center gap-1.5 rounded-full border-2 border-amber-200/80 bg-amber-400 px-3 py-1.5 text-xs font-black text-indigo-950">
                                    <Coins className="h-3.5 w-3.5" />
                                    <span>+Monkoins</span>
                                </div>
                                <LustioMascot className="pixel-art h-full w-full drop-shadow-[6px_6px_0_rgba(var(--shadow-rgb),0.28)]" mood="curious" />
                            </div>
                        </div>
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

                <section className="px-4 pb-10 sm:px-6">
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

                    {/* Decorative learning mode highlights strip */}
                    <div className="mx-auto mt-5 grid max-w-7xl grid-cols-2 gap-3 sm:grid-cols-4">
                        {[
                            {
                                icon: Layers,
                                label: translateUI(language, "Thẻ ghi nhớ", "Flashcards"),
                                sub: translateUI(language, "Ôn nhanh mỗi ngày", "Quick daily review"),
                                tone: "bg-amber-500/12 text-amber-600 dark:text-amber-300",
                            },
                            {
                                icon: Trophy,
                                label: translateUI(language, "Thi thử đề tổng hợp", "Mock Exams"),
                                sub: translateUI(language, "Bấm giờ chuẩn thi", "Timed test mode"),
                                tone: "bg-rose-500/12 text-rose-600 dark:text-rose-300",
                            },
                            {
                                icon: Mic,
                                label: translateUI(language, "Phòng học Voice", "Voice Study"),
                                sub: translateUI(language, "Thảo luận trực tiếp", "Live group audio"),
                                tone: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-300",
                            },
                            {
                                icon: Brain,
                                label: translateUI(language, "Trợ lý AI Tutor", "AI Study Buddy"),
                                sub: translateUI(language, "Giải thích tức thì", "Instant explanations"),
                                tone: "bg-violet-500/12 text-violet-600 dark:text-violet-300",
                            },
                        ].map((mode) => (
                            <div
                                key={mode.label}
                                className="flex items-center gap-3 rounded-2xl border border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))]/85 px-4 py-3 shadow-[0_3px_0_rgba(var(--shadow-rgb),0.06)] transition-transform hover:-translate-y-0.5"
                            >
                                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${mode.tone}`}>
                                    <mode.icon className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                    <p className="truncate text-xs font-black text-[rgb(var(--foreground))]">{mode.label}</p>
                                    <p className="truncate text-[11px] text-[rgb(var(--muted-foreground))]">{mode.sub}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                <SmoothReviewStream language={language} summary={reviewSummary} error={reviewError} />
                <section className="px-4 pb-12 sm:px-6" aria-label={translateUI(language, "Gửi đánh giá", "Submit a review")}>
                    <div className="mx-auto max-w-7xl">
                        <AppReviewForm />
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
                                        <article className="h-full overflow-hidden rounded-2xl border-[1.5px] border-[rgba(var(--border),0.24)] bg-[rgb(var(--card))] shadow-[0_4px_0_rgba(var(--shadow-rgb),0.08),0_12px_26px_-10px_rgba(var(--shadow-rgb),0.12)] transition-all group-hover:-translate-y-1 group-hover:border-[rgba(var(--primary),0.55)] group-hover:shadow-[0_8px_0_rgba(var(--shadow-rgb),0.12),0_20px_36px_-12px_rgba(var(--shadow-rgb),0.18)]">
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
                                                <div className="mt-5 flex items-center justify-between border-t border-[rgba(var(--border),0.16)] pt-4 text-xs text-[rgb(var(--muted-foreground))]">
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
