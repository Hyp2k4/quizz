"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";

interface AIChatUserSettings {
    enabled: boolean;
    freeMonthlyLimit: number | null;
}

export function AIChatUserControl({ uid }: { uid: string }) {
    const { user } = useAuth();
    const { language } = useLanguage();
    const [settings, setSettings] = useState<AIChatUserSettings | null>(null);
    const [limit, setLimit] = useState("");
    const [inherited, setInherited] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!user) return;
        void (async () => {
            try {
                const idToken = await user.getIdToken();
                const response = await fetch(`/api/admin/ai-chat?uid=${encodeURIComponent(uid)}`, {
                    headers: { Authorization: `Bearer ${idToken}` },
                    cache: "no-store",
                });
                if (!response.ok) throw new Error("AI_CHAT_USER_SETTINGS_LOAD_FAILED");
                const result = await response.json() as AIChatUserSettings;
                setSettings(result);
                setInherited(result.freeMonthlyLimit === null);
                setLimit(result.freeMonthlyLimit === null ? "10" : String(result.freeMonthlyLimit));
            } catch (error) {
                console.error("Could not load per-user AI settings:", error);
            }
        })();
    }, [uid, user]);

    const save = async (enabled = settings?.enabled ?? true, nextLimit: number | null = inherited ? null : Number(limit)) => {
        if (!user) return;
        if (nextLimit !== null && (!Number.isSafeInteger(nextLimit) || nextLimit < 0 || nextLimit > 10000)) {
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
                body: JSON.stringify({ uid, enabled, freeMonthlyLimit: nextLimit }),
            });
            if (!response.ok) throw new Error("AI_CHAT_USER_SETTINGS_UPDATE_FAILED");
            const result = await response.json() as AIChatUserSettings;
            setSettings(result);
            setInherited(result.freeMonthlyLimit === null);
            setLimit(result.freeMonthlyLimit === null ? "10" : String(result.freeMonthlyLimit));
        } catch (error) {
            console.error("Could not update per-user AI settings:", error);
            toast.error(language === "vi"
                ? "Không thể cập nhật AI cho người dùng."
                : "Could not update AI settings for this user.");
        } finally {
            setSaving(false);
        }
    };

    if (!settings) return <span className="text-xs text-zinc-400">...</span>;

    return (
        <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
                size="sm"
                variant={settings.enabled ? "outline" : "destructive"}
                disabled={saving}
                onClick={() => void save(!settings.enabled)}
            >
                {settings.enabled
                    ? (language === "vi" ? "Tắt AI" : "Disable AI")
                    : (language === "vi" ? "Bật AI" : "Enable AI")}
            </Button>
            <label className="flex items-center gap-2 text-xs">
                <input
                    type="checkbox"
                    checked={inherited}
                    disabled={saving}
                    onChange={event => {
                        setInherited(event.target.checked);
                        if (event.target.checked) void save(settings.enabled, null);
                    }}
                />
                {language === "vi" ? "Theo chung" : "Use global"}
            </label>
            {!inherited && (
                <>
                    <Input
                        type="number"
                        min={0}
                        max={10000}
                        value={limit}
                        onChange={event => setLimit(event.target.value)}
                        disabled={saving}
                        className="h-8 w-20"
                    />
                    <Button
                        size="sm"
                        disabled={saving}
                        onClick={() => void save(settings.enabled, Number(limit))}
                    >
                        {language === "vi" ? "Lưu" : "Save"}
                    </Button>
                </>
            )}
        </div>
    );
}
