export const MONKOIN_TOP_UP_PACKAGES = [
    { id: "starter", price: 20_000, coins: 2_500, label: "Khởi đầu" },
    { id: "popular", price: 50_000, coins: 7_000, label: "Phổ biến" },
    { id: "value", price: 100_000, coins: 16_000, label: "Tiết kiệm nhất" },
] as const;

export type MonkoinTopUpPackageId = (typeof MONKOIN_TOP_UP_PACKAGES)[number]["id"];

export function isMonkoinTopUpPackageId(value: unknown): value is MonkoinTopUpPackageId {
    return MONKOIN_TOP_UP_PACKAGES.some(item => item.id === value);
}
