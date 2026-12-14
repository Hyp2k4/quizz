"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { AlertTriangle, Copy, Gift, RefreshCw, RotateCcw, Ticket, XCircle } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { translateUI } from "@/i18n/aiTranslation";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { UserProfile } from "@/services/adminService";
import {
    createMonkoinPromoCode,
    deactivateMonkoinPromoCode,
    generateMonkoinPromoCode,
    getMonkoinPromoCodesForAdmin,
    resetMonkoins,
} from "@/services/monkoinService";
import type { MonkoinPromoCode } from "@/services/monkoinService";
import {
    formatMembershipDuration,
    MAX_MEMBERSHIP_VOUCHER_DAYS,
    MEMBERSHIP_VOUCHER_DURATION_OPTIONS,
    MIN_MEMBERSHIP_VOUCHER_DAYS,
} from "@/lib/membershipPackages";

export function MonkoinPromoCodeManager({ users }: { users: UserProfile[] }) {
    const { user, refreshUserData } = useAuth();
    const { language } = useLanguage();
    const [code, setCode] = useState("");
    const [reward, setReward] = useState("100");
    const [distribution, setDistribution] = useState<"shared" | "personal">("shared");
    const [targetUserId, setTargetUserId] = useState("");
    const [maxRedemptions, setMaxRedemptions] = useState("100");
    const [rewardType, setRewardType] = useState<"monkoins" | "membership">("monkoins");
    const [membershipTier, setMembershipTier] = useState<"vip" | "svip">("vip");
    const [durationPreset, setDurationPreset] = useState<string>("");
    const [customDurationDays, setCustomDurationDays] = useState<string>("30");
    const [codes, setCodes] = useState<MonkoinPromoCode[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [resetScope, setResetScope] = useState<"all" | "user">("all");
    const [resetTargetUserId, setResetTargetUserId] = useState("");
    const [resetPromoClaims, setResetPromoClaims] = useState(true);
    const [confirmResetOpen, setConfirmResetOpen] = useState(false);
    const [resetting, setResetting] = useState(false);

    const loadCodes = useCallback(async () => {
        setLoading(true);
        try {
            setCodes(await getMonkoinPromoCodesForAdmin());
        } catch (error) {
            console.error("Could not load Monkoins promo codes:", error);
            toast.error(translateUI(language, "Không tải được danh sách code.", "Could not load promo codes."));
        } finally {
            setLoading(false);
        }
    }, [language]);

    useEffect(() => {
        void loadCodes();
    }, [loadCodes]);

    const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!user) return;
        if (distribution === "personal" && !targetUserId) {
            toast.error(translateUI(language, "Hãy chọn người nhận code.", "Choose a recipient for this code."));
            return;
        }

        if (rewardType === "membership" && !durationPreset) {
            toast.error(translateUI(
                language,
                "Vui lòng chọn thời hạn voucher VIP/SVIP từ 1 tháng đến 1 năm.",
                "Please select a VIP/SVIP voucher duration from 1 month to 1 year."
            ));
            return;
        }

        const parsedDurationDays = durationPreset === "custom" ? Number(customDurationDays) : Number(durationPreset);
        if (
            rewardType === "membership"
            && (!Number.isSafeInteger(parsedDurationDays) || parsedDurationDays < MIN_MEMBERSHIP_VOUCHER_DAYS || parsedDurationDays > MAX_MEMBERSHIP_VOUCHER_DAYS)
        ) {
            toast.error(translateUI(
                language,
                `Thời hạn voucher VIP/SVIP phải từ ${MIN_MEMBERSHIP_VOUCHER_DAYS} đến ${MAX_MEMBERSHIP_VOUCHER_DAYS} ngày (1 tháng - 1 năm).`,
                `Membership voucher duration must be between ${MIN_MEMBERSHIP_VOUCHER_DAYS} and ${MAX_MEMBERSHIP_VOUCHER_DAYS} days.`
            ));
            return;
        }

        setSaving(true);
        try {
            const createdCode = await createMonkoinPromoCode({
                code,
                reward: rewardType === "membership" ? 0 : Number(reward),
                maxRedemptions: distribution === "personal" ? 1 : Number(maxRedemptions),
                targetUserId: distribution === "personal" ? targetUserId : null,
                rewardType,
                ...(rewardType === "membership" ? { membershipTier, durationDays: parsedDurationDays } : {}),
            });
            setCode("");
            toast.success(translateUI(
                language,
                distribution === "personal" ? `Đã gửi code ${createdCode} cho người nhận.` : `Đã tạo code ${createdCode}.`,
                distribution === "personal" ? `Code ${createdCode} was sent to the recipient.` : `Code ${createdCode} was created.`
            ));
            await loadCodes();
        } catch (error) {
            console.error("Could not create Monkoins promo code:", error);
            const codeError = error instanceof Error ? error.message : "";
            toast.error(codeError === "PROMO_CODE_ALREADY_EXISTS"
                ? translateUI(language, "Code này đã tồn tại, hãy chọn code khác.", "That code already exists. Choose another.")
                : codeError === "INVALID_MEMBERSHIP_VOUCHER"
                    ? translateUI(language, "Gói hoặc thời hạn VIP/SVIP không hợp lệ (30 - 365 ngày).", "Invalid VIP/SVIP tier or duration (30 - 365 days).")
                    : translateUI(language, "Không thể tạo voucher.", "Could not create the voucher."));
        } finally {
            setSaving(false);
        }
    };

    const handleDeactivate = async (promoCode: string) => {
        try {
            await deactivateMonkoinPromoCode(promoCode);
            setCodes(current => current.map(item => item.code === promoCode ? { ...item, active: false } : item));
            toast.success(translateUI(language, "Đã vô hiệu hóa code.", "Promo code deactivated."));
        } catch (error) {
            console.error("Could not deactivate Monkoins promo code:", error);
            toast.error(translateUI(language, "Không thể vô hiệu hóa code.", "Could not deactivate the code."));
        }
    };

    const copyCode = async (promoCode: string) => {
        try {
            await navigator.clipboard.writeText(promoCode);
            toast.success(translateUI(language, "Đã sao chép code.", "Code copied."));
        } catch (error) {
            console.error("Could not copy Monkoins promo code:", error);
            toast.error(translateUI(language, "Không thể sao chép code.", "Could not copy the code."));
        }
    };

    const handleResetMonkoins = async () => {
        if (resetScope === "user" && !resetTargetUserId) {
            toast.error(translateUI(language, "Hãy chọn tài khoản cần reset Monkoins.", "Select an account to reset Monkoins."));
            return;
        }
        setResetting(true);
        try {
            const result = await resetMonkoins({
                scope: resetScope,
                ...(resetScope === "user" ? { targetUserId: resetTargetUserId } : {}),
                resetPromoClaims,
            });
            await Promise.all([loadCodes(), refreshUserData()]);
            toast.success(translateUI(
                language,
                `Đã reset ${result.affectedWallets} ví Monkoins về 0 và sẵn sàng chạy lại.`,
                `Reset ${result.affectedWallets} Monkoins wallet(s) to 0 and ready to run again.`
            ));
        } catch (error) {
            console.error("Could not reset Monkoins:", error);
            toast.error(translateUI(language, "Không thể reset Monkoins. Vui lòng thử lại.", "Could not reset Monkoins. Please try again."));
        } finally {
            setResetting(false);
        }
    };

    const getRecipientName = (recipientId: string | null) => {
        if (!recipientId) return translateUI(language, "Dùng chung", "Shared");
        const recipient = users.find(item => item.uid === recipientId);
        return recipient?.displayName || recipient?.email || recipientId;
    };

    return (
        <div className="space-y-8">
            <Card className="rounded-3xl border-[rgb(var(--border))] shadow-lg">
                <CardContent className="p-6 md:p-8">
                    <div className="mb-6 flex items-center gap-3">
                        <div className="rounded-2xl bg-amber-100 p-3 text-amber-600 dark:bg-amber-900/30">
                            <Gift className="h-6 w-6" />
                        </div>
                        <div>
                            <h2 className="text-2xl font-black">{translateUI(language, "Tạo voucher Monkoins / VIP / SVIP", "Create a Monkoins / VIP / SVIP voucher")}</h2>
                            <p className="text-sm text-[rgb(var(--muted-foreground))]">
                                {translateUI(language, "Mỗi tài khoản chỉ nhận mỗi code một lần. Code riêng chỉ dùng được một lần.", "Each account can redeem a code once. Personal codes can be used once.")}
                            </p>
                        </div>
                    </div>

                    <form onSubmit={handleCreate} className="grid gap-5 md:grid-cols-2">
                        <label className="space-y-2 text-sm font-bold">
                            <span>{translateUI(language, "Quyền lợi voucher", "Voucher reward")}</span>
                            <select
                                value={rewardType}
                                onChange={event => {
                                    setRewardType(event.target.value as "monkoins" | "membership");
                                }}
                                className="w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--background))] px-4 py-3"
                            >
                                <option value="monkoins">{translateUI(language, "Monkoins", "Monkoins")}</option>
                                <option value="membership">{translateUI(language, "Gói VIP / SVIP (1 tháng - 1 năm)", "VIP / SVIP (1 month - 1 year)")}</option>
                            </select>
                        </label>

                        <label className="space-y-2 text-sm font-bold">
                            <span>{translateUI(language, "Code", "Code")}</span>
                            <div className="flex gap-2">
                                <input
                                    value={code}
                                    onChange={event => setCode(event.target.value.toUpperCase())}
                                    required
                                    maxLength={32}
                                    placeholder="MONKO-XXXXXX"
                                    className="min-w-0 flex-1 rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--background))] px-4 py-3 font-mono uppercase"
                                />
                                <Button type="button" variant="outline" aria-label={translateUI(language, "Tạo code ngẫu nhiên", "Generate a random code")} onClick={() => setCode(generateMonkoinPromoCode())}>
                                    <RefreshCw className="h-4 w-4" />
                                </Button>
                            </div>
                        </label>

                        {rewardType === "monkoins" ? (
                            <label className="space-y-2 text-sm font-bold">
                                <span>{translateUI(language, "Số Monkoins thưởng", "Monkoins reward")}</span>
                                <input
                                    type="number"
                                    min="1"
                                    max="1000000"
                                    step="1"
                                    required
                                    value={reward}
                                    onChange={event => setReward(event.target.value)}
                                    className="w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--background))] px-4 py-3"
                                />
                            </label>
                        ) : (
                            <div className="grid gap-3 sm:grid-cols-2">
                                <label className="space-y-2 text-sm font-bold">
                                    <span>{translateUI(language, "Gói tặng", "Membership tier")}</span>
                                    <select
                                        value={membershipTier}
                                        onChange={event => setMembershipTier(event.target.value as "vip" | "svip")}
                                        className="w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--background))] px-4 py-3"
                                    >
                                        <option value="vip">VIP</option>
                                        <option value="svip">SVIP</option>
                                    </select>
                                </label>
                                <label className="space-y-2 text-sm font-bold">
                                    <span>{translateUI(language, "Thời hạn (1 tháng - 1 năm)", "Duration (1 month - 1 year)")}</span>
                                    <select
                                        value={durationPreset}
                                        onChange={event => setDurationPreset(event.target.value)}
                                        required
                                        className="w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--background))] px-4 py-3"
                                    >
                                        <option value="">{translateUI(language, "-- Chọn thời hạn --", "-- Select duration --")}</option>
                                        {MEMBERSHIP_VOUCHER_DURATION_OPTIONS.map(opt => (
                                            <option key={opt.days} value={String(opt.days)}>
                                                {translateUI(language, opt.labelVi, opt.labelEn)}
                                            </option>
                                        ))}
                                        <option value="custom">{translateUI(language, "Tùy chỉnh (30 - 365 ngày)", "Custom (30 - 365 days)")}</option>
                                    </select>
                                </label>
                                {durationPreset === "custom" && (
                                    <label className="space-y-2 text-sm font-bold sm:col-span-2">
                                        <span>{translateUI(language, "Số ngày hiệu lực (30 - 365)", "Duration in days (30 - 365)")}</span>
                                        <input
                                            type="number"
                                            min={MIN_MEMBERSHIP_VOUCHER_DAYS}
                                            max={MAX_MEMBERSHIP_VOUCHER_DAYS}
                                            step="1"
                                            required
                                            value={customDurationDays}
                                            onChange={event => setCustomDurationDays(event.target.value)}
                                            className="w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--background))] px-4 py-3"
                                        />
                                    </label>
                                )}
                            </div>
                        )}

                        <label className="space-y-2 text-sm font-bold">
                            <span>{translateUI(language, "Loại code", "Code type")}</span>
                            <select
                                value={distribution}
                                onChange={event => setDistribution(event.target.value as "shared" | "personal")}
                                className="w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--background))] px-4 py-3"
                            >
                                <option value="shared">{translateUI(language, "Code dùng chung", "Shared code")}</option>
                                <option value="personal">{translateUI(language, "Code tặng riêng", "Personal gift code")}</option>
                            </select>
                        </label>

                        {distribution === "personal" ? (
                            <label className="space-y-2 text-sm font-bold">
                                <span>{translateUI(language, "Người nhận", "Recipient")}</span>
                                <select
                                    value={targetUserId}
                                    onChange={event => setTargetUserId(event.target.value)}
                                    required
                                    className="w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--background))] px-4 py-3"
                                >
                                    <option value="">{translateUI(language, "Chọn tài khoản", "Select an account")}</option>
                                    {users.map(item => (
                                        <option key={item.uid} value={item.uid}>
                                            {item.displayName || item.email} {item.email ? `(${item.email})` : ""}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        ) : (
                            <label className="space-y-2 text-sm font-bold">
                                <span>{translateUI(language, "Tổng lượt nhận tối đa", "Maximum redemptions")}</span>
                                <input
                                    type="number"
                                    min="1"
                                    max="100000"
                                    step="1"
                                    required
                                    value={maxRedemptions}
                                    onChange={event => setMaxRedemptions(event.target.value)}
                                    className="w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--background))] px-4 py-3"
                                />
                            </label>
                        )}

                        <div className="md:col-span-2">
                            <Button type="submit" disabled={saving} className="w-full rounded-xl md:w-auto">
                                <Ticket className="mr-2 h-4 w-4" />
                                {saving ? translateUI(language, "Đang tạo...", "Creating...") : translateUI(language, "Tạo code", "Create code")}
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>

            <section className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                    <h2 className="text-xl font-black">{translateUI(language, "Code đã tạo", "Created codes")}</h2>
                    <Button type="button" variant="outline" onClick={() => void loadCodes()} disabled={loading} className="gap-2">
                        <RefreshCw className="h-4 w-4" />
                        {translateUI(language, "Tải lại", "Refresh")}
                    </Button>
                </div>
                {loading ? (
                    <p className="py-8 text-center text-sm text-[rgb(var(--muted-foreground))]">{translateUI(language, "Đang tải...", "Loading...")}</p>
                ) : codes.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-[rgb(var(--border))] p-8 text-center text-sm text-[rgb(var(--muted-foreground))]">
                        {translateUI(language, "Chưa có code nào.", "No promo codes yet.")}
                    </p>
                ) : (
                    <div className="grid gap-3">
                        {codes.map(item => (
                            <Card key={item.id} className="rounded-2xl border-[rgb(var(--border))]">
                                <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <code className="font-mono font-black tracking-wide">{item.code}</code>
                                            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${item.active ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800"}`}>
                                                {item.active ? translateUI(language, "Đang hoạt động", "Active") : translateUI(language, "Đã tắt", "Inactive")}
                                            </span>
                                            {item.rewardType === "membership" && (
                                                <span className={`rounded-full px-2 py-0.5 text-xs font-black uppercase ${item.membershipTier === "svip" ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200" : "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-200"}`}>
                                                    {item.membershipTier || "VIP"}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-sm text-[rgb(var(--muted-foreground))]">
                                            {item.rewardType === "membership"
                                                ? `${(item.membershipTier || "vip").toUpperCase()} · ${formatMembershipDuration(item.durationDays, language)}${item.durationDays && item.durationDays !== 365 && item.durationDays % 30 !== 0 ? ` (${item.durationDays}d)` : ""}`
                                                : `${item.reward} Monkoins`}
                                            {" · "}{item.redemptionCount}/{item.maxRedemptions} · {getRecipientName(item.targetUserId)}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 gap-2">
                                        <Button type="button" size="sm" variant="outline" onClick={() => void copyCode(item.code)} aria-label={translateUI(language, "Sao chép code", "Copy code")}>
                                            <Copy className="h-4 w-4" />
                                        </Button>
                                        {item.active && (
                                            <Button type="button" size="sm" variant="outline" onClick={() => void handleDeactivate(item.code)} className="gap-2">
                                                <XCircle className="h-4 w-4" />
                                                {translateUI(language, "Vô hiệu hóa", "Deactivate")}
                                            </Button>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}
            </section>

            <Card className="rounded-3xl border-2 border-red-400/70 bg-red-50/40 dark:border-red-900/60 dark:bg-red-950/15">
                <CardContent className="space-y-5 p-6 md:p-8">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex items-start gap-3">
                            <div className="rounded-2xl bg-red-100 p-3 text-red-600 dark:bg-red-900/40 dark:text-red-300">
                                <AlertTriangle className="h-6 w-6" />
                            </div>
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-xl font-black text-red-700 dark:text-red-300">
                                        {translateUI(language, "Reset Monkoins & Chạy lại", "Reset Monkoins & Restart")}
                                    </h2>
                                    <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                                        {translateUI(language, "Cảnh báo", "Warning")}
                                    </span>
                                </div>
                                <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">
                                    {translateUI(
                                        language,
                                        "Đặt lại số dư ví Monkoins về 0, xóa lịch sử giao dịch và cho phép chạy lại chương trình nhận code Monkoins.",
                                        "Reset Monkoins wallet balances to 0, clear transaction history, and allow promo codes to run again."
                                    )}
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                        <label className="space-y-2 text-sm font-bold">
                            <span>{translateUI(language, "Phạm vi reset", "Reset scope")}</span>
                            <select
                                value={resetScope}
                                onChange={event => setResetScope(event.target.value as "all" | "user")}
                                className="w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--background))] px-4 py-3"
                            >
                                <option value="all">{translateUI(language, "Toàn bộ tài khoản (Hệ thống)", "All accounts (System-wide)")}</option>
                                <option value="user">{translateUI(language, "Một tài khoản cụ thể", "Specific account")}</option>
                            </select>
                        </label>

                        {resetScope === "user" && (
                            <label className="space-y-2 text-sm font-bold">
                                <span>{translateUI(language, "Tài khoản cần reset", "Account to reset")}</span>
                                <select
                                    value={resetTargetUserId}
                                    onChange={event => setResetTargetUserId(event.target.value)}
                                    className="w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--background))] px-4 py-3"
                                >
                                    <option value="">{translateUI(language, "Chọn tài khoản", "Select an account")}</option>
                                    {users.map(item => (
                                        <option key={item.uid} value={item.uid}>
                                            {item.displayName || item.email} {item.email ? `(${item.email})` : ""}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        )}
                    </div>

                    <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
                        <input
                            type="checkbox"
                            checked={resetPromoClaims}
                            onChange={event => setResetPromoClaims(event.target.checked)}
                            className="h-4 w-4 rounded accent-red-600"
                        />
                        <span>
                            {translateUI(
                                language,
                                "Cho chạy lại lượt nhận code Monkoins (xóa lịch sử đã đổi để tài khoản nhận lại từ đầu)",
                                "Re-enable Monkoins promo claims (reset redemption history so accounts can redeem again)"
                            )}
                        </span>
                    </label>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-red-200/70 pt-4 dark:border-red-900/40">
                        <p className="flex items-center gap-2 text-xs font-bold text-red-700 dark:text-red-300">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            {translateUI(
                                language,
                                "Thao tác này sẽ đưa số dư Monkoins về 0 và không thể hoàn tác.",
                                "This action sets Monkoins balances to 0 and cannot be undone."
                            )}
                        </p>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={resetting || (resetScope === "user" && !resetTargetUserId)}
                            onClick={() => setConfirmResetOpen(true)}
                            className="gap-2"
                        >
                            <RotateCcw className={`h-4 w-4 ${resetting ? "animate-spin" : ""}`} />
                            {resetting
                                ? translateUI(language, "Đang reset...", "Resetting...")
                                : translateUI(language, "Cảnh báo: Reset Monkoins & Chạy lại", "Warning: Reset Monkoins & Restart")}
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <ConfirmDialog
                isOpen={confirmResetOpen}
                variant="danger"
                title={translateUI(language, "Xác nhận Reset Monkoins?", "Confirm Monkoins Reset?")}
                description={resetScope === "all"
                    ? translateUI(
                        language,
                        "CẢNH BÁO: Toàn bộ ví Monkoins của tất cả người dùng sẽ bị đặt về 0 và xóa lịch sử giao dịch. Bạn có chắc chắn muốn reset và chạy lại?",
                        "WARNING: All user Monkoins wallets will be reset to 0 and transaction history cleared. Are you sure you want to reset and restart?"
                    )
                    : translateUI(
                        language,
                        `CẢNH BÁO: Ví Monkoins của ${getRecipientName(resetTargetUserId)} sẽ bị đặt về 0. Bạn có chắc chắn muốn tiếp tục?`,
                        `WARNING: The Monkoins wallet for ${getRecipientName(resetTargetUserId)} will be set to 0. Continue?`
                    )}
                confirmText={translateUI(language, "Xác nhận Reset ngay", "Confirm Reset")}
                cancelText={translateUI(language, "Hủy", "Cancel")}
                onConfirm={() => void handleResetMonkoins()}
                onCancel={() => setConfirmResetOpen(false)}
            />
        </div>
    );
}
