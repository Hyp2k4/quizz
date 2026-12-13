import { NextResponse } from "next/server";
import { FirebaseAdminConfigError, getFirebaseAdmin } from "@/lib/firebaseAdmin";
import { getMongoDb } from "@/lib/mongodb";
import {
    changeMonkoinBalance,
    getOrCreateMonkoinWallet,
    redeemMonkoinCode,
} from "@/services/monkoinMongoService";

export const runtime = "nodejs";

interface MongoPromoCode {
    _id: string;
    code: string;
    reward: number;
    targetUserId: string | null;
    maxRedemptions: number;
    redemptionCount: number;
    active: boolean;
    createdBy: string;
    createdAt: Date;
    claimedBy?: string[];
    creditedBy?: string[];
    notificationRead?: boolean;
}

type AuthenticatedUser = {
    uid: string;
};

interface MongoUserProfile {
    _id: string;
    uid?: string;
    role?: string;
    snowyCoins?: number;
}

async function authenticate(request: Request): Promise<AuthenticatedUser | NextResponse> {
    const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });

    try {
        const admin = getFirebaseAdmin();
        try {
            const decoded = await admin.auth.verifyIdToken(token);
            return { uid: decoded.uid };
        } catch {
            return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });
        }
    } catch (error) {
        if (error instanceof FirebaseAdminConfigError) {
            return NextResponse.json({ error: "MISSING_FIREBASE_SERVICE_ACCOUNT" }, { status: 503 });
        }
        console.error("Could not initialize Firebase Admin for Monkoins.");
        return NextResponse.json({ error: "MONKOINS_UNAVAILABLE" }, { status: 503 });
    }
}

function isResponse(value: AuthenticatedUser | NextResponse): value is NextResponse {
    return value instanceof NextResponse;
}

async function requireAdmin(request: Request): Promise<AuthenticatedUser | NextResponse> {
    const authenticated = await authenticate(request);
    if (isResponse(authenticated)) return authenticated;

    try {
        const mongoDb = await getMongoDb();
        const profile = await mongoDb.collection<MongoUserProfile>("users").findOne({ _id: authenticated.uid });
        if (profile?.role !== "admin") {
            return NextResponse.json({ error: "ADMIN_REQUIRED" }, { status: 403 });
        }
    } catch (error) {
        console.error("Could not verify Monkoins administrator:", error);
        return NextResponse.json({ error: "MONKOINS_UNAVAILABLE" }, { status: 503 });
    }
    return authenticated;
}

async function ensureWallet(user: AuthenticatedUser) {
    const mongoDb = await getMongoDb();
    const wallets = mongoDb.collection<{ _id: string; balance: number }>("monkoin_wallets");
    const existing = await wallets
        .findOne({ _id: user.uid });
    if (existing) return getOrCreateMonkoinWallet(mongoDb, user.uid);
    const profile = await mongoDb.collection<MongoUserProfile>("users").findOne({ _id: user.uid });
    const legacyBalance = profile?.snowyCoins ?? 0;
    if (!Number.isSafeInteger(legacyBalance) || legacyBalance < 0) {
        throw new Error("INVALID_LEGACY_MONKOIN_BALANCE");
    }
    return getOrCreateMonkoinWallet(
        mongoDb,
        user.uid,
        legacyBalance
    );
}

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    if (searchParams.get("scope") === "gifts") {
        const user = await authenticate(request);
        if (isResponse(user)) return user;

        try {
            const db = await getMongoDb();
            const notifications = await db.collection<MongoPromoCode>("monkoin_promo_codes")
                .find({ targetUserId: user.uid })
                .sort({ createdAt: -1 })
                .limit(50)
                .toArray();
            return NextResponse.json({
                notifications: notifications.map(code => ({
                    id: `gift_${code._id}`,
                    userId: user.uid,
                    type: "monkoin_gift",
                    title: "Bạn đã nhận được quà từ hệ thống",
                    message: `Nhập code ${code.code} để nhận ${code.reward} Monkoins.`,
                    link: `/?code=${encodeURIComponent(code.code)}`,
                    promoCode: code.code,
                    read: code.notificationRead === true,
                    createdAt: code.createdAt,
                    source: "mongodb",
                })),
            });
        } catch (error) {
            console.error("Could not load Monkoins gift notifications:", error);
            return NextResponse.json({ error: "MONKOINS_UNAVAILABLE" }, { status: 503 });
        }
    }

    if (searchParams.get("scope") === "admin") {
        const user = await requireAdmin(request);
        if (isResponse(user)) return user;

        try {
            const db = await getMongoDb();
            const codes = await db.collection<MongoPromoCode>("monkoin_promo_codes")
                .find({})
                .sort({ createdAt: -1 })
                .limit(50)
                .toArray();
            return NextResponse.json({
                codes: codes.map(({ _id, ...code }) => ({ id: _id, ...code })),
            });
        } catch (error) {
            console.error("Could not load Monkoins promo codes:", error);
            return NextResponse.json({ error: "MONKOINS_UNAVAILABLE" }, { status: 503 });
        }
    }

    const user = await authenticate(request);
    if (isResponse(user)) return user;
    try {
        const wallet = await ensureWallet(user);
        return NextResponse.json({ balance: wallet.balance });
    } catch (error) {
        console.error("Could not load Monkoins wallet:", error);
        return NextResponse.json({ error: "MONKOINS_UNAVAILABLE" }, { status: 503 });
    }
}

