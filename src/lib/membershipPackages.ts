export type MembershipTier = "vip" | "svip";
export type MembershipPeriod = "day" | "month" | "year";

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
