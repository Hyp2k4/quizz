"use client";

import { useEffect, useMemo, useState } from "react";
import { Bot, Power, Search, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { UserProfile } from "@/services/adminService";

interface GlobalSettings {
    enabled: boolean;
    freeMonthlyLimit: number;
}

interface UserSettings {
    enabled: boolean;
    freeMonthlyLimit: number | null;
}

export function AIChatManager({ users }: { users: UserProfile[] }) {
    const { user } = useAuth();
    const { language } = useLanguage();
    const [globalSettings, setGlobalSettings] = useState<GlobalSettings | null>(null);
    const [globalLimit, setGlobalLimit] = useState("10");
    const [bulkLimit, setBulkLimit] = useState("10");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [userSettings, setUserSettings] = useState<Record<string, UserSettings>>({});
    const [search, setSearch] = useState("");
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
                const settings = await response.json() as GlobalSettings;
                setGlobalSettings(settings);
                setGlobalLimit(String(settings.freeMonthlyLimit));
            } catch (error) {
                console.error("Could not load AI settings:", error);
            }
        })();
    }, [user]);

    useEffect(() => {
        if (!user || users.length === 0) return;
        void (async () => {
            const idToken = await user.getIdToken();
            const entries = await Promise.all(users.map(async item => {
                const response = await fetch(`/api/admin/ai-chat?uid=${encodeURIComponent(item.uid)}`, {
                    headers: { Authorization: `Bearer ${idToken}` },
                    cache: "no-store",
                });
                if (!response.ok) return [item.uid, null] as const;
                return [item.uid, await response.json() as UserSettings] as const;
            }));
            setUserSettings(Object.fromEntries(entries.filter((entry): entry is readonly [string, UserSettings] => entry[1] !== null)));
        })();
    }, [users, user]);

    const filteredUsers = useMemo(() => {
        const query = search.trim().toLowerCase();
        if (!query) return users;
        return users.filter(item =>
            item.displayName.toLowerCase().includes(query)
            || item.email.toLowerCase().includes(query)
        );
    }, [users, search]);

    const updateGlobal = async (enabled = globalSettings?.enabled, limit = Number(globalLimit)) => {
        if (!user || !globalSettings || enabled === undefined) return;
        if (!Number.isSafeInteger(limit) || limit < 0 || limit > 10000) {
            toast.error(language === "vi" ? "Hạn mức phải từ 0 đến 10000." : "Limit must be between 0 and 10000.");
            return;
        }
        setSaving(true);
        try {
            const idToken = await user.getIdToken();
            const response = await fetch("/api/admin/ai-chat", {
                method: "PUT",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
                body: JSON.stringify({ enabled, freeMonthlyLimit: limit }),
            });
            if (!response.ok) throw new Error("AI_CHAT_SETTINGS_UPDATE_FAILED");
            const settings = await response.json() as GlobalSettings;
            setGlobalSettings(settings);
            setGlobalLimit(String(settings.freeMonthlyLimit));
            toast.success(language === "vi" ? "Đã cập nhật cấu hình chung." : "Global settings updated.");
        } catch (error) {
            console.error(error);
        } finally {
            setSaving(false);
        }
    };

    const saveUsers = async (uids: string[], limit: number, enabled = true) => {
        if (!user || uids.length === 0) return;
        const eligibleIds = uids.filter(uid => {
            const target = users.find(item => item.uid === uid);
            return target?.role === "user";
        });
        if (eligibleIds.length === 0) {
            toast.error(language === "vi"
                ? "VIP, SVIP và Admin không sử dụng hạn mức AI cá nhân."
                : "VIP, SVIP and Admin do not use personal AI limits.");
            return;
        }
        if (!Number.isSafeInteger(limit) || limit < 0 || limit > 10000) {
            toast.error(language === "vi" ? "Hạn mức phải từ 0 đến 10000." : "Limit must be between 0 and 10000.");
            return;
        }
        setSaving(true);
        try {
            const idToken = await user.getIdToken();
            const response = await fetch("/api/admin/ai-chat", {
                method: "PUT",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
                body: JSON.stringify({ uids: eligibleIds, enabled, freeMonthlyLimit: limit }),
            });
            if (!response.ok) throw new Error("AI_CHAT_USERS_UPDATE_FAILED");
            setUserSettings(current => {
                const next = { ...current };
                eligibleIds.forEach(uid => { next[uid] = { enabled, freeMonthlyLimit: limit }; });
                return next;
            });
            toast.success(language === "vi"
                ? `Đã đồng bộ số lượt cho ${uids.length} người.`
                : `Synced the limit for ${uids.length} users.`);
        } catch (error) {
            console.error(error);
        } finally {
            setSaving(false);
        }
    };

    const toggleUser = async (uid: string) => {
        const target = users.find(item => item.uid === uid);
        if (target?.role === "vip") {
            toast.error(language === "vi" ? "VIP chỉ dùng chatbot nghe nhạc." : "VIP accounts can only use the music chatbot.");
            return;
        }
        if (target?.role === "svip" || target?.role === "admin") {
            toast.error(language === "vi" ? "SVIP và Admin sử dụng AI không giới hạn." : "SVIP and Admin have unlimited AI.");
            return;
        }
        const current = userSettings[uid] || { enabled: true, freeMonthlyLimit: null };
        await saveUsers([uid], current.freeMonthlyLimit ?? (globalSettings?.freeMonthlyLimit ?? 10), !current.enabled);
    };

    const toggleAllFiltered = () => {
        const ids = filteredUsers.map(item => item.uid);
        setSelected(current => {
            const next = new Set(current);
            const allSelected = ids.length > 0 && ids.every(uid => next.has(uid));
            ids.forEach(uid => allSelected ? next.delete(uid) : next.add(uid));
            return next;
        });
    };

    return (
        <section className="space-y-6">
            <Card title={language === "vi" ? "Cấu hình AI toàn hệ thống" : "System-wide AI settings"}>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                    <div>
                        <p className="text-sm text-zinc-600 dark:text-zinc-400">
                            {globalSettings?.enabled
                                ? (language === "vi" ? "AI đang bật." : "AI is enabled.")
                                : (language === "vi" ? "AI đang vô hiệu hoá." : "AI is disabled.")}
                        </p>
                        <p className="mt-1 text-xs text-zinc-500">
                            {language === "vi" ? "Mức chung áp dụng cho người chưa có cài đặt riêng." : "Global limit applies to users without a personal override."}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-end gap-3">
                        <label className="text-sm font-bold">
                            {language === "vi" ? "Lượt miễn phí/tháng" : "Free questions/month"}
                            <Input type="number" min={0} max={10000} value={globalLimit} onChange={event => setGlobalLimit(event.target.value)} className="mt-1 w-28" />
                        </label>
                        <Button variant="outline" disabled={saving} onClick={() => void updateGlobal()}>
                            {language === "vi" ? "Lưu mức chung" : "Save global limit"}
                        </Button>
                        <Button
                            variant={globalSettings?.enabled ? "destructive" : "primary"}
                            disabled={saving || !globalSettings}
                            onClick={() => void updateGlobal(!globalSettings?.enabled, Number(globalLimit))}
                            className="gap-2"
                        >
                            <Power className="h-4 w-4" />
                            {globalSettings?.enabled
                                ? (language === "vi" ? "Vô hiệu hoá AI" : "Disable AI")
                                : (language === "vi" ? "Bật AI" : "Enable AI")}
                        </Button>
                    </div>
                </div>
            </Card>

            <Card title={language === "vi" ? "Hạn mức theo từng người" : "Per-user limits"}>
                <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="relative w-full lg:w-96">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                        <input
                            value={search}
                            onChange={event => setSearch(event.target.value)}
                            placeholder={language === "vi" ? "Tìm theo tên hoặc email..." : "Search name or email..."}
                            className="w-full rounded-xl border border-[rgb(var(--border))] bg-white py-2.5 pl-10 pr-3 text-sm dark:bg-zinc-900"
                        />
                    </div>
                    <div className="flex flex-wrap items-end gap-2">
                        <Button size="sm" variant="outline" onClick={toggleAllFiltered}>
                            <Users className="mr-2 h-4 w-4" />
                            {language === "vi" ? "Chọn tất cả kết quả" : "Select all results"}
                        </Button>
                        <label className="text-xs font-bold">
                            {language === "vi" ? "Số lượt đồng bộ" : "Synced limit"}
                            <Input type="number" min={0} max={10000} value={bulkLimit} onChange={event => setBulkLimit(event.target.value)} className="ml-2 h-9 w-24" />
                        </label>
                        <Button size="sm" disabled={saving || selected.size === 0} onClick={() => void saveUsers([...selected], Number(bulkLimit), true)}>
                            {language === "vi" ? `Cho ${selected.size} người` : `Apply to ${selected.size}`}
                        </Button>
                        <Button size="sm" variant="outline" disabled={saving} onClick={() => void saveUsers(users.map(item => item.uid), Number(bulkLimit), true)}>
                            {language === "vi" ? "Cho toàn bộ" : "Apply to everyone"}
                        </Button>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="border-b border-[rgb(var(--border))] text-xs font-black uppercase text-zinc-500">
                            <tr>
                                <th className="w-12 px-3 py-3">
                                    <input type="checkbox" checked={filteredUsers.length > 0 && filteredUsers.every(item => selected.has(item.uid))} onChange={toggleAllFiltered} />
                                </th>
                                <th className="px-3 py-3">{language === "vi" ? "Người dùng" : "User"}</th>
                                <th className="px-3 py-3">{language === "vi" ? "Trạng thái" : "Status"}</th>
                                <th className="px-3 py-3">{language === "vi" ? "Lượt/tháng" : "Questions/month"}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[rgb(var(--border))]">
                            {filteredUsers.map(item => {
                                const settings = userSettings[item.uid];
                                const enabled = settings?.enabled ?? true;
                                const customLimit = settings?.freeMonthlyLimit;
                                return (
                                    <tr key={item.uid}>
                                        <td className="px-3 py-4">
                                            <input
                                                type="checkbox"
                                                checked={selected.has(item.uid)}
                                                onChange={() => setSelected(current => {
                                                    const next = new Set(current);
                                                    if (next.has(item.uid)) {
                                                        next.delete(item.uid);
                                                    } else {
                                                        next.add(item.uid);
                                                    }
                                                    return next;
                                                })}
                                            />
                                        </td>
                                        <td className="px-3 py-4">
                                            <div className="font-bold">{item.displayName || "Anonymous"}</div>
                                            <div className="text-xs text-zinc-500">{item.email}</div>
                                        </td>
                                        <td className="px-3 py-4">
                                            {item.role === "vip" ? (
                                                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-700">VIP · Music only</span>
                                            ) : item.role === "svip" || item.role === "admin" ? (
                                                <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-black text-violet-700">Unlimited AI</span>
                                            ) : (
                                                <Button size="sm" variant={enabled ? "outline" : "destructive"} disabled={saving} onClick={() => void toggleUser(item.uid)}>
                                                    {enabled
                                                        ? (language === "vi" ? "AI bật" : "AI enabled")
                                                        : (language === "vi" ? "AI tắt" : "AI disabled")}
                                                </Button>
                                            )}
                                        </td>
                                        <td className="px-3 py-4 text-sm">
                                            {item.role === "vip"
                                                ? (language === "vi" ? "Không dùng AI" : "No AI chat")
                                                : item.role === "svip" || item.role === "admin"
                                                    ? (language === "vi" ? "Vĩnh viễn" : "Unlimited")
                                                    : customLimit === null || customLimit === undefined
                                                ? (language === "vi" ? `Theo chung (${globalSettings?.freeMonthlyLimit ?? 10})` : `Global (${globalSettings?.freeMonthlyLimit ?? 10})`)
                                                : customLimit}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </Card>
        </section>
    );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div className="rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] p-5">
            <h2 className="mb-4 flex items-center gap-2 font-black">
                <Bot className="h-5 w-5 text-violet-600" />
                {title}
            </h2>
            {children}
        </div>
    );
}