export async function POST(request: Request) {
    const user = await authenticate(request);
    if (isResponse(user)) return user;

    let body: Record<string, unknown>;
    try {
        body = await request.json() as Record<string, unknown>;
    } catch {
        return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
    }

    const action = body.action;
    let adminUser: AuthenticatedUser | null = null;
    if (action === "create" || action === "deactivate") {
        const authorized = await requireAdmin(request);
        if (isResponse(authorized)) return authorized;
        adminUser = authorized;
    }

    try {
        const mongoDb = await getMongoDb();

        if (action === "mark_gift_read") {
            if (typeof body.notificationId !== "string" || !/^gift_[A-Z0-9-]{5,32}$/.test(body.notificationId)) {
                return NextResponse.json({ error: "INVALID_NOTIFICATION_ID" }, { status: 400 });
            }
            const code = body.notificationId.slice("gift_".length);
            const result = await mongoDb.collection<MongoPromoCode>("monkoin_promo_codes").updateOne(
                { _id: code, targetUserId: user.uid },
                { $set: { notificationRead: true } }
            );
            if (result.matchedCount !== 1) {
                return NextResponse.json({ error: "GIFT_NOTIFICATION_NOT_FOUND" }, { status: 404 });
            }
            return NextResponse.json({ success: true });
        }

        if (action === "redeem") {
            if (typeof body.code !== "string") {
                return NextResponse.json({ error: "INVALID_PROMO_CODE_FORMAT" }, { status: 400 });
            }
            const code = body.code.trim().toUpperCase();
            if (!/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(code)) {
                return NextResponse.json({ error: "INVALID_PROMO_CODE_FORMAT" }, { status: 400 });
            }
            await ensureWallet(user);
            const redemption = await redeemMonkoinCode(mongoDb, user.uid, code);
            return NextResponse.json(redemption);
        }

        if (action === "earn") {
            const amount = body.amount;
            if (
                typeof body.eventId !== "string"
                || !/^[A-Za-z0-9:_-]{1,120}$/.test(body.eventId)
                || typeof amount !== "number"
                || !Number.isSafeInteger(amount)
                || amount < 1
                || amount > 1000
            ) {
                return NextResponse.json({ error: "INVALID_MONKOIN_REWARD" }, { status: 400 });
            }
            await ensureWallet(user);
            const change = await changeMonkoinBalance(
                mongoDb,
                user.uid,
                amount,
                `QUIZ:${user.uid}:${body.eventId}`,
                "quiz_reward"
            );
            return NextResponse.json({ balance: change.balance });
        }

        if (action === "create" || action === "deactivate") {
            if (!adminUser) return NextResponse.json({ error: "ADMIN_REQUIRED" }, { status: 403 });

            if (action === "deactivate") {
                if (typeof body.code !== "string") {
                    return NextResponse.json({ error: "INVALID_PROMO_CODE_FORMAT" }, { status: 400 });
                }
                const code = body.code.trim().toUpperCase();
                const result = await mongoDb.collection<MongoPromoCode>("monkoin_promo_codes").updateOne(
                    { _id: code },
                    { $set: { active: false } }
                );
                if (result.matchedCount !== 1) {
                    return NextResponse.json({ error: "PROMO_CODE_NOT_FOUND" }, { status: 404 });
                }
                return NextResponse.json({ success: true });
            }

            const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
            const reward = body.reward;
            const maxRedemptions = body.maxRedemptions;
            const targetUserId = body.targetUserId === null ? null : body.targetUserId;
            if (!/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(code) || code.length < 5 || code.length > 32) {
                return NextResponse.json({ error: "INVALID_PROMO_CODE_FORMAT" }, { status: 400 });
            }
            if (typeof reward !== "number" || !Number.isSafeInteger(reward) || reward < 1 || reward > 1_000_000) {
                return NextResponse.json({ error: "INVALID_MONKOIN_REWARD" }, { status: 400 });
            }
            if (
                typeof maxRedemptions !== "number"
                || !Number.isSafeInteger(maxRedemptions)
                || maxRedemptions < 1
                || maxRedemptions > 100_000
            ) {
                return NextResponse.json({ error: "INVALID_REDEMPTION_LIMIT" }, { status: 400 });
            }
            if (targetUserId !== null && (typeof targetUserId !== "string" || !targetUserId)) {
                return NextResponse.json({ error: "INVALID_RECIPIENT" }, { status: 400 });
            }

            const createdAt = new Date();
            try {
                await mongoDb.collection<MongoPromoCode>("monkoin_promo_codes").insertOne({
                    _id: code,
                    code,
                    reward,
                    targetUserId,
                    maxRedemptions: targetUserId ? 1 : maxRedemptions,
                    redemptionCount: 0,
                    active: true,
                    createdBy: adminUser.uid,
                    createdAt,
                    claimedBy: [],
                    creditedBy: [],
                    ...(targetUserId ? { notificationRead: false } : {}),
                });
            } catch (error) {
                if (error && typeof error === "object" && "code" in error && error.code === 11000) {
                    return NextResponse.json({ error: "PROMO_CODE_ALREADY_EXISTS" }, { status: 409 });
                }
                throw error;
            }

            return NextResponse.json({ code });
        }

        return NextResponse.json({ error: "INVALID_ACTION" }, { status: 400 });
    } catch (error) {
        const errorCode = error instanceof Error ? error.message : "MONKOINS_OPERATION_FAILED";
        const status = errorCode === "PROMO_CODE_NOT_FOUND"
            || errorCode === "RECIPIENT_NOT_FOUND"
            || errorCode === "GIFT_NOTIFICATION_NOT_FOUND" ? 404
            : errorCode === "NOT_ENOUGH_MONKOINS" ? 402
                : errorCode === "PURCHASE_IN_PROGRESS"
                    || errorCode === "PURCHASE_ID_CONFLICT"
                    || errorCode === "PROMO_CODE_ALREADY_EXISTS"
                    || errorCode === "PROMO_CODE_RETRY" ? 409
                    : errorCode.startsWith("PROMO_CODE_") || errorCode.startsWith("INVALID_")
                        || errorCode === "MONKOIN_BALANCE_LIMIT" ? 400
                    : 503;
        if (status === 503) console.error("Monkoins operation failed:", error);
        const knownError = status === 503 ? "MONKOINS_OPERATION_FAILED" : errorCode;
        return NextResponse.json({ error: knownError }, { status });
    }
}
