import { Firestore } from "firebase-admin/firestore";
import { Db } from "mongodb";
import { changeMonkoinBalance, getOrCreateMonkoinWallet } from "@/services/monkoinMongoService";

export const AI_CHAT_FREE_MONTHLY_QUESTIONS = 10;
export const AI_CHAT_COST_PER_QUESTION = 100;

export interface AIChatQuota {
    freeRemaining: number;
    freeMonthlyLimit: number;
    snowyCoins: number;
    costPerQuestion: number;
    enabled: boolean;
    unlimited: boolean;
    accessType: "limited" | "unlimited" | "vip" | "disabled";
}

export interface AIChatSettings {
    enabled: boolean;
    freeMonthlyLimit: number;
}

export interface AIChatUserSettings {
    enabled: boolean;
    freeMonthlyLimit: number | null;
}

export interface AIChatReservation extends AIChatQuota {
    month: string;
    userId: string;
    chargeType: "free" | "coins";
    reservationId: string;
}

export class InsufficientMonkoinsError extends Error {
    constructor(public readonly balance: number) {
        super("Not enough Monkoins for an AI chat question.");
        this.name = "InsufficientMonkoinsError";
    }
}

export class MissingUserProfileError extends Error {
    constructor() {
        super("The signed-in user has no Firestore profile.");
        this.name = "MissingUserProfileError";
    }
}

export const getCurrentQuotaMonth = (date = new Date()) => date.toISOString().slice(0, 7);

