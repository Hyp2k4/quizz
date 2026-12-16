"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, LayoutDashboard, MessageCircle, Shield, Sun, Moon } from "lucide-react";
import { LustioMascot } from "@/components/character/LustioMascot";
import { useLanguage } from "@/contexts/LanguageContext";
import { translateUI } from "@/i18n/aiTranslation";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const { language } = useLanguage();

    if (pathname === "/admin/login") {
        return <>{children}</>;
    }

    const toggleDarkMode = () => {
        const root = document.documentElement;
        const isDark = root.classList.toggle("dark");
        localStorage.setItem("theme", isDark ? "dark" : "light");
    };

    return (
        <div className="min-h-screen bg-[rgb(var(--background))]">
            <header className="sticky top-0 z-50 border-b-2 border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))]/90 backdrop-blur-md">
                <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
                    <div className="flex items-center gap-3">
                        <Link href="/admin/dashboard" className="flex items-center gap-2.5">
                            <span className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[rgba(var(--border),0.36)] bg-[rgb(var(--secondary))] p-0.5 shadow-[0_3px_0_rgba(var(--shadow-rgb),0.18)]">
                                <LustioMascot className="pixel-art h-full w-full" mood="happy" />
                            </span>
                            <div>
                                <div className="flex items-center gap-1.5">
                                    <span className="text-base font-black tracking-tight text-[rgb(var(--foreground))]">
                                        Monkey Quizzes
                                    </span>
                                    <span className="arcade-badge bg-red-500/15 px-2 py-0.5 text-[10px] uppercase text-red-600 dark:text-red-300">
                                        <Shield className="h-3 w-3" /> Admin
                                    </span>
                                </div>
                                <p className="hidden text-[11px] font-semibold text-[rgb(var(--muted-foreground))] sm:block">
                                    {translateUI(language, "Không gian quản trị tách biệt", "Dedicated Admin Workspace")}
                                </p>
                            </div>
                        </Link>
                    </div>

                    <div className="flex items-center gap-2">
                        <Link
                            href="/admin/dashboard"
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                                pathname?.startsWith("/admin/dashboard")
                                    ? "bg-[rgb(var(--primary))] text-[rgb(var(--primary-foreground))] shadow-[0_3px_0_rgba(var(--shadow-rgb),0.2)]"
                                    : "text-[rgb(var(--muted-foreground))] hover:bg-[rgb(var(--muted))]/50"
                            }`}
                        >
                            <LayoutDashboard className="h-4 w-4" />
                            <span className="hidden sm:inline">Dashboard</span>
                        </Link>
                        <Link
                            href="/admin/chat"
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                                pathname?.startsWith("/admin/chat")
                                    ? "bg-[rgb(var(--primary))] text-[rgb(var(--primary-foreground))] shadow-[0_3px_0_rgba(var(--shadow-rgb),0.2)]"
                                    : "text-[rgb(var(--muted-foreground))] hover:bg-[rgb(var(--muted))]/50"
                            }`}
                        >
                            <MessageCircle className="h-4 w-4" />
                            <span className="hidden sm:inline">{translateUI(language, "Hỗ trợ Chat", "Support Chat")}</span>
                        </Link>
                        <button
                            type="button"
                            onClick={toggleDarkMode}
                            aria-label="Toggle theme"
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[rgba(var(--border),0.2)] bg-[rgb(var(--muted))]/35 text-[rgb(var(--foreground))] transition hover:bg-[rgb(var(--muted))]/65"
                        >
                            <Sun className="h-4 w-4 dark:hidden" />
                            <Moon className="hidden h-4 w-4 dark:block" />
                        </button>
                        <Link
                            href="/"
                            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[rgba(var(--border),0.25)] bg-[rgb(var(--background))] px-3 py-1.5 text-xs font-bold text-[rgb(var(--foreground))] transition hover:-translate-y-0.5"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">{translateUI(language, "Về trang học", "Back to App")}</span>
                        </Link>
                    </div>
                </div>
            </header>
            {children}
        </div>
    );
}
