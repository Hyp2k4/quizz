"use client";
import { translateUI } from "@/i18n/aiTranslation";

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Zap, LogIn, LogOut, User as UserIcon, Menu, X, PlusCircle, LayoutDashboard, BookOpen, Shield, Sun, Moon, Settings } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { useRouter, usePathname } from "next/navigation";
import { toast } from "sonner";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { NotificationInbox } from "@/components/quiz/NotificationInbox";
import { MonkoinCodeRedeemer } from "@/components/coins/MonkoinCodeRedeemer";
import { ChevronDown, History } from "lucide-react";
import { LustioMascot } from "@/components/character/LustioMascot";
export function Navbar() {
    const { t, language, setLanguage } = useLanguage();
    const { user, userData, login, logout, isAdmin } = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const [theme, setTheme] = useState<'light' | 'dark'>('light');

    useEffect(() => {
        const activeTheme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
        setTheme(activeTheme);
    }, []);

    const toggleTheme = () => {
        const nextTheme = theme === 'light' ? 'dark' : 'light';
        setTheme(nextTheme);
        if (nextTheme === 'dark') {
            document.documentElement.classList.add('dark');
            localStorage.setItem('theme', 'dark');
        } else {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('theme', 'light');
        }
    };

    // Close menu when route changes
    useEffect(() => {
        setIsMenuOpen(false);
    }, [pathname]);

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
        { name: t.navbar.allCourses, href: "/courses", icon: LayoutDashboard },
        { name: t.navbar.features, href: "/#features", icon: Zap },
        { name: t.navbar.community, href: "/community", icon: UserIcon },
    ];

    const isLinkActive = (href: string) => {
        if (href === "/#features") return pathname === "/";
        return pathname === href || pathname.startsWith(`${href}/`);
    };

    if (isAdmin) {
        navLinks.push({ name: t.admin.title, href: "/admin/dashboard", icon: Shield });
    }

    return (
        <>
            <nav aria-label={translateUI(language, "Điều hướng chính", "Main navigation")} className="fixed left-0 right-0 top-0 z-[60] px-3 py-3 md:px-6">
                <div className="glass mx-auto flex h-16 max-w-7xl items-center justify-between rounded-full px-3 shadow-[0_8px_28px_rgba(20,54,86,0.1)] md:px-5">
                    <Link href="/" className="flex items-center gap-2 md:gap-3 shrink-0">
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[rgb(var(--border))] bg-[rgb(var(--secondary))] p-0.5 shadow-[3px_3px_0_rgba(49,55,91,0.16)]">
                            <LustioMascot className="h-full w-full" mood="happy" />
                        </span>
                        <span className="hidden text-lg font-extrabold tracking-tight text-[rgb(var(--foreground))] sm:block md:text-xl">
                            Monkey Quizzes
                        </span>
                    </Link>

                    {/* Desktop Navigation */}
                    <div className="hidden items-center gap-1 rounded-full bg-[rgb(var(--secondary))]/70 p-1 lg:flex">
                        {navLinks.map((link) => (
                            <Link
                                key={link.name}
                                href={link.href}
                                aria-current={isLinkActive(link.href) ? "page" : undefined}
                                className={`rounded-full px-3 py-2 text-sm font-semibold transition-colors ${isLinkActive(link.href)
                                    ? "bg-white text-sky-800 shadow-sm dark:bg-slate-800 dark:text-sky-200"
                                    : "text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]"
                                    }`}
                            >
                                {link.name}
                            </Link>
                        ))}
                    </div>

                    <div className="flex items-center gap-1.5 md:gap-2">
                        {/* Desktop Actions */}
                        <div className="hidden items-center gap-2 lg:flex">
                            <div className="flex items-center rounded-full border border-[rgb(var(--border))] bg-[rgb(var(--card))] p-1">
                                <button
                                    onClick={() => setLanguage('vi')}
                                    className={`rounded-full px-2.5 py-1.5 text-xs font-bold transition-all ${language === 'vi' ? 'bg-sky-100 text-sky-900 dark:bg-sky-900 dark:text-sky-100' : 'text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]'}`}
                                >
                                    VN
                                </button>
                                <button
                                    onClick={() => setLanguage('en')}
                                    className={`rounded-full px-2.5 py-1.5 text-xs font-bold transition-all ${language === 'vi' ? 'text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--foreground))]' : 'bg-sky-100 text-sky-900 dark:bg-sky-900 dark:text-sky-100'}`}
                                >
                                    EN
                                </button>
                            </div>

                            {/* Theme Toggle Desktop */}
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={toggleTheme}
                                className="h-9 w-9 rounded-full border border-[rgb(var(--border))] bg-[rgb(var(--card))] text-[rgb(var(--muted-foreground))] hover:text-[rgb(var(--primary))]"
                                aria-label={translateUI(language, 'Đổi giao diện sáng/tối', 'Toggle light and dark mode')}
                            >
                                <AnimatePresence mode="wait" initial={false}>
                                    {theme === 'dark' ? (
                                        <motion.div
                                            key="moon"
                                            initial={{ rotate: -90, opacity: 0 }}
                                            animate={{ rotate: 0, opacity: 1 }}
                                            exit={{ rotate: 90, opacity: 0 }}
                                            transition={{ duration: 0.2 }}
                                        >
                                            <Moon className="h-5 w-5 text-sky-400" />
                                        </motion.div>
                                    ) : (
                                        <motion.div
                                            key="sun"
                                            initial={{ rotate: -90, opacity: 0 }}
                                            animate={{ rotate: 0, opacity: 1 }}
                                            exit={{ rotate: 90, opacity: 0 }}
                                            transition={{ duration: 0.2 }}
                                        >
                                            <Sun className="h-5 w-5 text-amber-500" />
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </Button>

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
                                <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-[rgb(var(--border))] relative">
                                    <button
                                        onClick={() => setIsProfileOpen(!isProfileOpen)}
                                        className="flex items-center gap-2 p-1 pr-2 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                                    >
                                        {user.photoURL ? (
                                            <img src={user.photoURL} alt="User" className="h-8 w-8 rounded-full border border-[rgb(var(--border))]" />
                                        ) : (
                                            <div className="h-8 w-8 rounded-full bg-sky-100 flex items-center justify-center">
                                                <UserIcon className="h-4 w-4 text-sky-600" />
                                            </div>
                                        )}
                                        <ChevronDown className={`h-4 w-4 text-zinc-400 transition-transform ${isProfileOpen ? 'rotate-180' : ''}`} />
                                    </button>

                                    <AnimatePresence>
                                        {isProfileOpen && (
                                            <>
                                                <div className="fixed inset-0 z-10" onClick={() => setIsProfileOpen(false)} />
                                                <motion.div
                                                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                                    className="absolute right-0 top-full z-20 mt-2 w-64 rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] p-2 shadow-xl"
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
                                <Button variant="ghost" size="sm" onClick={() => login()} className="hidden lg:flex gap-2">
                                    <LogIn className="h-4 w-4" />
                                    {t.navbar.login}
                                </Button>
                            )}

                            {/* Mobile Toggle */}
                            <button
                                onClick={() => setIsMenuOpen(!isMenuOpen)}
                                aria-label={isMenuOpen
                                    ? (translateUI(language, "Đóng menu", "Close menu"))
                                    : (translateUI(language, "Mở menu", "Open menu"))}
                                aria-expanded={isMenuOpen}
                                className="flex h-10 w-10 items-center justify-center rounded-full border border-[rgb(var(--border))] bg-[rgb(var(--card))] text-[rgb(var(--foreground))] shadow-sm transition-colors hover:bg-[rgb(var(--secondary))] lg:hidden"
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
                            className="fixed bottom-0 right-0 top-0 z-[80] flex w-[320px] max-w-[88vw] flex-col border-l border-[rgb(var(--border))] bg-[rgb(var(--card))] shadow-2xl lg:hidden"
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
                                            <Button variant="destructive" className="w-full gap-2 rounded-xl" onClick={logout}>
                                                <LogOut className="h-4 w-4" /> {t.navbar.logout}
                                            </Button>
                                        </div>
                                    ) : (
                                        <Button className="w-full gap-2 rounded-xl h-12" onClick={() => login()}>
                                            <LogIn className="h-5 w-5" /> {t.navbar.login}
                                        </Button>
                                    )}

                                    <Button className="w-full gap-2 rounded-xl h-12 bg-sky-600" onClick={handleCreateClick}>
                                        <PlusCircle className="h-5 w-5" /> {t.navbar.createQuiz}
                                    </Button>

                                    {/* Language Switcher Mobile */}
                                    <div className="flex justify-center gap-2 pt-2">
                                        <button onClick={() => setLanguage('vi')} className={`flex-1 py-2 px-4 rounded-xl border text-sm font-bold ${language === 'vi' ? 'bg-zinc-900 text-white dark:bg-white dark:text-black border-zinc-900' : 'bg-transparent text-zinc-500 border-zinc-200 dark:border-zinc-800'}`}>VN</button>
                                        <button onClick={() => setLanguage('en')} className={`flex-1 py-2 px-4 rounded-xl border text-sm font-bold ${language === 'vi' ? 'bg-transparent text-zinc-500 border-zinc-200 dark:border-zinc-800' : 'bg-zinc-900 text-white dark:bg-white dark:text-black border-zinc-900'}`}>EN</button>
                                    </div>

                                    {/* Night Mode Switcher Mobile */}
                                    <button
                                        onClick={toggleTheme}
                                        className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-sm font-bold border border-zinc-200 dark:border-zinc-800 mt-2"
                                    >
                                        <div className="flex items-center gap-3">
                                            {theme === 'dark' ? <Moon className="h-5 w-5 text-sky-400" /> : <Sun className="h-5 w-5 text-amber-500" />}
                                            <span>{translateUI(language, 'Chế độ tối', 'Night Mode')}</span>
                                        </div>
                                        <div className={`w-10 h-6 flex items-center rounded-full p-1 transition-colors duration-300 ${theme === 'dark' ? 'bg-sky-500 justify-end' : 'bg-zinc-200 justify-start'}`}>
                                            <div className="bg-white w-4 h-4 rounded-full shadow-md" />
                                        </div>
                                    </button>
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