function getInteger(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

interface AIChatMongoQuota {
    _id: string;
    userId: string;
    month: string;
    freeUsed: number;
    paidQuestions: number;
    updatedAt: Date;
}

function getEffectiveMembershipRole(profile: { role?: string; membershipExpiresAt?: Date | string | null } | null) {
    const role = profile?.role || "user";
    if (role === "admin") return role;
    if (role !== "vip" && role !== "svip") return role;
    const expiresAt = profile?.membershipExpiresAt ? new Date(profile.membershipExpiresAt).getTime() : Number.NaN;
    return Number.isFinite(expiresAt) && expiresAt > Date.now() ? role : "user";
}

interface AIChatMongoSettings {
    _id: "ai_chat";
    enabled: boolean;
    freeMonthlyLimit: number;
    updatedAt: Date;
}

interface AIChatMongoUserSettings {
    _id: string;
    enabled: boolean;
    freeMonthlyLimit: number | null;
    updatedAt: Date;
}

interface AIChatMongoRefund {
    _id: string;
    userId: string;
    month: string;
    chargeType: "free" | "coins";
    createdAt: Date;
}

function mongoQuotaId(userId: string, month: string) {
    return `${userId}:${month}`;
}

export async function getAIChatSettings(mongoDb: Db): Promise<AIChatSettings> {
    const settings = await mongoDb.collection<AIChatMongoSettings>("system_config").findOne({
        _id: "ai_chat",
    });
    const freeMonthlyLimit = typeof settings?.freeMonthlyLimit === "number"
        && Number.isSafeInteger(settings.freeMonthlyLimit)
        && settings.freeMonthlyLimit >= 0
        ? settings.freeMonthlyLimit
        : AI_CHAT_FREE_MONTHLY_QUESTIONS;
    return {
        enabled: settings?.enabled !== false,
        freeMonthlyLimit,
    };
}

export async function setAIChatSettings(
    mongoDb: Db,
    settings: AIChatSettings
): Promise<AIChatSettings> {
    if (typeof settings.enabled !== "boolean") throw new Error("INVALID_AI_CHAT_ENABLED");
    if (!Number.isSafeInteger(settings.freeMonthlyLimit) || settings.freeMonthlyLimit < 0) {
        throw new Error("INVALID_AI_CHAT_FREE_MONTHLY_LIMIT");
    }
    const normalized = {
        enabled: settings.enabled,
        freeMonthlyLimit: settings.freeMonthlyLimit,
    };
    await mongoDb.collection<AIChatMongoSettings>("system_config").updateOne(
        { _id: "ai_chat" },
        {
            $set: {
                enabled: normalized.enabled,
                freeMonthlyLimit: normalized.freeMonthlyLimit,
                updatedAt: new Date(),
            },
        },
        { upsert: true }
    );
    return normalized;
}

export async function getAIChatUserSettings(
    mongoDb: Db,
    userId: string
): Promise<AIChatUserSettings> {
    const settings = await mongoDb.collection<AIChatMongoUserSettings>("ai_chat_user_settings").findOne({
        _id: userId,
    });
    if (!settings) return { enabled: true, freeMonthlyLimit: null };
    return {
        enabled: settings.enabled !== false,
        freeMonthlyLimit:
            typeof settings.freeMonthlyLimit === "number"
            && Number.isSafeInteger(settings.freeMonthlyLimit)
            && settings.freeMonthlyLimit >= 0
                ? settings.freeMonthlyLimit
                : null,
    };
}

export async function setAIChatUserSettings(
    mongoDb: Db,
    userId: string,
    settings: AIChatUserSettings
): Promise<AIChatUserSettings> {
    if (!userId) throw new Error("INVALID_AI_CHAT_USER_ID");
    if (typeof settings.enabled !== "boolean") throw new Error("INVALID_AI_CHAT_ENABLED");
    if (
        settings.freeMonthlyLimit !== null
        && (
            !Number.isSafeInteger(settings.freeMonthlyLimit)
            || settings.freeMonthlyLimit < 0
            || settings.freeMonthlyLimit > 10000
        )
    ) {
        throw new Error("INVALID_AI_CHAT_FREE_MONTHLY_LIMIT");
    }
    const normalized = {
        enabled: settings.enabled,
        freeMonthlyLimit: settings.freeMonthlyLimit,
    };
    await mongoDb.collection<AIChatMongoUserSettings>("ai_chat_user_settings").updateOne(
        { _id: userId },
        {
            $set: {
                enabled: normalized.enabled,
                freeMonthlyLimit: normalized.freeMonthlyLimit,
                updatedAt: new Date(),
            },
        },
        { upsert: true }
    );
    return normalized;
}

export async function getAIChatQuota(
    _db: Firestore,
    mongoDb: Db,
    userId: string
): Promise<AIChatQuota> {
    const month = getCurrentQuotaMonth();
    const [settings, userSettings, wallet, quota, profile] = await Promise.all([
        getAIChatSettings(mongoDb),
        getAIChatUserSettings(mongoDb, userId),
        getOrCreateMonkoinWallet(mongoDb, userId),
        mongoDb.collection<AIChatMongoQuota>("ai_chat_quotas").findOne({
            _id: mongoQuotaId(userId, month),
        }),
        mongoDb.collection<{ _id: string; role?: string; membershipExpiresAt?: Date | string | null }>("users").findOne({ _id: userId }),
    ]);
    const role = getEffectiveMembershipRole(profile);
    if (role === "vip") {
        return {
            enabled: false,
            unlimited: false,
            accessType: "vip",
            freeRemaining: 0,
            freeMonthlyLimit: 0,
            snowyCoins: wallet.balance,
            costPerQuestion: AI_CHAT_COST_PER_QUESTION,
        };
    }
    const unlimited = role === "svip" || role === "admin";
    if (unlimited) {
        return {
            enabled: true,
            unlimited: true,
            accessType: "unlimited",
            freeRemaining: 0,
            freeMonthlyLimit: 0,
            snowyCoins: wallet.balance,
            costPerQuestion: AI_CHAT_COST_PER_QUESTION,
        };
    }
    const enabled = settings.enabled && userSettings.enabled;
    const freeMonthlyLimit = userSettings.freeMonthlyLimit ?? settings.freeMonthlyLimit;
    const freeUsed = getInteger(quota?.freeUsed);
    return {
        enabled,
        unlimited: false,
        accessType: enabled ? "limited" : "disabled",
        freeRemaining: Math.max(0, freeMonthlyLimit - freeUsed),
        freeMonthlyLimit,
        snowyCoins: wallet.balance,
        costPerQuestion: AI_CHAT_COST_PER_QUESTION,
    };
}

export async function reserveAIChatQuestion(
    _db: Firestore,
    mongoDb: Db,
    userId: string
): Promise<AIChatReservation> {
    const month = getCurrentQuotaMonth();
    const reservationId = crypto.randomUUID();
    const [settings, userSettings, wallet, profile] = await Promise.all([
        getAIChatSettings(mongoDb),
        getAIChatUserSettings(mongoDb, userId),
        getOrCreateMonkoinWallet(mongoDb, userId),
        mongoDb.collection<{ _id: string; role?: string; membershipExpiresAt?: Date | string | null }>("users").findOne({ _id: userId }),
    ]);
    const role = getEffectiveMembershipRole(profile);
    if (role === "vip") throw new Error("AI_CHAT_VIP_RESTRICTED");
    if (role === "svip" || role === "admin") {
        return {
            userId,
            month,
            chargeType: "free",
            reservationId,
            enabled: true,
            unlimited: true,
            accessType: "unlimited",
            freeRemaining: 0,
            freeMonthlyLimit: 0,
            snowyCoins: wallet.balance,
            costPerQuestion: AI_CHAT_COST_PER_QUESTION,
        };
    }
    if (!settings.enabled || !userSettings.enabled) throw new Error("AI_CHAT_DISABLED");
    const freeMonthlyLimit = userSettings.freeMonthlyLimit ?? settings.freeMonthlyLimit;
    const quotas = mongoDb.collection<AIChatMongoQuota>("ai_chat_quotas");
    const quotaId = mongoQuotaId(userId, month);

    for (let attempt = 0; attempt < 3; attempt++) {
        const quota = await quotas.findOne({ _id: quotaId });
        const freeUsed = getInteger(quota?.freeUsed);
        if (freeUsed < freeMonthlyLimit) {
            const updated = await quotas.updateOne(
                { _id: quotaId, freeUsed: { $lt: freeMonthlyLimit } },
                {
                    $inc: { freeUsed: 1 },
                    $set: { userId, month, updatedAt: new Date() },
                    $setOnInsert: { paidQuestions: 0 },
                },
                { upsert: true }
            );
            if (updated.matchedCount === 1 || updated.upsertedCount === 1) {
                const latestWallet = await getOrCreateMonkoinWallet(mongoDb, userId);
                return {
                    userId,
                    month,
                    chargeType: "free",
                    reservationId,
                    enabled: true,
                    unlimited: false,
                    accessType: "limited",
                    freeRemaining: Math.max(0, freeMonthlyLimit - freeUsed - 1),
                    freeMonthlyLimit,
                    snowyCoins: latestWallet.balance,
                    costPerQuestion: AI_CHAT_COST_PER_QUESTION,
                };
            }
            continue;
        }

        if (wallet.balance < AI_CHAT_COST_PER_QUESTION) {
            throw new InsufficientMonkoinsError(wallet.balance);
        }

        const balance = await changeMonkoinBalance(
            mongoDb,
            userId,
            -AI_CHAT_COST_PER_QUESTION,
            `AI_CHAT:${reservationId}`,
            "ai_chat_charge"
        );
        await quotas.updateOne(
            { _id: quotaId },
            {
                $set: { userId, month, updatedAt: new Date() },
                $inc: { paidQuestions: 1 },
                $setOnInsert: { freeUsed: freeUsed },
            },
            { upsert: true }
        );
        return {
            userId,
            month,
            chargeType: "coins",
            reservationId,
            enabled: true,
            unlimited: false,
            accessType: "limited",
            freeRemaining: 0,
            freeMonthlyLimit,
            snowyCoins: balance.balance,
            costPerQuestion: AI_CHAT_COST_PER_QUESTION,
        };
    }

    throw new Error("AI_CHAT_QUOTA_CONCURRENT_UPDATE_FAILED");
}

export async function refundAIChatQuestion(
    _db: Firestore,
    mongoDb: Db,
    reservation: AIChatReservation
) {
    const refunds = mongoDb.collection<AIChatMongoRefund>("ai_chat_refunds");
    const refundClaim = await refunds.updateOne(
        { _id: reservation.reservationId },
        {
            $setOnInsert: {
                userId: reservation.userId,
                month: reservation.month,
                chargeType: reservation.chargeType,
                createdAt: new Date(),
            },
        },
        { upsert: true }
    );
    if (refundClaim.upsertedCount !== 1) return;

    const quotaId = mongoQuotaId(reservation.userId, reservation.month);
    const quotas = mongoDb.collection<AIChatMongoQuota>("ai_chat_quotas");
    if (reservation.chargeType === "free") {
        await quotas.updateOne(
            { _id: quotaId },
            { $inc: { freeUsed: -1 }, $set: { updatedAt: new Date() } }
        );
        return;
    }

    await quotas.updateOne(
        { _id: quotaId },
        { $inc: { paidQuestions: -1 }, $set: { updatedAt: new Date() } }
    );
    await changeMonkoinBalance(
        mongoDb,
        reservation.userId,
        AI_CHAT_COST_PER_QUESTION,
        `AI_CHAT_REFUND:${reservation.reservationId}`,
        "ai_chat_refund"
    );
}
