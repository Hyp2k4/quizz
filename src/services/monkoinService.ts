import { auth } from "@/lib/firebase";
import type { MonkoinTopUpPackageId } from "@/lib/monkoinShop";
import type { MembershipTier } from "@/lib/membershipPackages";

export interface MonkoinPromoCode {
    id: string;
    code: string;
    reward: number;
    targetUserId: string | null;
    maxRedemptions: number;
    redemptionCount: number;
    active: boolean;
    createdAt: unknown;
    rewardType?: "monkoins" | "membership";
    membershipTier?: MembershipTier;
    durationDays?: number;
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

export interface MonkoinPaymentRequest {
    id: string;
    userId: string;
    userEmail: string;
    userName: string;
    packageId: string;
    amount: number;
    coins: number;
    transferReference: string;
    status: "pending" | "processing" | "approved" | "rejected";
    createdAt: string | Date;
    reviewedAt?: string | Date;
    promoCode?: string;
    tier?: "vip" | "svip";
    durationDays?: number;
    membershipExpiresAt?: string | Date;
    membershipTier?: "vip" | "svip";
}

export interface MonkoinPaymentRevenueStats {
    totalRevenue: number;
    approvedCount: number;
    vip: { revenue: number; count: number };
    svip: { revenue: number; count: number };
    monkoins: { revenue: number; count: number };
}

interface CreateMonkoinPromoCodeInput {
    code: string;
    reward: number;
    maxRedemptions: number;
    targetUserId: string | null;
    rewardType?: "monkoins" | "membership";
    membershipTier?: MembershipTier;
    durationDays?: number;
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

export async function createMonkoinPaymentRequest(
    packageId: MonkoinTopUpPackageId | string,
    transferReference: string
): Promise<{ requestId: string; status: MonkoinPaymentRequest["status"]; alreadySubmitted?: boolean }> {
    return requestMonkoinApi<{
        requestId: string;
        status: MonkoinPaymentRequest["status"];
        alreadySubmitted?: boolean;
    } & ApiResponse>(
        "/api/monkoins",
        "POST",
        { action: "request_payment", packageId, transferReference }
    );
}

export async function purchaseMembershipWithMonkoins(
    packageId: string,
    purchaseId: string
): Promise<{ balance: number; membershipExpiresAt: string | null; perpetual: boolean }> {
    return requestMonkoinApi<{
        balance: number;
        membershipExpiresAt: string | null;
        perpetual: boolean;
    } & ApiResponse>(
        "/api/monkoins",
        "POST",
        { action: "purchase_membership_with_monkoins", packageId, purchaseId }
    );
}

export async function getMonkoinPaymentRequestsForAdmin(): Promise<MonkoinPaymentRequest[]> {
    const result = await requestMonkoinApi<{ requests: MonkoinPaymentRequest[] } & ApiResponse>(
        "/api/monkoins?scope=payment_requests",
        "GET"
    );
    return result.requests;
}

export async function getMonkoinPaymentStatsForAdmin(): Promise<{
    summary: MonkoinPaymentRevenueStats;
    totalRequests: number;
    requests: MonkoinPaymentRequest[];
}> {
    return requestMonkoinApi<{
        summary: MonkoinPaymentRevenueStats;
        totalRequests: number;
        requests: MonkoinPaymentRequest[];
    } & ApiResponse>(
        "/api/monkoins?scope=payment_stats",
        "GET"
    );
}

export async function reviewMonkoinPaymentRequest(
    requestId: string,
    decision: "approve" | "reject"
): Promise<{ status: MonkoinPaymentRequest["status"]; promoCode?: string }> {
    return requestMonkoinApi<{
        status: MonkoinPaymentRequest["status"];
        promoCode?: string;
    } & ApiResponse>(
        "/api/monkoins",
        "POST",
        { action: "review_payment_request", requestId, decision }
    );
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

export async function redeemMonkoinPromoCode(codeInput: string): Promise<{
    reward: number;
    alreadyRedeemed: boolean;
    membershipTier?: MembershipTier;
    durationDays?: number;
    perpetual?: boolean;
    membershipExpiresAt?: string | null;
}> {
    const result = await requestMonkoinApi<{
        reward: number;
        alreadyRedeemed: boolean;
        membershipTier?: MembershipTier;
        durationDays?: number;
        perpetual?: boolean;
        membershipExpiresAt?: string | null;
    } & ApiResponse>(
        "/api/monkoins",
        "POST",
        { action: "redeem", code: normalizeMonkoinPromoCode(codeInput) }
    );
    return {
        reward: result.reward,
        alreadyRedeemed: result.alreadyRedeemed,
        membershipTier: result.membershipTier,
        durationDays: result.durationDays,
        perpetual: result.perpetual,
        membershipExpiresAt: result.membershipExpiresAt,
    };
}

export async function earnMonkoins(amount: number, eventId: string): Promise<number> {
    const result = await requestMonkoinApi<{ balance: number } & ApiResponse>(
        "/api/monkoins",
        "POST",
        { action: "earn", amount, eventId }
    );
    return result.balance;
}

export async function resetMonkoins(input: {
    scope: "all" | "user";
    targetUserId?: string;
    resetPromoClaims?: boolean;
}): Promise<{ success: boolean; scope: "all" | "user"; affectedWallets: number }> {
    return requestMonkoinApi<{
        success: boolean;
        scope: "all" | "user";
        affectedWallets: number;
    } & ApiResponse>(
        "/api/monkoins",
        "POST",
        { action: "reset_monkoins", ...input }
    );
}

