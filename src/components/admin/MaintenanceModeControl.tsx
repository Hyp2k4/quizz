"use client";

import { useEffect, useState } from "react";
import { Power } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { useLanguage } from "@/contexts/LanguageContext";
import { setMaintenanceMode, subscribeToMaintenanceMode } from "@/services/maintenanceService";

export function MaintenanceModeControl() {
    const { language } = useLanguage();
    const [enabled, setEnabled] = useState<boolean | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => subscribeToMaintenanceMode(
        setEnabled,
        error => {
            console.error("Could not load maintenance mode:", error);
            toast.error(language === "vi"
                ? "Không thể tải trạng thái bảo trì."
                : "Could not load maintenance status.");
        }
    ), [language]);

    const handleToggle = async () => {
        if (enabled === null) return;

        setSaving(true);
        try {
            await setMaintenanceMode(!enabled);
            toast.success(language === "vi"
                ? (!enabled ? "Đã bật chế độ bảo trì." : "Đã tắt chế độ bảo trì.")
                : (!enabled ? "Maintenance mode enabled." : "Maintenance mode disabled."));
        } catch (error) {
            console.error("Could not update maintenance mode:", error);
            toast.error(language === "vi"
                ? "Không thể cập nhật chế độ bảo trì."
                : "Could not update maintenance mode.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className="mb-8 flex flex-col gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-900 dark:bg-amber-950/20 sm:flex-row sm:items-center sm:justify-between">
            <div>
                <h2 className="font-bold text-zinc-900 dark:text-zinc-100">
                    {language === "vi" ? "Chế độ bảo trì" : "Maintenance mode"}
                </h2>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    {enabled === null
                        ? (language === "vi" ? "Đang tải trạng thái..." : "Loading status...")
                        : enabled
                            ? (language === "vi"
                                ? "Đang bật — tài khoản không phải admin sẽ thấy trang bảo trì."
                                : "On — non-admin accounts see the maintenance page.")
                            : (language === "vi"
                                ? "Đang tắt — website hoạt động bình thường."
                                : "Off — the website is available normally.")}
                </p>
            </div>
            <Button
                variant={enabled ? "destructive" : "primary"}
                disabled={enabled === null || saving}
                onClick={handleToggle}
                className="shrink-0 gap-2"
            >
                <Power className="h-4 w-4" />
                {saving
                    ? (language === "vi" ? "Đang cập nhật..." : "Updating...")
                    : enabled
                        ? (language === "vi" ? "Tắt bảo trì" : "Disable maintenance")
                        : (language === "vi" ? "Bật bảo trì" : "Enable maintenance")}
            </Button>
        </section>
    );
}
