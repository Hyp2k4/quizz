import "server-only";
import { Db } from "mongodb";

interface MonkoinWallet {
    _id: string;
    balance: number;
    processedTransactionIds?: string[];
    recentTransactions?: Array<{ id: string; delta: number; type: string; createdAt: Date }>;
    createdAt: Date;
    updatedAt: Date;
}

interface MonkoinPromoCode {
    _id: string;
    code: string;
    reward: number;
    targetUserId: string | null;
    maxRedemptions: number;
    redemptionCount: number;
    active: boolean;
    claimedBy?: string[];
    creditedBy?: string[];
}

export interface MonkoinBalanceChange {
    balance: number;
    alreadyApplied: boolean;
}

export interface MonkoinCodeRedemption {
    reward: number;
    alreadyRedeemed: boolean;
}

export async function getOrCreateMonkoinWallet(db: Db, userId: string, legacyBalance = 0): Promise<MonkoinWallet> {
    if (!Number.isSafeInteger(legacyBalance) || legacyBalance < 0) {
        throw new Error("INVALID_LEGACY_MONKOIN_BALANCE");
    }

    const wallets = db.collection<MonkoinWallet>("monkoin_wallets");
    await wallets.updateOne(
        { _id: userId },
        {
            $setOnInsert: {
                balance: legacyBalance,
                processedTransactionIds: [],
                recentTransactions: [],
                createdAt: new Date(),
                updatedAt: new Date(),
            },
        },
        { upsert: true }
    );

    const wallet = await wallets.findOne({ _id: userId });
    if (!wallet || !Number.isSafeInteger(wallet.balance) || wallet.balance < 0) {
        throw new Error("INVALID_MONKOIN_WALLET");
    }
    return wallet;
}

export async function changeMonkoinBalance(
    db: Db,
    userId: string,
    delta: number,
    transactionId: string,
    type: string
): Promise<MonkoinBalanceChange> {
    if (!Number.isSafeInteger(delta) || delta === 0) throw new Error("INVALID_MONKOIN_DELTA");
    if (!transactionId || transactionId.length > 160) throw new Error("INVALID_TRANSACTION_ID");

    const wallets = db.collection<MonkoinWallet>("monkoin_wallets");
    const balanceFilter = delta < 0
        ? { $gte: Math.abs(delta) }
        : { $lte: Number.MAX_SAFE_INTEGER - delta };
    const updated = await wallets.updateOne(
        {
            _id: userId,
            processedTransactionIds: { $ne: transactionId },
            balance: balanceFilter,
        },
        {
            $inc: { balance: delta },
            $set: { updatedAt: new Date() },
            $push: {
                processedTransactionIds: {
                    $each: [transactionId],
                    $slice: -5000,
                },
                recentTransactions: {
                    $each: [{ id: transactionId, delta, type, createdAt: new Date() }],
                    $slice: -1000,
                },
            },
        }
    );

    if (updated.matchedCount === 1) {
        const wallet = await wallets.findOne({ _id: userId });
        if (!wallet) throw new Error("MONKOIN_WALLET_NOT_FOUND");
        return { balance: wallet.balance, alreadyApplied: false };
    }

    const wallet = await wallets.findOne({ _id: userId });
    if (!wallet) throw new Error("MONKOIN_WALLET_NOT_FOUND");
    if (wallet.processedTransactionIds?.includes(transactionId)) {
        return { balance: wallet.balance, alreadyApplied: true };
    }
    if (delta < 0 && wallet.balance < Math.abs(delta)) throw new Error("NOT_ENOUGH_MONKOINS");
    if (delta > 0 && wallet.balance > Number.MAX_SAFE_INTEGER - delta) {
        throw new Error("MONKOIN_BALANCE_LIMIT");
    }
    throw new Error("MONKOIN_CONCURRENT_UPDATE_FAILED");
}

export async function redeemMonkoinCode(db: Db, userId: string, code: string): Promise<MonkoinCodeRedemption> {
    const promoCodes = db.collection<MonkoinPromoCode>("monkoin_promo_codes");
    const promo = await promoCodes.findOne({ _id: code });
    if (!promo) throw new Error("PROMO_CODE_NOT_FOUND");

    const transactionId = `PROMO:${userId}:${code}`;
    const wallets = db.collection<MonkoinWallet>("monkoin_wallets");
    const priorWallet = await wallets.findOne({ _id: userId });
    const wasClaimed = promo.claimedBy?.includes(userId) === true;

    if (promo.creditedBy?.includes(userId)) {
        return { reward: 0, alreadyRedeemed: true };
    }
    const alreadyCredited = priorWallet?.processedTransactionIds?.includes(transactionId) === true;
    if (wasClaimed && alreadyCredited) {
        await promoCodes.updateOne({ _id: code }, { $addToSet: { creditedBy: userId } });
        return { reward: 0, alreadyRedeemed: true };
    }
    if (!wasClaimed) {
        if (promo.active !== true) throw new Error("PROMO_CODE_INACTIVE");
        if (promo.targetUserId && promo.targetUserId !== userId) {
            throw new Error("PROMO_CODE_NOT_FOR_YOU");
        }
        if (
            !Number.isSafeInteger(promo.reward) || promo.reward < 1
            || !Number.isSafeInteger(promo.maxRedemptions) || promo.maxRedemptions < 1
            || !Number.isSafeInteger(promo.redemptionCount) || promo.redemptionCount < 0
        ) {
            throw new Error("INVALID_PROMO_CODE");
        }
        if (promo.redemptionCount >= promo.maxRedemptions) {
            throw new Error("PROMO_CODE_EXHAUSTED");
        }

        const claim = await promoCodes.updateOne(
            {
                _id: code,
                active: true,
                redemptionCount: promo.redemptionCount,
                claimedBy: { $ne: userId },
            },
            {
                $inc: { redemptionCount: 1 },
                $addToSet: { claimedBy: userId },
            }
        );

        if (claim.modifiedCount !== 1) {
            const latestPromo = await promoCodes.findOne({ _id: code });
            if (!latestPromo) throw new Error("PROMO_CODE_NOT_FOUND");
            if (!latestPromo.claimedBy?.includes(userId)) {
                if (!latestPromo.active) throw new Error("PROMO_CODE_INACTIVE");
                if (latestPromo.redemptionCount >= latestPromo.maxRedemptions) {
                    throw new Error("PROMO_CODE_EXHAUSTED");
                }
                throw new Error("PROMO_CODE_RETRY");
            }
            if (priorWallet?.processedTransactionIds?.includes(transactionId)) {
                await promoCodes.updateOne({ _id: code }, { $addToSet: { creditedBy: userId } });
                return { reward: 0, alreadyRedeemed: true };
            }
        }
    }

    const reward = promo.reward;
    if (!Number.isSafeInteger(reward) || reward < 1) throw new Error("INVALID_PROMO_CODE");
    const change = await changeMonkoinBalance(
        db,
        userId,
        reward,
        transactionId,
        "promo_redemption"
    );
    await promoCodes.updateOne(
        { _id: code, claimedBy: userId },
        { $addToSet: { creditedBy: userId } }
    );
    return {
        reward: change.alreadyApplied ? 0 : reward,
        alreadyRedeemed: change.alreadyApplied,
    };
}
