"use client";

import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { translateUI } from "@/i18n/aiTranslation";
import { LustioMascot } from "@/components/character/LustioMascot";

export function SiteFooter() {
    const { language } = useLanguage();
    const { isAdmin } = useAuth();

    const links = [
        { href: "/", label: translateUI(language, "Trang chủ", "Home") },
        { href: "/shop", label: "Monkoins" },
        { href: "/courses", label: translateUI(language, "Khóa học", "Courses") },
        { href: "/community", label: translateUI(language, "Cộng đồng", "Community") },
        { href: "/classroom", label: translateUI(language, "Lớp học", "Classroom") },
        ...(isAdmin
            ? [{ href: "/admin/dashboard", label: translateUI(language, "Quản trị hệ thống", "Admin System") }]
            : []),
    ];

    return (
        <footer className="relative z-10 border-t border-[rgba(var(--border),0.18)] bg-[rgb(var(--card))]/70 backdrop-blur-md">
            <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 px-4 py-8 sm:flex-row sm:px-6">
                <Link href="/" className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border-[1.5px] border-[rgba(var(--border),0.3)] bg-[rgb(var(--secondary))] p-0.5 shadow-[0_2px_0_rgba(var(--shadow-rgb),0.14)]">
                        <LustioMascot className="pixel-art h-full w-full" mood="happy" />
                    </span>
                    <span>
                        <span className="block text-sm font-black text-[rgb(var(--foreground))]">Monkey Quizzes</span>
                        <span className="block text-xs text-[rgb(var(--muted-foreground))]">
                            {translateUI(language, "Học vui mỗi ngày cùng cộng đồng & AI.", "Learn smarter every day with community & AI.")}
                        </span>
                    </span>
                </Link>

                <nav aria-label={translateUI(language, "Liên kết cuối trang", "Footer links")} className="flex flex-wrap justify-center gap-x-5 gap-y-3 text-xs font-bold text-[rgb(var(--muted-foreground))]">
                    {links.map(link => (
                        <Link key={link.href} href={link.href} className="transition-colors hover:text-[rgb(var(--primary))]">
                            {link.label}
                        </Link>
                    ))}
                </nav>
            </div>
        </footer>
    );
}
