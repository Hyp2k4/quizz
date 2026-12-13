import { FieldValue, Firestore } from "firebase-admin/firestore";
import { Db } from "mongodb";
import { changeMonkoinBalance, getOrCreateMonkoinWallet } from "@/services/monkoinMongoService";

export const AI_CHAT_FREE_MONTHLY_QUESTIONS = 10;
export const AI_CHAT_COST_PER_QUESTION = 100;

export interface AIChatQuota {
    freeRemaining: number;
    freeMonthlyLimit: number;
    snowyCoins: number;
    costPerQuestion: number;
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

function userRef(db: Firestore, userId: string) {
    return db.collection("users").doc(userId);
}

function quotaRef(db: Firestore, userId: string, month: string) {
    return db.collection("ai_chat_quotas").doc(userId).collection("months").doc(month);
}

export async function getAIChatQuota(
    db: Firestore,
    mongoDb: Db,
    userId: string
): Promise<AIChatQuota> {
    const month = getCurrentQuotaMonth();
    const [userSnapshot, quotaSnapshot] = await Promise.all([
        userRef(db, userId).get(),
        quotaRef(db, userId, month).get(),
    ]);

    if (!userSnapshot.exists) throw new MissingUserProfileError();
    const wallet = await getOrCreateMonkoinWallet(
        mongoDb,
        userId,
        getInteger(userSnapshot.data()?.snowyCoins)
    );
    const freeUsed = getInteger(quotaSnapshot.data()?.freeUsed);
    return {
        freeRemaining: Math.max(0, AI_CHAT_FREE_MONTHLY_QUESTIONS - freeUsed),
        freeMonthlyLimit: AI_CHAT_FREE_MONTHLY_QUESTIONS,
        snowyCoins: wallet.balance,
        costPerQuestion: AI_CHAT_COST_PER_QUESTION,
    };
}

export async function reserveAIChatQuestion(
    db: Firestore,
    mongoDb: Db,
    userId: string
): Promise<AIChatReservation> {
    const month = getCurrentQuotaMonth();
    const profileRef = userRef(db, userId);
    const monthlyQuotaRef = quotaRef(db, userId, month);
    const reservationId = crypto.randomUUID();
    const [profileSnapshot, wallet] = await Promise.all([
        profileRef.get(),
        getAIChatQuota(db, mongoDb, userId),
    ]);
    if (!profileSnapshot.exists) throw new MissingUserProfileError();

    const reservation = await db.runTransaction(async (transaction) => {
        const [profileSnapshot, quotaSnapshot] = await Promise.all([
            transaction.get(profileRef),
            transaction.get(monthlyQuotaRef),
        ]);
        if (!profileSnapshot.exists) throw new MissingUserProfileError();

        const freeUsed = getInteger(quotaSnapshot.data()?.freeUsed);
        const snowyCoins = wallet.snowyCoins;
        const freeRemaining = Math.max(0, AI_CHAT_FREE_MONTHLY_QUESTIONS - freeUsed);

        if (freeRemaining > 0) {
            transaction.set(monthlyQuotaRef, {
                freeUsed: freeUsed + 1,
                updatedAt: FieldValue.serverTimestamp(),
            }, { merge: true });
            return {
                userId,
                month,
                chargeType: "free" as const,
                reservationId,
                freeRemaining: freeRemaining - 1,
                freeMonthlyLimit: AI_CHAT_FREE_MONTHLY_QUESTIONS,
                snowyCoins,
                costPerQuestion: AI_CHAT_COST_PER_QUESTION,
            };
        }

        if (snowyCoins < AI_CHAT_COST_PER_QUESTION) {
            throw new InsufficientMonkoinsError(snowyCoins);
        }

        transaction.set(monthlyQuotaRef, {
            paidQuestions: FieldValue.increment(1),
            updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
        return {
            userId,
            month,
            chargeType: "coins" as const,
            reservationId,
            freeRemaining: 0,
            freeMonthlyLimit: AI_CHAT_FREE_MONTHLY_QUESTIONS,
            snowyCoins,
            costPerQuestion: AI_CHAT_COST_PER_QUESTION,
        };
    });

    if (reservation.chargeType === "free") return reservation;

    try {
        const balance = await changeMonkoinBalance(
            mongoDb,
            userId,
            -AI_CHAT_COST_PER_QUESTION,
            `AI_CHAT:${reservationId}`,
            "ai_chat_charge"
        );
        return { ...reservation, snowyCoins: balance.balance };
    } catch (error) {
        await db.runTransaction(async transaction => {
            const quotaSnapshot = await transaction.get(monthlyQuotaRef);
            transaction.set(monthlyQuotaRef, {
                paidQuestions: Math.max(0, getInteger(quotaSnapshot.data()?.paidQuestions) - 1),
                updatedAt: FieldValue.serverTimestamp(),
            }, { merge: true });
        });
        throw error;
    }
}

export async function refundAIChatQuestion(
    db: Firestore,
    mongoDb: Db,
    reservation: AIChatReservation
) {
    const monthlyQuotaRef = quotaRef(db, reservation.userId, reservation.month);

    await db.runTransaction(async (transaction) => {
        const refundRef = db.collection("ai_chat_refunds").doc(reservation.reservationId);
        const [quotaSnapshot, refundSnapshot] = await Promise.all([
            transaction.get(monthlyQuotaRef),
            transaction.get(refundRef),
        ]);
        if (refundSnapshot.exists) return;
        const quota = quotaSnapshot.data() || {};

        if (reservation.chargeType === "free") {
            transaction.set(monthlyQuotaRef, {
                freeUsed: Math.max(0, getInteger(quota.freeUsed) - 1),
                updatedAt: FieldValue.serverTimestamp(),
            }, { merge: true });
            transaction.create(refundRef, { userId: reservation.userId, createdAt: FieldValue.serverTimestamp() });
            return;
        }

        transaction.set(monthlyQuotaRef, {
            paidQuestions: Math.max(0, getInteger(quota.paidQuestions) - 1),
            updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
        transaction.create(refundRef, { userId: reservation.userId, createdAt: FieldValue.serverTimestamp() });
    });

    if (reservation.chargeType === "coins") {
        await changeMonkoinBalance(
            mongoDb,
            reservation.userId,
            AI_CHAT_COST_PER_QUESTION,
            `AI_CHAT_REFUND:${reservation.reservationId}`,
            "ai_chat_refund"
        );
    }
}
