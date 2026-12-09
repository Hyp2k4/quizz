"use client";

import { useEffect, type ReactNode, useState } from "react";
import { usePathname } from "next/navigation";
import { Wrench } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { subscribeToMaintenanceMode } from "@/services/maintenanceService";
import { Button } from "@/components/ui/Button";

export function MaintenanceGate({ children }: { children: ReactNode }) {
    const { user, isAdmin, loading: authLoading, login } = useAuth();
    const { language } = useLanguage();
    const pathname = usePathname();
    const [enabled, setEnabled] = useState<boolean | null>(null);
    const [loadError, setLoadError] = useState(false);

    useEffect(() => subscribeToMaintenanceMode(
        maintenanceEnabled => {
            setEnabled(maintenanceEnabled);
            setLoadError(false);
        },
        error => {
            console.error("Could not check maintenance mode:", error);
            setLoadError(true);
        }
    ), []);

    if (isAdmin || pathname === "/admin/login") return children;

    if (authLoading || (enabled === null && !loadError)) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-[rgb(var(--background))]">
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-sky-600 border-t-transparent" />
            </main>
        );
    }

    if (loadError || enabled) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-[rgb(var(--background))] px-6 py-16">
                <section className="w-full max-w-xl rounded-3xl border border-zinc-200 bg-white p-10 text-center shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
                    <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                        <Wrench className="h-8 w-8" />
                    </div>
                    <h1 className="mb-3 text-3xl font-black text-zinc-900 dark:text-zinc-50">
                        {loadError
                            ? (language === "vi" ? "Không thể kiểm tra trạng thái hệ thống" : "Unable to check system status")
                            : (language === "vi" ? "Website đang bảo trì" : "Website under maintenance")}
                    </h1>
                    <p className="text-zinc-600 dark:text-zinc-400">
                        {loadError
                            ? (language === "vi"
                                ? "Vui lòng thử tải lại trang sau ít phút."
                                : "Please try refreshing the page in a few minutes.")
                            : (language === "vi"
                                ? "Chúng tôi đang cập nhật website. Vui lòng đợi một chút rồi quay lại nhé!"
                                : "We’re updating the website. Please wait a little while and check back soon!")}
                    </p>
                    {!loadError && enabled && !user && (
                        <Button onClick={() => void login()} className="mt-6">
                            {language === "vi" ? "Đăng nhập" : "Sign in"}
                        </Button>
                    )}
                </section>
            </main>
        );
    }

    return children;
}
