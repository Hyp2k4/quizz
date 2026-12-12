"use client";

import { LogIn, TimerReset } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/Button";

export function SessionTimeoutGate() {
    const { sessionExpired, login } = useAuth();

    if (!sessionExpired) return null;

    const handleLogin = async () => {
        await login();
    };

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-[32px] border border-[rgb(var(--border))] bg-white p-8 text-center shadow-2xl dark:bg-zinc-900">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-950/40">
                    <TimerReset className="h-8 w-8" />
                </div>
                <h2 className="mt-5 text-2xl font-black">Phiên đăng nhập đã hết hạn</h2>
                <p className="mt-2 text-sm leading-6 text-[rgb(var(--muted-foreground))]">
                    Vì đã duy trì đăng nhập quá 12 giờ, tài khoản đã được tự động đăng xuất. Vui lòng đăng nhập lại để tiếp tục.
                </p>
                <Button onClick={handleLogin} className="mt-6 h-12 w-full gap-2 rounded-2xl">
                    <LogIn className="h-4 w-4" />
                    Đăng nhập lại
                </Button>
            </div>
        </div>
    );
}
