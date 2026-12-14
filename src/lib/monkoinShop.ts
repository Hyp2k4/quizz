export const MONKOIN_TOP_UP_PACKAGES = [
    { id: "day-3", price: 10_000, coins: 1_250, label: "3 ngày", duration: "day", durationValue: 3 },
    { id: "day-5", price: 15_000, coins: 1_875, label: "5 ngày", duration: "day", durationValue: 5 },
    { id: "day-7", price: 20_000, coins: 2_500, label: "7 ngày", duration: "day", durationValue: 7 },
    { id: "month-3", price: 100_000, coins: 12_500, label: "3 tháng", duration: "month", durationValue: 3 },
    { id: "month-6", price: 169_000, coins: 21_125, label: "6 tháng", duration: "month", durationValue: 6 },
    { id: "year-1", price: 250_000, coins: 31_250, label: "1 năm", duration: "year", durationValue: 1 },
] as const;

export const LEGACY_MONKOIN_TOP_UP_PACKAGES = [
    { id: "starter", price: 20_000, coins: 2_500, label: "Khởi đầu", duration: "legacy", durationValue: 0 },
    { id: "popular", price: 50_000, coins: 7_000, label: "Phổ biến", duration: "legacy", durationValue: 0 },
    { id: "value", price: 100_000, coins: 16_000, label: "Tiết kiệm nhất", duration: "legacy", durationValue: 0 },
] as const;

export const ALL_MONKOIN_TOP_UP_PACKAGES = [
    ...MONKOIN_TOP_UP_PACKAGES,
    ...LEGACY_MONKOIN_TOP_UP_PACKAGES,
] as const;

export type MonkoinTopUpPackageId = (typeof MONKOIN_TOP_UP_PACKAGES)[number]["id"];

export function isMonkoinTopUpPackageId(value: unknown): value is MonkoinTopUpPackageId {
    return MONKOIN_TOP_UP_PACKAGES.some(item => item.id === value);
}
