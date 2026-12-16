"use client";
import { translateUI } from "@/i18n/aiTranslation";

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Zap, LogIn, LogOut, User as UserIcon, Menu, X, PlusCircle, LayoutDashboard, BookOpen, Shield, Sun, Moon, Settings, Palette, Check, ShoppingBag, Languages, Home, Coins } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { useRouter, usePathname } from "next/navigation";
import { toast } from "sonner";
import { useState, useSyncExternalStore } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { NotificationInbox } from "@/components/quiz/NotificationInbox";
import { MonkoinCodeRedeemer } from "@/components/coins/MonkoinCodeRedeemer";
import { ChevronDown, History } from "lucide-react";
import { LustioMascot } from "@/components/character/LustioMascot";
import { DEFAULT_THEME_TEMPLATE, THEME_DEFINITIONS, isThemeTemplateId, type ThemeTemplateId } from "@/lib/themes";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Language } from "@/i18n/translations";

const subscribeThemeAttrs = (onStoreChange: () => void) => {
    const observer = new MutationObserver(onStoreChange);
    observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "data-theme-template"],
    });
    return () => observer.disconnect();
};

const getIsDarkSnapshot = () => document.documentElement.classList.contains("dark");
const getThemeTemplateSnapshot = (): ThemeTemplateId => {
    const tpl = document.documentElement.getAttribute("data-theme-template") || localStorage.getItem("themeTemplate");
    return isThemeTemplateId(tpl) ? tpl : DEFAULT_THEME_TEMPLATE;
};

interface ProfilePreferencesProps {
    language: Language;
    setLanguage: (language: Language) => void;
    theme: "light" | "dark";
    toggleTheme: () => void;
    themeTemplate: ThemeTemplateId;
    selectThemeTemplate: (themeTemplate: ThemeTemplateId) => void;
}

function ProfilePreferences({
    language,
    setLanguage,
    theme,
    toggleTheme,
    themeTemplate,
    selectThemeTemplate,
}: ProfilePreferencesProps) {
    return (
        <div className="space-y-3">
            <section>
                <p className="mb-2 flex items-center gap-2 px-1 text-[11px] font-black uppercase tracking-wider text-[rgb(var(--muted-foreground))]">
                    <Languages className="h-3.5 w-3.5" />
                    {translateUI(language, "Ngôn ngữ", "Language")}
                </p>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[rgb(var(--muted))]/45 p-1">
                    {([
                        { value: "vi", label: "Tiếng Việt", shortLabel: "VN" },
                        { value: "en", label: "English", shortLabel: "EN" },
                    ] as const).map(option => (
                        <button
                            key={option.value}
                            type="button"
                            onClick={() => setLanguage(option.value)}
                            aria-label={option.label}
                            aria-pressed={language === option.value}
                            className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                                language === option.value
                                    ? "bg-[rgb(var(--card))] text-[rgb(var(--foreground))] shadow-sm"
                                    : "text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]"
                            }`}
                        >
                            {option.shortLabel}
                        </button>
                    ))}
                </div>
            </section>

            <button
                type="button"
                onClick={toggleTheme}
                aria-label={translateUI(language, "Đổi giao diện sáng/tối", "Toggle light and dark mode")}
                className="flex w-full items-center justify-between rounded-xl border border-[rgba(var(--border),0.16)] px-3 py-2.5 text-left transition-colors hover:bg-[rgb(var(--muted))]/45"
            >
                <span className="flex items-center gap-2.5">
                    {theme === "dark"
                        ? <Moon className="h-4 w-4 text-sky-400" />
                        : <Sun className="h-4 w-4 text-amber-500" />}
                    <span className="text-xs font-semibold">
                        {translateUI(language, "Giao diện", "Appearance")}
                        <span className="ml-1 text-[rgb(var(--muted-foreground))]">
                            · {theme === "dark" ? translateUI(language, "Tối", "Dark") : translateUI(language, "Sáng", "Light")}
                        </span>
                    </span>
                </span>
                <span className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${theme === "dark" ? "justify-end bg-sky-600" : "justify-start bg-[rgb(var(--muted))]"}`}>
                    <span className="h-4 w-4 rounded-full bg-white shadow-sm" />
                </span>
            </button>

            <details className="group rounded-xl border border-[rgba(var(--border),0.16)] p-2.5">
                <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-bold [&::-webkit-details-marker]:hidden">
                    <Palette className="h-4 w-4 text-[rgb(var(--primary))]" />
                    <span className="flex-1">{translateUI(language, "Bộ giao diện", "Color theme")}</span>
                    <span className="text-[10px] font-medium text-[rgb(var(--muted-foreground))]">
                        {THEME_DEFINITIONS.find(item => item.id === themeTemplate)?.name}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-[rgb(var(--muted-foreground))] transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-2 grid max-h-52 grid-cols-2 gap-1.5 overflow-y-auto border-t border-[rgba(var(--border),0.12)] pt-2">
                    {THEME_DEFINITIONS.map(item => {
                        const [background, , primary] = theme === "dark" ? item.swatchesDark : item.swatchesLight;
                        const selected = themeTemplate === item.id;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => selectThemeTemplate(item.id)}
                                aria-pressed={selected}
                                className={`flex min-w-0 items-center gap-2 rounded-lg border px-2 py-2 text-left text-[11px] font-semibold transition-colors ${
                                    selected
                                        ? "border-[rgb(var(--primary))] bg-[rgba(var(--primary),0.1)] text-[rgb(var(--foreground))]"
                                        : "border-transparent text-[rgb(var(--muted-foreground))] hover:bg-[rgb(var(--muted))]/50"
                                }`}
                            >
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-black/10" style={{ backgroundColor: background }}>
                                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: primary }} />
                                </span>
                                <span className="truncate">{item.name}</span>
                                {selected && <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-[rgb(var(--primary))]" />}
                            </button>
                        );
                    })}
                </div>
            </details>
        </div>
    );
}

