"use client";

import { useEffect, useState } from "react";
import { Bot, Power } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";

interface AIChatSettings {
    enabled: boolean;
    freeMonthlyLimit: number;
}

export function AIChatModeControl() {
    const { user } = useAuth();
    const { language } = useLanguage();
    const [settings, setSettings] = useState<AIChatSettings | null>(null);
    const [limit, setLimit] = useState("10");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!user) return;
        void (async () => {
            try {
                const idToken = await user.getIdToken();
                const response = await fetch("/api/admin/ai-chat", {
                    headers: { Authorization: `Bearer ${idToken}` },
                    cache: "no-store",
                });
                if (!response.ok) throw new Error("AI_CHAT_SETTINGS_LOAD_FAILED");
                const result = await response.json() as AIChatSettings;
                setSettings(result);
                setLimit(String(result.freeMonthlyLimit));
            } catch (error) {
                console.error("Could not load AI chat settings:", error);
                toast.error(language === "vi"
                    ? "Không thể tải cấu hình AI."
                    : "Could not load AI settings.");
            }
        })();
    }, [user, language]);

    const save = async (nextEnabled = settings?.enabled, nextLimit = limit) => {
        if (!user || settings === null || nextEnabled === undefined) return;
        const parsedLimit = Number(nextLimit);
        if (!Number.isSafeInteger(parsedLimit) || parsedLimit < 0 || parsedLimit > 10000) {
            toast.error(language === "vi"
                ? "Hạn mức phải là số nguyên từ 0 đến 10000."
                : "The limit must be an integer from 0 to 10000.");
            return;
        }

        setSaving(true);
        try {
            const idToken = await user.getIdToken();
            const response = await fetch("/api/admin/ai-chat", {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${idToken}`,
                },
                body: JSON.stringify({
                    enabled: nextEnabled,
                    freeMonthlyLimit: parsedLimit,
                }),
            });
            if (!response.ok) throw new Error("AI_CHAT_SETTINGS_UPDATE_FAILED");
            const result = await response.json() as AIChatSettings;
            setSettings(result);
            setLimit(String(result.freeMonthlyLimit));
            toast.success(language === "vi"
                ? "Đã cập nhật cấu hình AI."
                : "AI settings updated.");
        } catch (error) {
            console.error("Could not update AI chat settings:", error);
            toast.error(language === "vi"
                ? "Không thể cập nhật cấu hình AI."
                : "Could not update AI settings.");
        } finally {
            setSaving(false);
        }
    };

    const toggleEnabled = () => {
        if (!settings) return;
        void save(!settings.enabled);
    };

    return (
        <section className="mb-8 rounded-2xl border border-violet-200 bg-violet-50 p-5 dark:border-violet-900 dark:bg-violet-950/20">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div>
                    <h2 className="flex items-center gap-2 font-bold text-zinc-900 dark:text-zinc-100">
                        <Bot className="h-5 w-5 text-violet-600" />
                        {language === "vi" ? "Cấu hình chat AI" : "AI chat settings"}
                    </h2>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                        {settings === null
                            ? (language === "vi" ? "Đang tải cấu hình..." : "Loading settings...")
                            : settings.enabled
                                ? (language === "vi"
                                    ? `AI đang bật — mỗi người dùng có ${settings.freeMonthlyLimit} lượt miễn phí/tháng.`
                                    : `AI is on — each user gets ${settings.freeMonthlyLimit} free questions/month.`)
                                : (language === "vi"
                                    ? "AI đang tắt — người dùng không thể gửi câu hỏi."
                                    : "AI is off — users cannot send questions.")}
                    </p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <label className="flex items-center gap-2 text-sm font-bold">
                        <span className="whitespace-nowrap">
                            {language === "vi" ? "Lượt miễn phí/tháng" : "Free/month"}
                        </span>
                        <Input
                            type="number"
                            min={0}
                            max={10000}
                            value={limit}
                            onChange={event => setLimit(event.target.value)}
                            className="w-24"
                            disabled={saving || settings === null}
                        />
                    </label>
                    <Button
                        variant="outline"
                        disabled={saving || settings === null}
                        onClick={() => void save()}
                    >
                        {language === "vi" ? "Lưu hạn mức" : "Save limit"}
                    </Button>
                    <Button
                        variant={settings?.enabled ? "destructive" : "primary"}
                        disabled={saving || settings === null}
                        onClick={toggleEnabled}
                        className="gap-2"
                    >
                        <Power className="h-4 w-4" />
                        {saving
                            ? (language === "vi" ? "Đang cập nhật..." : "Updating...")
                            : settings?.enabled
                                ? (language === "vi" ? "Vô hiệu hoá AI" : "Disable AI")
                                : (language === "vi" ? "Bật lại AI" : "Enable AI")}
                    </Button>
                </div>
            </div>
        </section>
    );
}
