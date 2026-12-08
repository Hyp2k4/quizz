import { FieldValue, Firestore } from "firebase-admin/firestore";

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
}

export class InsufficientSnowyCoinsError extends Error {
    constructor(public readonly balance: number) {
        super("Not enough Snowy Coins for an AI chat question.");
        this.name = "InsufficientSnowyCoinsError";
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

export async function getAIChatQuota(db: Firestore, userId: string): Promise<AIChatQuota> {
    const month = getCurrentQuotaMonth();
    const [userSnapshot, quotaSnapshot] = await Promise.all([
        userRef(db, userId).get(),
        quotaRef(db, userId, month).get(),
    ]);

    if (!userSnapshot.exists) throw new MissingUserProfileError();
    const freeUsed = getInteger(quotaSnapshot.data()?.freeUsed);
    return {
        freeRemaining: Math.max(0, AI_CHAT_FREE_MONTHLY_QUESTIONS - freeUsed),
        freeMonthlyLimit: AI_CHAT_FREE_MONTHLY_QUESTIONS,
        snowyCoins: getInteger(userSnapshot.data()?.snowyCoins),
        costPerQuestion: AI_CHAT_COST_PER_QUESTION,
    };
}

export async function reserveAIChatQuestion(db: Firestore, userId: string): Promise<AIChatReservation> {
    const month = getCurrentQuotaMonth();
    const profileRef = userRef(db, userId);
    const monthlyQuotaRef = quotaRef(db, userId, month);

    return db.runTransaction(async (transaction) => {
        const [profileSnapshot, quotaSnapshot] = await Promise.all([
            transaction.get(profileRef),
            transaction.get(monthlyQuotaRef),
        ]);
        if (!profileSnapshot.exists) throw new MissingUserProfileError();

        const freeUsed = getInteger(quotaSnapshot.data()?.freeUsed);
        const snowyCoins = getInteger(profileSnapshot.data()?.snowyCoins);
        const freeRemaining = Math.max(0, AI_CHAT_FREE_MONTHLY_QUESTIONS - freeUsed);

        if (freeRemaining > 0) {
            transaction.set(monthlyQuotaRef, {
                freeUsed: freeUsed + 1,
                updatedAt: FieldValue.serverTimestamp(),
            }, { merge: true });
            return {
                userId,
                month,
                chargeType: "free",
                freeRemaining: freeRemaining - 1,
                freeMonthlyLimit: AI_CHAT_FREE_MONTHLY_QUESTIONS,
                snowyCoins,
                costPerQuestion: AI_CHAT_COST_PER_QUESTION,
            };
        }

        if (snowyCoins < AI_CHAT_COST_PER_QUESTION) {
            throw new InsufficientSnowyCoinsError(snowyCoins);
        }

        transaction.update(profileRef, { snowyCoins: snowyCoins - AI_CHAT_COST_PER_QUESTION });
        transaction.set(monthlyQuotaRef, {
            paidQuestions: FieldValue.increment(1),
            updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
        return {
            userId,
            month,
            chargeType: "coins",
            freeRemaining: 0,
            freeMonthlyLimit: AI_CHAT_FREE_MONTHLY_QUESTIONS,
            snowyCoins: snowyCoins - AI_CHAT_COST_PER_QUESTION,
            costPerQuestion: AI_CHAT_COST_PER_QUESTION,
        };
    });
}

export async function refundAIChatQuestion(db: Firestore, reservation: AIChatReservation) {
    const monthlyQuotaRef = quotaRef(db, reservation.userId, reservation.month);
    const profileRef = userRef(db, reservation.userId);

    await db.runTransaction(async (transaction) => {
        const [quotaSnapshot, profileSnapshot] = await Promise.all([
            transaction.get(monthlyQuotaRef),
            reservation.chargeType === "coins" ? transaction.get(profileRef) : Promise.resolve(null),
        ]);
        const quota = quotaSnapshot.data() || {};

        if (reservation.chargeType === "free") {
            transaction.set(monthlyQuotaRef, {
                freeUsed: Math.max(0, getInteger(quota.freeUsed) - 1),
                updatedAt: FieldValue.serverTimestamp(),
            }, { merge: true });
            return;
        }

        if (!profileSnapshot?.exists) throw new MissingUserProfileError();
        const balance = getInteger(profileSnapshot.data()?.snowyCoins);
        transaction.update(profileRef, { snowyCoins: balance + AI_CHAT_COST_PER_QUESTION });
        transaction.set(monthlyQuotaRef, {
            paidQuestions: Math.max(0, getInteger(quota.paidQuestions) - 1),
            updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
    });
}
