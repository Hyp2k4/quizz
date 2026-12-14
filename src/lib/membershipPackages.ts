export type MembershipTier = "vip" | "svip";
export type MembershipPeriod = "day" | "month" | "year";
export const DEFAULT_MONKOINS_PER_1000_VND = 100;

export const MIN_MEMBERSHIP_VOUCHER_DAYS = 30;
export const MAX_MEMBERSHIP_VOUCHER_DAYS = 365;

export const MEMBERSHIP_VOUCHER_DURATION_OPTIONS = [
    { days: 30, labelVi: "1 tháng (30 ngày)", labelEn: "1 month (30 days)" },
    { days: 60, labelVi: "2 tháng (60 ngày)", labelEn: "2 months (60 days)" },
    { days: 90, labelVi: "3 tháng (90 ngày)", labelEn: "3 months (90 days)" },
    { days: 180, labelVi: "6 tháng (180 ngày)", labelEn: "6 months (180 days)" },
    { days: 270, labelVi: "9 tháng (270 ngày)", labelEn: "9 months (270 days)" },
    { days: 365, labelVi: "1 năm (365 ngày)", labelEn: "1 year (365 days)" },
] as const;

export function isValidMembershipVoucherDurationDays(days: unknown): days is number {
    return (
        typeof days === "number"
        && Number.isSafeInteger(days)
        && days >= MIN_MEMBERSHIP_VOUCHER_DAYS
        && days <= MAX_MEMBERSHIP_VOUCHER_DAYS
    );
}

export function formatMembershipDuration(durationDays: number | undefined, language = "vi"): string {
    const days = typeof durationDays === "number" && Number.isFinite(durationDays) && durationDays > 0
        ? Math.floor(durationDays)
        : 365;
    if (days === 365) return language === "vi" ? "1 năm" : "1 year";
    if (days % 30 === 0 && days >= 30 && days < 365) {
        const months = days / 30;
        return language === "vi" ? `${months} tháng` : `${months} ${months === 1 ? "month" : "months"}`;
    }
    return language === "vi" ? `${days} ngày` : `${days} ${days === 1 ? "day" : "days"}`;
}

export function getMembershipMonkoinCost(priceVnd: number, monkoinsPer1000Vnd: number) {
    return Math.ceil(priceVnd * monkoinsPer1000Vnd / 1000);
}

export interface MembershipPackage {
    id: string;
    tier: MembershipTier;
    period: MembershipPeriod;
    durationValue: number;
    durationDays: number;
    label: string;
    price: number;
}

export const DEFAULT_MEMBERSHIP_PACKAGES: MembershipPackage[] = [
    { id: "vip-day-3", tier: "vip", period: "day", durationValue: 3, durationDays: 3, label: "VIP 3 ngày", price: 10_000 },
    { id: "vip-day-5", tier: "vip", period: "day", durationValue: 5, durationDays: 5, label: "VIP 5 ngày", price: 15_000 },
    { id: "vip-day-7", tier: "vip", period: "day", durationValue: 7, durationDays: 7, label: "VIP 7 ngày", price: 20_000 },
    { id: "vip-month-3", tier: "vip", period: "month", durationValue: 3, durationDays: 90, label: "VIP 3 tháng", price: 100_000 },
    { id: "vip-month-6", tier: "vip", period: "month", durationValue: 6, durationDays: 180, label: "VIP 6 tháng", price: 169_000 },
    { id: "vip-year-1", tier: "vip", period: "year", durationValue: 1, durationDays: 365, label: "VIP 1 năm", price: 250_000 },
    { id: "svip-day-3", tier: "svip", period: "day", durationValue: 3, durationDays: 3, label: "SVIP 3 ngày", price: 20_000 },
    { id: "svip-day-5", tier: "svip", period: "day", durationValue: 5, durationDays: 5, label: "SVIP 5 ngày", price: 30_000 },
    { id: "svip-day-7", tier: "svip", period: "day", durationValue: 7, durationDays: 7, label: "SVIP 7 ngày", price: 40_000 },
    { id: "svip-month-3", tier: "svip", period: "month", durationValue: 3, durationDays: 90, label: "SVIP 3 tháng", price: 180_000 },
    { id: "svip-month-6", tier: "svip", period: "month", durationValue: 6, durationDays: 180, label: "SVIP 6 tháng", price: 299_000 },
    { id: "svip-year-1", tier: "svip", period: "year", durationValue: 1, durationDays: 365, label: "SVIP 1 năm", price: 450_000 },
];
