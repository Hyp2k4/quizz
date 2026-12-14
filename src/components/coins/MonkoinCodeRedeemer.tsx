"use client";

import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { Gift } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { translateUI } from "@/i18n/aiTranslation";
import { Button } from "@/components/ui/Button";
import { redeemMonkoinPromoCode } from "@/services/monkoinService";
import { formatMembershipDuration } from "@/lib/membershipPackages";

export function MonkoinCodeRedeemer({ compact = false }: { compact?: boolean }) {
    const { user, refreshUserData } = useAuth();
    const { language } = useLanguage();
    const [code, setCode] = useState("");
    const [redeeming, setRedeeming] = useState(false);
    const redeemingRef = useRef(false);
    const inputId = `monkoin-promo-code-${useId().replace(/:/g, "")}`;

    useEffect(() => {
        const giftCode = new URLSearchParams(window.location.search).get("code");
        if (giftCode) setCode(giftCode.toUpperCase());
    }, []);

    const handleRedeem = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!user || !code.trim() || redeemingRef.current) return;

        redeemingRef.current = true;
        setRedeeming(true);
        try {
            const result = await redeemMonkoinPromoCode(code);
            setCode("");
            if (result.alreadyRedeemed) {
                toast.info(result.membershipTier
                    ? translateUI(
                        language,
                        `Voucher ${result.membershipTier.toUpperCase()} này đã được nhận trước đó.`,
                        `This ${result.membershipTier.toUpperCase()} voucher was already redeemed.`
                    )
                    : translateUI(
                        language,
                        "Code này đã được nhận trước đó. Monkoins không bị cộng thêm lần nữa.",
                        "This code was already redeemed. No additional Monkoins were added."
                    ));
            } else if (result.membershipTier) {
                const tierLabel = result.membershipTier.toUpperCase();
                const durationLabel = formatMembershipDuration(result.durationDays, language);
                const expirySuffix = !result.perpetual && result.membershipExpiresAt
                    ? ` (${translateUI(language, "đến", "until")} ${new Date(result.membershipExpiresAt).toLocaleDateString(language === "vi" ? "vi-VN" : "en-US")})`
                    : "";
                toast.success(translateUI(
                    language,
                    `Chúc mừng! Đã kích hoạt ${tierLabel} ${durationLabel}${expirySuffix}!`,
                    `Activated ${tierLabel} for ${durationLabel}${expirySuffix}!`
                ));
            } else {
                toast.success(translateUI(language, `Bạn đã nhận được ${result.reward} Monkoins!`, `You received ${result.reward} Monkoins!`));
            }
            try {
                await refreshUserData();
            } catch (refreshError) {
                console.error("Could not refresh Monkoins balance after redemption:", refreshError);
            }
        } catch (error) {
            const errorCode = error instanceof Error ? error.message : "";
            if (errorCode === "PROMO_CODE_ALREADY_REDEEMED") {
                try {
                    await refreshUserData();
                } catch (refreshError) {
                    console.error("Could not refresh Monkoins balance after redemption:", refreshError);
                }
                setCode("");
                toast.info(translateUI(
                    language,
                    "Code này đã được nhận trước đó. Monkoins không bị cộng thêm lần nữa.",
                    "This code was already redeemed. No additional Monkoins were added."
                ));
                return;
            }
            if (!errorCode.startsWith("PROMO_CODE_") && !errorCode.startsWith("INVALID_")) {
                console.error("Could not redeem Monkoins promo code:", error);
            }
            const message = errorCode === "PROMO_CODE_NOT_FOUND"
                ? translateUI(language, "Code không tồn tại.", "That code does not exist.")
                : errorCode === "PROMO_CODE_EXHAUSTED"
                    ? translateUI(language, "Code đã hết lượt nhận.", "This code has reached its redemption limit.")
                    : errorCode === "PROMO_CODE_NOT_FOR_YOU"
                        ? translateUI(language, "Code này không dành cho tài khoản của bạn.", "This code is not assigned to your account.")
                        : errorCode === "PROMO_CODE_INACTIVE"
                        ? translateUI(language, "Code đã bị vô hiệu hóa.", "This code is no longer active.")
                        : errorCode === "PROMO_CODE_HIGHER_TIER_ACTIVE"
                            ? translateUI(language, "Tài khoản của bạn đang có gói SVIP còn hạn, không thể áp dụng voucher VIP thấp hơn.", "Your account already has an active SVIP membership.")
                            : errorCode === "PROMO_CODE_INVALID_REWARD"
                                ? translateUI(language, "Cấu hình phần thưởng của voucher không hợp lệ.", "This voucher has an invalid reward configuration.")
                                : translateUI(language, "Không thể đổi code. Vui lòng kiểm tra lại.", "Could not redeem this code. Please check it and try again.");
            toast.error(message);
        } finally {
            redeemingRef.current = false;
            setRedeeming(false);
        }
    };

    return (
        <form onSubmit={handleRedeem} className={compact
            ? "flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/80 p-2 dark:border-amber-900/50 dark:bg-amber-950/20"
            : "flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-900/50 dark:bg-amber-950/20 sm:flex-row sm:items-end"}>
            <div className="min-w-0 flex-1">
                <label htmlFor={inputId} className={`mb-2 flex items-center gap-2 font-black ${compact ? "text-xs" : "text-sm"}`}>
                    <Gift className="h-4 w-4 text-amber-500" />
                    {translateUI(language, "Nhập mã voucher / code quà tặng", "Redeem voucher / promo code")}
                </label>
                <input
                    id={inputId}
                    value={code}
                    onChange={event => setCode(event.target.value.toUpperCase())}
                    maxLength={32}
                    autoComplete="off"
                    placeholder="MONKO-XXXXXX"
                    className={`w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--background))] font-mono uppercase ${compact ? "px-3 py-2 text-xs" : "px-4 py-3"}`}
                />
            </div>
            <Button type="submit" disabled={redeeming || !code.trim()} className={`rounded-xl ${compact ? "w-full py-2 text-xs" : "sm:min-w-36"}`}>
                {redeeming
                    ? translateUI(language, "Đang đổi...", "Redeeming...")
                    : translateUI(language, "Nhận quà", "Redeem")}
            </Button>
        </form>
    );
}