export function Navbar() {
    const { t, language, setLanguage } = useLanguage();
    const { user, userData, login, logout, isAdmin, refreshUserData } = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const [menuOpenPathname, setMenuOpenPathname] = useState<string | null>(null);
    const isMenuOpen = menuOpenPathname === pathname;
    const setIsMenuOpen = (open: boolean) => setMenuOpenPathname(open ? pathname : null);
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const [isFeaturesOpen, setIsFeaturesOpen] = useState(false);
    const isDark = useSyncExternalStore(subscribeThemeAttrs, getIsDarkSnapshot, () => false);
    const theme = isDark ? "dark" : "light";
    const themeTemplate = useSyncExternalStore(subscribeThemeAttrs, getThemeTemplateSnapshot, () => DEFAULT_THEME_TEMPLATE);

    const toggleTheme = () => {
        const nextTheme = theme === 'light' ? 'dark' : 'light';
        if (nextTheme === 'dark') {
            document.documentElement.classList.add('dark');
            localStorage.setItem('theme', 'dark');
        } else {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('theme', 'light');
        }
    };

    const selectThemeTemplate = async (nextTemplate: ThemeTemplateId) => {
        document.documentElement.setAttribute("data-theme-template", nextTemplate);
        localStorage.setItem('themeTemplate', nextTemplate);
        if (user) {
            try {
                await updateDoc(doc(db, "users", user.uid), { themeTemplate: nextTemplate });
                await refreshUserData();
            } catch (error) {
                console.error("Could not persist theme template:", error);
            }
        }
    };

    const handleCreateClick = () => {
        if (!user) {
            toast.error(t.navbar.loginRequired, {
                action: {
                    label: t.navbar.login,
                    onClick: () => login()
                },
                duration: 4000
            });
        } else {
            router.push("/questionbuilder");
        }
    };

    const navLinks = [
        { name: translateUI(language, "Trang chủ", "Home"), href: "/", icon: Home },
        { name: "Monkoins", href: "/shop", icon: ShoppingBag },
    ];

    const isLinkActive = (href: string) => {
        if (href === "/") return pathname === "/";
        return pathname === href || pathname.startsWith(`${href}/`);
    };

    if (isAdmin) {
        navLinks.push({
            name: translateUI(language, "Quản trị hệ thống", "Admin System"),
            href: "/admin/dashboard",
            icon: Shield,
        });
    }

    const featureLinks = [
        { name: t.navbar.allCourses, href: "/courses", icon: LayoutDashboard },
        { name: t.navbar.community, href: "/community", icon: UserIcon },
    ];
    const isFeatureActive = featureLinks.some(link => isLinkActive(link.href));

    return (
        <>
            <nav aria-label={translateUI(language, "Điều hướng chính", "Main navigation")} className="fixed left-0 right-0 top-0 z-[60] px-3 py-3 md:px-6">
                <div className="glass mx-auto flex h-16 max-w-7xl items-center justify-between rounded-full border-2 border-[rgba(var(--border),0.22)] px-3 shadow-[0_5px_0_rgba(var(--shadow-rgb),0.09),0_14px_34px_-10px_rgba(var(--shadow-rgb),0.18)] md:px-5">
                    <Link href="/" className="group flex items-center gap-2 md:gap-3 shrink-0">
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[rgba(var(--border),0.4)] bg-[rgb(var(--secondary))] p-0.5 shadow-[0_3px_0_rgba(var(--shadow-rgb),0.2)] transition-transform duration-150 group-hover:-translate-y-0.5">
                            <LustioMascot className="pixel-art h-full w-full" mood="happy" />
                        </span>
                        <span className="hidden text-lg font-black tracking-tight text-[rgb(var(--foreground))] sm:block md:text-xl">
                            Monkey Quizzes
                        </span>
                    </Link>

                    {/* Desktop Navigation */}
                    <div className="hidden items-center gap-1 rounded-full border-2 border-[rgba(var(--border),0.18)] bg-[rgb(var(--secondary))]/45 p-1 lg:flex">
                        {navLinks.map((link) => (
                            <Link
                                key={link.name}
                                href={link.href}
                                aria-current={isLinkActive(link.href) ? "page" : undefined}
                                className={`rounded-full px-3.5 py-1.5 text-sm font-bold transition-all ${link.href === "/shop"
                                    ? isLinkActive(link.href)
                                        ? "border border-amber-700/30 bg-gradient-to-r from-amber-400 to-orange-400 text-amber-950 shadow-[0_3px_0_rgba(180,83,9,0.28)] hover:brightness-105"
                                        : "bg-amber-100/85 text-amber-900 hover:bg-amber-200 dark:bg-amber-400/15 dark:text-amber-200 dark:hover:bg-amber-400/25"
                                    : isLinkActive(link.href)
                                        ? "border border-[rgba(var(--border),0.22)] bg-[rgb(var(--card))] text-[rgb(var(--foreground))] shadow-[0_3px_0_rgba(var(--shadow-rgb),0.12)]"
                                        : "text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]"
                                    }`}
                            >
                                {link.href === "/shop" && <link.icon aria-hidden="true" className="mr-1.5 inline h-4 w-4 align-[-3px]" />}
                                {link.name}
                            </Link>
                        ))}
                        <div className="relative">
                            <button
                                type="button"
                                onClick={() => setIsFeaturesOpen(open => !open)}
                                aria-expanded={isFeaturesOpen}
                                aria-haspopup="true"
                                className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                                    isFeatureActive || isFeaturesOpen
                                        ? "bg-[rgb(var(--card))] text-[rgb(var(--foreground))] shadow-[0_2px_8px_rgba(var(--shadow-rgb),0.12)]"
                                        : "text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]"
                                }`}
                            >
                                <Zap className="h-4 w-4" />
                                {translateUI(language, "Tính năng", "Features")}
                                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isFeaturesOpen ? "rotate-180" : ""}`} />
                            </button>
                            <AnimatePresence>
                                {isFeaturesOpen && (
                                    <>
                                        <div className="fixed inset-0 z-10" onClick={() => setIsFeaturesOpen(false)} />
                                        <motion.div
                                            initial={{ opacity: 0, y: 8, scale: 0.96 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: 8, scale: 0.96 }}
                                            className="absolute right-0 top-full z-20 mt-2 w-56 rounded-2xl border border-[rgba(var(--border),0.2)] bg-[rgb(var(--card))] p-2 shadow-[0_12px_36px_rgba(var(--shadow-rgb),0.2)]"
                                        >
                                            {featureLinks.map(link => (
                                                <Link
                                                    key={link.href}
                                                    href={link.href}
                                                    onClick={() => setIsFeaturesOpen(false)}
                                                    aria-current={isLinkActive(link.href) ? "page" : undefined}
                                                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                                                        isLinkActive(link.href)
                                                            ? "bg-sky-100 font-bold text-sky-800 dark:bg-sky-900/50 dark:text-sky-200"
                                                            : "text-[rgb(var(--foreground))] hover:bg-[rgb(var(--muted))]/60"
                                                    }`}
                                                >
                                                    <link.icon className="h-4 w-4 text-sky-500" />
                                                    {link.name}
                                                </Link>
                                            ))}
                                        </motion.div>
                                    </>
                                )}
                            </AnimatePresence>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 md:gap-2">
                        {/* Desktop Actions */}
                        <div className="hidden items-center gap-2 lg:flex">
                            {user && (
                                <Link
                                    href="/shop"
                                    title="Monkoins"
                                    className="arcade-badge bg-amber-400/20 px-3 py-1.5 text-xs text-amber-700 transition hover:-translate-y-0.5 hover:bg-amber-400/30 dark:text-amber-300"
                                >
                                    <Coins className="h-3.5 w-3.5 text-amber-500" />
                                    <span>{(userData?.snowyCoins ?? 0).toLocaleString("vi-VN")}</span>
                                </Link>
                            )}
                            <Button size="sm" onClick={handleCreateClick} className="h-10 gap-2 rounded-full px-4">
                                <PlusCircle className="h-4 w-4" />
                                <span className="hidden lg:inline">{t.navbar.createQuiz}</span>
                                <span className="lg:hidden">{translateUI(language, 'Tạo quiz', 'Create')}</span>
                            </Button>


                            <NotificationInbox />
                        </div>

                        {/* User Auth Desktop & Mobile Trigger */}
                        <div className="flex items-center gap-2">
                            {user ? (
                                <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-[rgba(var(--border),0.22)] relative">
                                    <button
                                        onClick={() => setIsProfileOpen(!isProfileOpen)}
                                        className="flex items-center gap-2 p-1 pr-2 rounded-full hover:bg-[rgb(var(--muted))]/60 transition-colors"
                                    >
                                        {user.photoURL ? (
                                            <img src={user.photoURL} alt="User" className="h-8 w-8 rounded-full border border-[rgba(var(--border),0.3)]" />
                                        ) : (
                                            <div className="h-8 w-8 rounded-full bg-[rgba(var(--primary),0.14)] flex items-center justify-center">
                                                <UserIcon className="h-4 w-4 text-[rgb(var(--primary))]" />
                                            </div>
                                        )}
                                        <ChevronDown className={`h-4 w-4 text-[rgb(var(--muted-foreground))] transition-transform ${isProfileOpen ? 'rotate-180' : ''}`} />
                                    </button>

                                    <AnimatePresence>
                                        {isProfileOpen && (
                                            <>
                                                <div className="fixed inset-0 z-10" onClick={() => setIsProfileOpen(false)} />
                                                <motion.div
                                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                                    className="absolute right-0 top-full z-20 mt-2 max-h-[calc(100vh-6rem)] w-80 overflow-y-auto rounded-2xl border-2 border-[rgba(var(--border),0.28)] bg-[rgb(var(--card))] p-2 shadow-[0_8px_0_rgba(var(--shadow-rgb),0.12),0_20px_44px_rgba(var(--shadow-rgb),0.22)]"
                                                >
                                                    <div className="p-3 border-b dark:border-zinc-800 mb-2">
                                                        <p className="font-bold text-sm truncate">{user.displayName || "User"}</p>
                                                        <p className="text-[10px] text-zinc-500 truncate">{user.email}</p>
                                                        <div className="h-px  my-2">
                                                            <p className="text-sm font-bold  text-yellow-500">
                                                                {userData?.snowyCoins ?? 0} Monkoins
                                                            </p>
                                                        </div>

                                                    </div>

                                                    <Link href="/review" onClick={() => setIsProfileOpen(false)}>
                                                        <button className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-red-50 dark:hover:bg-red-900/20 text-red-600 transition-colors text-sm font-bold">
                                                            <History className="h-4 w-4" />
                                                            {translateUI(language, 'Câu hỏi đã sai', 'Wrong Questions')}
                                                        </button>
                                                    </Link>

                                                    <Link href="/dashboard" onClick={() => setIsProfileOpen(false)}>
                                                        <button className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-sm font-medium">
                                                            <LayoutDashboard className="h-4 w-4" />
                                                            {translateUI(language, 'Tiến độ học tập', 'Learning progress')}
                                                        </button>
                                                    </Link>

                                                    <Link href="/classroom" onClick={() => setIsProfileOpen(false)}>
                                                        <button className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-sm font-medium">
                                                            <BookOpen className="h-4 w-4" />
                                                            {translateUI(language, 'Lớp học', 'Classroom')}
                                                        </button>
                                                    </Link>


                                                    <Link href="/my-courses" onClick={() => setIsProfileOpen(false)}>
                                                        <button className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-sm font-medium">
                                                            <BookOpen className="h-4 w-4" />
                                                            {t.navbar.myCourses}
                                                        </button>
                                                    </Link>

                                                    <Link href="/settings" onClick={() => setIsProfileOpen(false)}>
                                                        <button className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-sm font-medium">
                                                            <Settings className="h-4 w-4" />
                                                            {translateUI(language, 'Cài đặt tài khoản', 'Account settings')}
                                                        </button>
                                                    </Link>

                                                    <MonkoinCodeRedeemer compact />

                                                    <div className="my-2 border-t border-[rgba(var(--border),0.16)] pt-3">
                                                        <ProfilePreferences
                                                            language={language}
                                                            setLanguage={setLanguage}
                                                            theme={theme}
                                                            toggleTheme={toggleTheme}
                                                            themeTemplate={themeTemplate}
                                                            selectThemeTemplate={preset => { void selectThemeTemplate(preset); }}
                                                        />
                                                    </div>

                                                    <button
                                                        onClick={() => { logout(); setIsProfileOpen(false); }}
                                                        className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-sm font-medium text-zinc-500"
                                                    >
                                                        <LogOut className="h-4 w-4" />
                                                        {t.navbar.logout}
                                                    </button>
                                                </motion.div>
                                            </>
                                        )}
                                    </AnimatePresence>
                                </div>
                            ) : (
                                <>
                                    <Button variant="ghost" size="sm" onClick={() => login()} className="hidden lg:flex gap-2">
                                        <LogIn className="h-4 w-4" />
                                        {t.navbar.login}
                                    </Button>
                                    <div className="relative hidden lg:block">
                                        <Button
                                            variant="outline"
                                            size="icon"
                                            onClick={() => setIsProfileOpen(!isProfileOpen)}
                                            aria-label={translateUI(language, "Tùy chọn giao diện", "Appearance preferences")}
                                            aria-expanded={isProfileOpen}
                                            className="h-9 w-9 rounded-full"
                                        >
                                            <Palette className="h-4 w-4 text-[rgb(var(--primary))]" />
                                        </Button>
                                        <AnimatePresence>
                                            {isProfileOpen && (
                                                <>
                                                    <div className="fixed inset-0 z-10" onClick={() => setIsProfileOpen(false)} />
                                                    <motion.div
                                                        initial={{ opacity: 0, y: 8, scale: 0.96 }}
                                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                                        exit={{ opacity: 0, y: 8, scale: 0.96 }}
                                                        className="absolute right-0 top-full z-20 mt-2 w-72 rounded-2xl border-2 border-[rgba(var(--border),0.28)] bg-[rgb(var(--card))] p-3 shadow-[0_8px_0_rgba(var(--shadow-rgb),0.12),0_20px_44px_rgba(var(--shadow-rgb),0.22)]"
                                                    >
                                                        <ProfilePreferences
                                                            language={language}
                                                            setLanguage={setLanguage}
                                                            theme={theme}
                                                            toggleTheme={toggleTheme}
                                                            themeTemplate={themeTemplate}
                                                            selectThemeTemplate={preset => { void selectThemeTemplate(preset); }}
                                                        />
                                                    </motion.div>
                                                </>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                </>
                            )}

                            {/* Mobile Toggle */}
                            <button
                                onClick={() => setIsMenuOpen(!isMenuOpen)}
                                aria-label={isMenuOpen
                                    ? (translateUI(language, "Đóng menu", "Close menu"))
                                    : (translateUI(language, "Mở menu", "Open menu"))}
                                aria-expanded={isMenuOpen}
                                className="flex h-10 w-10 items-center justify-center rounded-full border border-[rgba(var(--border),0.26)] bg-[rgb(var(--card))] text-[rgb(var(--foreground))] shadow-xs transition-colors hover:bg-[rgb(var(--secondary))] lg:hidden"
                            >
                                {isMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
                            </button>

                            {/* Notification for mobile */}
                            <div className="lg:hidden">
                                <NotificationInbox />
                            </div>
                        </div>
                    </div>
                </div>
            </nav>

            {/* Mobile Sidebar/Drawer Overlay */}
            <AnimatePresence>
                {isMenuOpen && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsMenuOpen(false)}
                            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] lg:hidden"
                        />
                        <motion.div
                            initial={{ x: "100%" }}
                            animate={{ x: 0 }}
                            exit={{ x: "100%" }}
                            transition={{ type: "spring", damping: 25, stiffness: 200 }}
                            className="fixed bottom-0 right-0 top-0 z-[80] flex w-[320px] max-w-[88vw] flex-col border-l border-[rgba(var(--border),0.25)] bg-[rgb(var(--card))] shadow-2xl lg:hidden"
                        >
                            <div className="p-6 flex items-center justify-between border-b dark:border-zinc-800">
                                <span className="font-bold text-lg">{translateUI(language, 'Điều hướng', 'Navigation')}</span>
                                <Button variant="ghost" size="icon" onClick={() => setIsMenuOpen(false)}>
                                    <X className="h-5 w-5" />
                                </Button>
                            </div>

                            <div className="flex-1 overflow-y-auto p-4 space-y-6">
                                {/* Navigation Links */}
                                <div className="space-y-1">
                                    {navLinks.map((link) => (
                                        <Link
                                            key={link.name}
                                            href={link.href}
                                            aria-current={isLinkActive(link.href) ? "page" : undefined}
                                            className={`flex items-center gap-3 rounded-xl p-3 transition-colors ${isLinkActive(link.href)
                                                ? "bg-sky-100 font-bold text-sky-800 dark:bg-sky-900/50 dark:text-sky-200"
                                                : "font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                                }`}
                                        >
                                            <link.icon className={`h-5 w-5 ${isLinkActive(link.href) ? "" : "text-sky-500"}`} />
                                            {link.name}
                                        </Link>
                                    ))}
                                    <button
                                        type="button"
                                        onClick={() => setIsFeaturesOpen(open => !open)}
                                        aria-expanded={isFeaturesOpen}
                                        className={`flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors ${
                                            isFeatureActive || isFeaturesOpen
                                                ? "bg-sky-100 font-bold text-sky-800 dark:bg-sky-900/50 dark:text-sky-200"
                                                : "font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                        }`}
                                    >
                                        <Zap className="h-5 w-5 text-sky-500" />
                                        <span className="flex-1">{translateUI(language, "Tính năng", "Features")}</span>
                                        <ChevronDown className={`h-4 w-4 transition-transform ${isFeaturesOpen ? "rotate-180" : ""}`} />
                                    </button>
                                    {isFeaturesOpen && (
                                        <div className="ml-4 space-y-1 border-l border-[rgba(var(--border),0.18)] pl-3">
                                            {featureLinks.map(link => (
                                                <Link
                                                    key={link.href}
                                                    href={link.href}
                                                    onClick={() => {
                                                        setIsFeaturesOpen(false);
                                                        setIsMenuOpen(false);
                                                    }}
                                                    aria-current={isLinkActive(link.href) ? "page" : undefined}
                                                    className={`flex items-center gap-3 rounded-xl p-3 text-sm transition-colors ${
                                                        isLinkActive(link.href)
                                                            ? "bg-sky-100 font-bold text-sky-800 dark:bg-sky-900/50 dark:text-sky-200"
                                                            : "font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                                    }`}
                                                >
                                                    <link.icon className="h-4 w-4 text-sky-500" />
                                                    {link.name}
                                                </Link>
                                            ))}
                                        </div>
                                    )}
                                    {user && (
                                        <>
                                            <Link href="/review" className="flex items-center gap-3 p-3 rounded-xl hover:bg-red-50 dark:hover:bg-red-900/20 text-red-600 transition-colors font-bold">
                                                <History className="h-5 w-5" />
                                                {translateUI(language, 'Câu hỏi đã sai', 'Wrong Questions')}
                                            </Link>
                                            <Link href="/my-courses" className="flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors font-medium">
                                                <BookOpen className="h-5 w-5" />
                                                {t.navbar.myCourses}
                                            </Link>
                                            <Link href="/settings" className="flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors font-medium">
                                                <Settings className="h-5 w-5" />
                                                {translateUI(language, 'Cài đặt tài khoản', 'Account settings')}
                                            </Link>
                                            <MonkoinCodeRedeemer compact />
                                            <Link href="/dashboard" className="flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors font-medium">
                                                <LayoutDashboard className="h-5 w-5" />
                                                {translateUI(language, 'Tiến độ học tập', 'Learning progress')}
                                            </Link>
                                            <Link href="/classroom" className="flex items-center gap-3 p-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors font-medium">
                                                <BookOpen className="h-5 w-5" />
                                                {translateUI(language, 'Lớp học', 'Classroom')}
                                            </Link>
                                        </>
                                    )}
                                </div>

                                <div className="h-[1px] bg-zinc-100 dark:bg-zinc-800" />

                                {/* User Section */}
                                <div className="space-y-4">
                                    {user ? (
                                        <div className="p-4 bg-zinc-50 dark:bg-zinc-800/50 rounded-2xl border dark:border-zinc-800">
                                            <div className="flex items-center gap-3 mb-4">
                                                {user.photoURL ? (
                                                    <img src={user.photoURL} alt="User" className="h-10 w-10 rounded-full" />
                                                ) : (
                                                    <div className="h-10 w-10 rounded-full bg-sky-100 flex items-center justify-center">
                                                        <UserIcon className="h-5 w-5 text-sky-600" />
                                                    </div>
                                                )}
                                                <div className="flex-1 overflow-hidden">
                                                    <p className="font-bold truncate">{user.displayName || "Học viên"}</p>
                                                    <p className="text-xs text-zinc-500 truncate">{user.email}</p>
                                                    <p className="text-sm font-light text-zinc-400">
                                                        {userData?.snowyCoins ?? 0} Monkoins
                                                    </p>                                                </div>
                                            </div>
                                            <div className="mb-4 border-y border-[rgba(var(--border),0.14)] py-4">
                                                <ProfilePreferences
                                                    language={language}
                                                    setLanguage={setLanguage}
                                                    theme={theme}
                                                    toggleTheme={toggleTheme}
                                                    themeTemplate={themeTemplate}
                                                    selectThemeTemplate={preset => { void selectThemeTemplate(preset); }}
                                                />
                                            </div>
                                            <Button variant="destructive" className="w-full gap-2 rounded-xl" onClick={logout}>
                                                <LogOut className="h-4 w-4" /> {t.navbar.logout}
                                            </Button>
                                        </div>
                                    ) : (
                                        <>
                                            <Button className="w-full gap-2 rounded-xl h-12" onClick={() => login()}>
                                                <LogIn className="h-5 w-5" /> {t.navbar.login}
                                            </Button>
                                            <div className="rounded-2xl border border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))] p-4">
                                                <ProfilePreferences
                                                    language={language}
                                                    setLanguage={setLanguage}
                                                    theme={theme}
                                                    toggleTheme={toggleTheme}
                                                    themeTemplate={themeTemplate}
                                                    selectThemeTemplate={preset => { void selectThemeTemplate(preset); }}
                                                />
                                            </div>
                                        </>
                                    )}

                                    <Button className="w-full gap-2 rounded-xl h-12 bg-sky-600" onClick={handleCreateClick}>
                                        <PlusCircle className="h-5 w-5" /> {t.navbar.createQuiz}
                                    </Button>
                                </div>
                            </div>

                            <div className="p-6 text-center text-[10px] text-zinc-400 font-medium tracking-widest uppercase">
                                Monkey Quizzes v1.2.0
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </>
    );
}
