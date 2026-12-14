"use client";

import { useEffect, useState } from "react";
import { Crown, Save } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import {
    DEFAULT_MEMBERSHIP_PACKAGES,
    DEFAULT_MONKOINS_PER_1000_VND,
    type MembershipPackage,
} from "@/lib/membershipPackages";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import type { UserProfile } from "@/services/adminService";
import { getMonkoinPaymentStatsForAdmin, type MonkoinPaymentRevenueStats } from "@/services/monkoinService";

export function MembershipPackageManager({ users }: { users: UserProfile[] }) {
    const { user } = useAuth();
    const [packages, setPackages] = useState<(MembershipPackage & { active: boolean })[]>(
        DEFAULT_MEMBERSHIP_PACKAGES.map(item => ({ ...item, active: true }))
    );
    const [saving, setSaving] = useState(false);
    const [monkoinsPer1000Vnd, setMonkoinsPer1000Vnd] = useState(DEFAULT_MONKOINS_PER_1000_VND);
    const [paymentStats, setPaymentStats] = useState<MonkoinPaymentRevenueStats | null>(null);

    useEffect(() => {
        if (!user) return;
        void user.getIdToken().then(token => fetch("/api/membership-packages", {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
        }))
            .then(response => response?.json())
            .then(result => {
                if (Array.isArray(result.packages)) setPackages(result.packages.map((item: MembershipPackage & { active?: boolean }) => ({ ...item, active: item.active !== false })));
                if (typeof result.monkoinsPer1000Vnd === "number") setMonkoinsPer1000Vnd(result.monkoinsPer1000Vnd);
            })
            .catch(error => console.error("Could not load membership package settings:", error));
        void getMonkoinPaymentStatsForAdmin()
            .then(result => setPaymentStats(result.summary))
            .catch(error => console.error("Could not load membership payment statistics:", error));
    }, [user]);

    const save = async () => {
        if (!user) return;
        setSaving(true);
        try {
            const token = await user.getIdToken();
            const response = await fetch("/api/membership-packages", {
                method: "PUT",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    packages: Object.fromEntries(packages.map(item => [item.id, { price: item.price, active: item.active }])),
                    monkoinsPer1000Vnd,
                }),
            });
            const result = await response.json();
            if (!response.ok || !result.success) throw new Error(result.error || "SAVE_FAILED");
            toast.success("Đã lưu giá và tỷ lệ quy đổi Monkoins.");
        } catch (error) {
            console.error("Could not save membership package settings:", error);
            toast.error("Không thể lưu cấu hình gói.");
        } finally {
            setSaving(false);
        }
    };

    const membershipRevenue = (paymentStats?.vip.revenue || 0) + (paymentStats?.svip.revenue || 0);
    const approvedMembershipCount = (paymentStats?.vip.count || 0) + (paymentStats?.svip.count || 0);
    const activeMembers = users.filter(item => {
        if (item.role !== "vip" && item.role !== "svip" && item.role !== "admin") return false;
        if (item.role === "admin" && !item.membershipTier) return false;
        if (!item.membershipExpiresAt) return true;
        const expiry = item.membershipExpiresAt?.toDate
            ? item.membershipExpiresAt.toDate()
            : new Date(item.membershipExpiresAt);
        return Number.isFinite(expiry.getTime()) && expiry.getTime() > Date.now();
    });

    return (
        <div className="space-y-5">
            <div className="grid gap-4 md:grid-cols-3">
                <Card><CardContent className="p-5"><p className="text-xs font-black uppercase text-[rgb(var(--muted-foreground))]">Doanh thu VIP/SVIP</p><p className="mt-2 text-3xl font-black text-violet-600">{membershipRevenue.toLocaleString("vi-VN")}đ</p></CardContent></Card>
                <Card><CardContent className="p-5"><p className="text-xs font-black uppercase text-[rgb(var(--muted-foreground))]">Giao dịch đã duyệt</p><p className="mt-2 text-3xl font-black text-emerald-600">{approvedMembershipCount}</p></CardContent></Card>
                <Card><CardContent className="p-5"><p className="text-xs font-black uppercase text-[rgb(var(--muted-foreground))]">Đang dùng gói</p><p className="mt-2 text-3xl font-black text-sky-600">{activeMembers.length}</p></CardContent></Card>
            </div>

            <Card>
                <CardContent className="p-5 sm:p-7">
                    <header className="mb-4">
                        <h2 className="text-xl font-black">Người đang sử dụng VIP/SVIP</h2>
                        <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">Danh sách thành viên còn hiệu lực theo thời gian gia hạn.</p>
                    </header>
                    {activeMembers.length === 0 ? (
                        <p className="rounded-2xl bg-[rgb(var(--muted))]/30 p-5 text-sm text-[rgb(var(--muted-foreground))]">Chưa có thành viên VIP/SVIP đang hoạt động.</p>
                    ) : (
                        <div className="space-y-2">
                            {activeMembers.map(member => {
                                const expiry = member.membershipExpiresAt?.toDate
                                    ? member.membershipExpiresAt.toDate()
                                    : member.membershipExpiresAt
                                        ? new Date(member.membershipExpiresAt)
                                        : null;
                                const remainingDays = expiry
                                    ? Math.max(0, Math.ceil((expiry.getTime() - Date.now()) / 86400000))
                                    : null;
                                return (
                                    <div key={member.uid} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[rgba(var(--border),0.18)] px-4 py-3">
                                        <div className="min-w-0">
                                            <p className="font-bold">{member.displayName || member.email || member.uid}</p>
                                            <p className="truncate text-xs text-[rgb(var(--muted-foreground))]">{member.email}</p>
                                        </div>
                                        <div className="flex items-center gap-2 text-right">
                                            <span className={`rounded-full px-3 py-1 text-xs font-black ${(member.membershipTier || member.role) === "svip" ? "bg-violet-100 text-violet-700" : "bg-amber-100 text-amber-700"}`}>
                                                {member.role === "admin" ? `ADMIN · ${(member.membershipTier || "VIP").toUpperCase()}` : member.role.toUpperCase()}
                                            </span>
                                            <span className="text-sm font-bold">{remainingDays === null ? "Không giới hạn" : `Còn ${remainingDays} ngày`}</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>

        <Card>
            <CardContent className="p-5 sm:p-7">
                <header className="mb-6 flex items-start gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                        <Crown className="h-5 w-5" />
                    </div>
                    <div>
                        <h2 className="text-xl font-black">Giá gói VIP / SVIP</h2>
                        <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">Chỉnh giá và bật/tắt từng phân khúc hiển thị ở cửa hàng.</p>
                    </div>
                </header>
                <div className="grid gap-3 md:grid-cols-2">
                    {packages.map((item, index) => (
                        <label key={item.id} className="flex items-center gap-3 rounded-2xl border border-[rgba(var(--border),0.18)] p-4">
                            <input
                                type="checkbox"
                                checked={item.active}
                                onChange={event => setPackages(current => current.map((entry, entryIndex) => entryIndex === index ? { ...entry, active: event.target.checked } : entry))}
                                className="h-4 w-4"
                            />
                            <span className="min-w-0 flex-1">
                                <span className="block font-bold">{item.label}</span>
                                <span className="mt-1 block text-xs text-[rgb(var(--muted-foreground))]">{item.tier.toUpperCase()}</span>
                            </span>
                            <div className="flex items-center gap-1">
                                <input
                                    type="number"
                                    min={1000}
                                    max={10000000}
                                    step={1000}
                                    value={item.price}
                                    onChange={event => setPackages(current => current.map((entry, entryIndex) => entryIndex === index ? { ...entry, price: Number(event.target.value) || 0 } : entry))}
                                    className="w-28 rounded-xl border border-[rgba(var(--border),0.25)] bg-[rgb(var(--background))] px-3 py-2 text-right font-bold"
                                />
                                <span className="text-sm">đ</span>
                            </div>
                        </label>
                    ))}
                </div>
                <div className="mt-5 max-w-md rounded-2xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-900/50 dark:bg-sky-950/20">
                    <label className="block text-sm font-bold" htmlFor="membership-monkoin-rate">
                        Tỷ lệ đổi Monkoins
                    </label>
                    <p className="mt-1 text-xs text-[rgb(var(--muted-foreground))]">Số Monkoins cần đổi cho mỗi 1.000đ giá gói VIP/SVIP.</p>
                    <div className="mt-3 flex items-center gap-2">
                        <input
                            id="membership-monkoin-rate"
                            type="number"
                            min={1}
                            max={100000}
                            step={1}
                            value={monkoinsPer1000Vnd}
                            onChange={event => setMonkoinsPer1000Vnd(Number(event.target.value) || 0)}
                            className="w-36 rounded-xl border border-[rgba(var(--border),0.25)] bg-[rgb(var(--background))] px-3 py-2 font-bold"
                        />
                        <span className="text-sm font-semibold">Monkoins / 1.000đ</span>
                    </div>
                </div>
                <div className="mt-5 flex justify-end">
                    <Button type="button" onClick={() => void save()} disabled={saving} className="gap-2 rounded-xl">
                        <Save className="h-4 w-4" />
                        {saving ? "Đang lưu..." : "Lưu cấu hình"}
                    </Button>
                </div>
            </CardContent>
        </Card>
        </div>
    );
}
