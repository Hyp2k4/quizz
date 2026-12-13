import { auth } from "@/lib/firebase";

export interface MonkoinPromoCode {
    id: string;
    code: string;
    reward: number;
    targetUserId: string | null;
    maxRedemptions: number;
    redemptionCount: number;
    active: boolean;
    createdAt: unknown;
}

export interface MonkoinGiftNotification {
    id: string;
    userId: string;
    type: "monkoin_gift";
    title: string;
    message: string;
    link: string;
    promoCode: string;
    read: boolean;
    createdAt: string;
    source: "mongodb";
}

interface CreateMonkoinPromoCodeInput {
    code: string;
    reward: number;
    maxRedemptions: number;
    targetUserId: string | null;
}

interface ApiResponse {
    error?: string;
}

export const normalizeMonkoinPromoCode = (code: string) => code.trim().toUpperCase();

export const generateMonkoinPromoCode = () => {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const randomBytes = globalThis.crypto.getRandomValues(new Uint8Array(10));
    const suffix = Array.from(randomBytes, value => alphabet[value % alphabet.length]).join("");
    return `MONKO-${suffix}`;
};

async function requestMonkoinApi<T extends ApiResponse>(
    path: string,
    method: "GET" | "POST",
    body?: Record<string, unknown>
): Promise<T> {
    const user = auth.currentUser;
    if (!user) throw new Error("AUTH_REQUIRED");
    const token = await user.getIdToken();
    const response = await fetch(path, {
        method,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
    });
    const result = await response.json() as T;
    if (!response.ok) throw new Error(result.error || "MONKOINS_OPERATION_FAILED");
    return result;
}

export async function getMonkoinBalance(): Promise<number> {
    const result = await requestMonkoinApi<{ balance: number } & ApiResponse>("/api/monkoins", "GET");
    return result.balance;
}

export async function getMonkoinPromoCodesForAdmin(): Promise<MonkoinPromoCode[]> {
    const result = await requestMonkoinApi<{ codes: MonkoinPromoCode[] } & ApiResponse>(
        "/api/monkoins?scope=admin",
        "GET"
    );
    return result.codes;
}

export async function getMonkoinGiftNotifications(): Promise<MonkoinGiftNotification[]> {
    const result = await requestMonkoinApi<{
        notifications: MonkoinGiftNotification[];
    } & ApiResponse>("/api/monkoins?scope=gifts", "GET");
    return result.notifications;
}

export async function markMonkoinGiftAsRead(notificationId: string): Promise<void> {
    await requestMonkoinApi<{ success: boolean } & ApiResponse>(
        "/api/monkoins",
        "POST",
        { action: "mark_gift_read", notificationId }
    );
}

export async function createMonkoinPromoCode(input: CreateMonkoinPromoCodeInput): Promise<string> {
    const result = await requestMonkoinApi<{ code: string } & ApiResponse>(
        "/api/monkoins",
        "POST",
        { action: "create", ...input }
    );
    return result.code;
}

export async function deactivateMonkoinPromoCode(code: string): Promise<void> {
    await requestMonkoinApi<{ success: boolean } & ApiResponse>(
        "/api/monkoins",
        "POST",
        { action: "deactivate", code: normalizeMonkoinPromoCode(code) }
    );
}

export async function redeemMonkoinPromoCode(codeInput: string): Promise<{ reward: number; alreadyRedeemed: boolean }> {
    const result = await requestMonkoinApi<{ reward: number; alreadyRedeemed: boolean } & ApiResponse>(
        "/api/monkoins",
        "POST",
        { action: "redeem", code: normalizeMonkoinPromoCode(codeInput) }
    );
    return { reward: result.reward, alreadyRedeemed: result.alreadyRedeemed };
}

export async function earnMonkoins(amount: number, eventId: string): Promise<number> {
    const result = await requestMonkoinApi<{ balance: number } & ApiResponse>(
        "/api/monkoins",
        "POST",
        { action: "earn", amount, eventId }
    );
    return result.balance;
}

