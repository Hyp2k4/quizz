import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { FirebaseAdminConfigError, getFirebaseAdmin, isConfiguredAdminEmail } from "@/lib/firebaseAdmin";
import { getMongoDb } from "@/lib/mongodb";
import {
    ALL_MONKOIN_TOP_UP_PACKAGES,
    isMonkoinTopUpPackageId,
    MONKOIN_TOP_UP_PACKAGES,
    type MonkoinTopUpPackageId,
} from "@/lib/monkoinShop";
import {
    changeMonkoinBalance,
    getOrCreateMonkoinWallet,
    redeemMonkoinCode,
} from "@/services/monkoinMongoService";
import { sendPaymentRequestEmail } from "@/lib/mail";
import { DEFAULT_MEMBERSHIP_PACKAGES, MembershipPackage } from "@/lib/membershipPackages";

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
    paymentRequestId?: string;
}

type AuthenticatedUser = {
    uid: string;
    email?: string;
    emailVerified: boolean;
    displayName?: string;
};

type PaymentRequestStatus = "pending" | "processing" | "approved" | "rejected";

interface MongoPaymentRequest {
    _id: string;
    userId: string;
    userEmail: string;
    userEmailVerified?: boolean;
    isAdminAtRequest?: boolean;
    userName: string;
    packageId: string;
    amount: number;
    coins: number;
    tier?: "vip" | "svip";
    durationDays?: number;
    membershipExpiresAt?: Date;
    membershipTier?: "vip" | "svip";
    transferReference: string;
    voucherCode: string;
    status: PaymentRequestStatus;
    createdAt: Date;
    updatedAt: Date;
    reviewedAt?: Date;
    reviewedBy?: string;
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
            return {
                uid: decoded.uid,
                email: decoded.email,
                emailVerified: decoded.email_verified === true,
                displayName: decoded.name,
            };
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
        const users = mongoDb.collection<MongoUserProfile>("users");
        const profile = await users.findOne({ $or: [{ _id: authenticated.uid }, { uid: authenticated.uid }] });
        if (profile?.role === "admin") return authenticated;

        if (isConfiguredAdminEmail(authenticated.email, authenticated.emailVerified)) {
            await users.updateOne(
                { _id: authenticated.uid },
                { $set: { role: "admin", uid: authenticated.uid, updatedAt: new Date() } },
                { upsert: true }
            );
            return authenticated;
        }
        return NextResponse.json({ error: "ADMIN_REQUIRED" }, { status: 403 });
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

function generatePaymentVoucherCode() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = randomBytes(10);
    const suffix = Array.from(bytes, value => alphabet[value % alphabet.length]).join("");
    return `MONKO-${suffix}`;
}

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    if (searchParams.get("scope") === "payment_stats") {
        const user = await requireAdmin(request);
        if (isResponse(user)) return user;

        try {
            const db = await getMongoDb();
            const requests = db.collection<MongoPaymentRequest>("monkoin_payment_requests");
            const [revenueGroups, recentRequests, totalRequests] = await Promise.all([
                requests.aggregate<{
                    _id: "vip" | "svip" | "monkoins";
                    revenue: number;
                    count: number;
                }>([
                    { $match: { status: "approved" } },
                    {
                        $project: {
                            category: {
                                $switch: {
                                    branches: [
                                        { case: { $eq: ["$tier", "vip"] }, then: "vip" },
                                        { case: { $eq: ["$tier", "svip"] }, then: "svip" },
                                        { case: { $regexMatch: { input: { $ifNull: ["$packageId", ""] }, regex: "^vip-" } }, then: "vip" },
                                        { case: { $regexMatch: { input: { $ifNull: ["$packageId", ""] }, regex: "^svip-" } }, then: "svip" },
                                        { case: { $in: ["$packageId", ["starter", "popular", "value", "day-3", "day-5", "day-7", "month-3", "month-6", "year-1"]] }, then: "monkoins" },
                                    ],
                                    default: "monkoins",
                                },
                            },
                            amount: {
                                $convert: {
                                    input: "$amount",
                                    to: "double",
                                    onError: 0,
                                    onNull: 0,
                                },
                            },
                        },
                    },
                    { $group: { _id: "$category", revenue: { $sum: "$amount" }, count: { $sum: 1 } } },
                ]).toArray(),
                requests.find({})
                    .sort({ createdAt: -1 })
                    .limit(200)
                    .toArray(),
                requests.countDocuments({}),
            ]);
            const summary = {
                totalRevenue: 0,
                approvedCount: 0,
                vip: { revenue: 0, count: 0 },
                svip: { revenue: 0, count: 0 },
                monkoins: { revenue: 0, count: 0 },
            };
            for (const group of revenueGroups) {
                summary[group._id] = { revenue: group.revenue, count: group.count };
                summary.totalRevenue += group.revenue;
                summary.approvedCount += group.count;
            }
            return NextResponse.json({
                summary,
                totalRequests,
                requests: recentRequests.map(({ _id, voucherCode, ...paymentRequest }) => ({
                    id: _id,
                    ...paymentRequest,
                    ...(paymentRequest.status === "approved"
                        && !paymentRequest.tier
                        && !paymentRequest.packageId.startsWith("vip-")
                        && !paymentRequest.packageId.startsWith("svip-")
                        ? { promoCode: voucherCode }
                        : {}),
                })),
            });
        } catch (error) {
            console.error("Could not load payment revenue statistics:", error);
            return NextResponse.json({ error: "MONKOINS_UNAVAILABLE" }, { status: 503 });
        }
    }

    if (searchParams.get("scope") === "payment_requests") {
        const user = await requireAdmin(request);
        if (isResponse(user)) return user;

        try {
            const db = await getMongoDb();
            const requests = await db.collection<MongoPaymentRequest>("monkoin_payment_requests")
                .find({})
                .sort({ createdAt: -1 })
                .limit(100)
                .toArray();
            return NextResponse.json({
                requests: requests.map(({ _id, voucherCode, ...paymentRequest }) => ({
                    id: _id,
                    ...paymentRequest,
                    ...(paymentRequest.status === "approved"
                        && !paymentRequest.tier
                        && !paymentRequest.packageId.startsWith("vip-")
                        && !paymentRequest.packageId.startsWith("svip-")
                        ? { promoCode: voucherCode }
                        : {}),
                })),
            });
        } catch (error) {
            console.error("Could not load Monkoins payment requests:", error);
            return NextResponse.json({ error: "MONKOINS_UNAVAILABLE" }, { status: 503 });
        }
    }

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
    if (action === "create" || action === "deactivate" || action === "review_payment_request") {
        const authorized = await requireAdmin(request);
        if (isResponse(authorized)) return authorized;
        adminUser = authorized;
    }

    try {
        const mongoDb = await getMongoDb();

        if (action === "request_payment") {
            const transferReference = typeof body.transferReference === "string"
                ? body.transferReference.trim().toUpperCase()
                : "";
            const monkoinPackage = isMonkoinTopUpPackageId(body.packageId)
                ? MONKOIN_TOP_UP_PACKAGES.find(item => item.id === body.packageId)
                : undefined;
            const membershipPackage = typeof body.packageId === "string"
                ? DEFAULT_MEMBERSHIP_PACKAGES.find(item => item.id === body.packageId)
                : undefined;
            let packageItem: { id: string; price: number; coins: number; label: string } | undefined = monkoinPackage
                ? { ...monkoinPackage }
                : undefined;
            let membershipItem: MembershipPackage | undefined;

            if (membershipPackage) {
                const config = await mongoDb.collection<{ _id: string; packages: Record<string, { price: number; active: boolean }> }>("membership_package_config")
                    .findOne({ _id: "current" });
                const override = config?.packages[membershipPackage.id];
                if (override && !override.active) {
                    return NextResponse.json({ error: "MEMBERSHIP_PACKAGE_INACTIVE" }, { status: 409 });
                }
                membershipItem = { ...membershipPackage, price: override?.price ?? membershipPackage.price };
                packageItem = {
                    id: membershipItem.id,
                    price: membershipItem.price,
                    coins: 0,
                    label: membershipItem.label,
                };
            }
            const referencePrefix = `MQ${user.uid.slice(0, 6).toUpperCase()}`;
            const referenceSuffix = transferReference.startsWith(referencePrefix)
                ? transferReference.slice(referencePrefix.length)
                : "";
            if (!packageItem || !/^[A-F0-9]{10}$/.test(referenceSuffix)) {
                return NextResponse.json({ error: "INVALID_PAYMENT_REQUEST" }, { status: 400 });
            }

            const requests = mongoDb.collection<MongoPaymentRequest>("monkoin_payment_requests");
            const userProfile = await mongoDb.collection<MongoUserProfile>("users")
                .findOne({ $or: [{ _id: user.uid }, { uid: user.uid }] });
            const isAdminAtRequest = userProfile?.role === "admin"
                || isConfiguredAdminEmail(user.email, user.emailVerified);
            if (isConfiguredAdminEmail(user.email, user.emailVerified)) {
                await mongoDb.collection<MongoUserProfile>("users").updateOne(
                    { _id: user.uid },
                    { $set: { role: "admin", uid: user.uid, updatedAt: new Date() } },
                    { upsert: true }
                );
            }
            const requestRecord: MongoPaymentRequest = {
                _id: transferReference,
                userId: user.uid,
                userEmail: user.email || "",
                userEmailVerified: user.emailVerified,
                isAdminAtRequest,
                userName: user.displayName || user.email || "Học viên",
                packageId: packageItem.id,
                amount: packageItem.price,
                coins: packageItem.coins,
                ...(membershipItem ? { tier: membershipItem.tier, durationDays: membershipItem.durationDays } : {}),
                transferReference,
                voucherCode: generatePaymentVoucherCode(),
                status: "pending",
                createdAt: new Date(),
                updatedAt: new Date(),
            };
            try {
                await requests.insertOne(requestRecord);
                try {
                    const firebaseAdmin = getFirebaseAdmin();
                    const admins = await firebaseAdmin.db.collection("users").where("role", "==", "admin").get();
                    await Promise.all(admins.docs.map(adminDoc => firebaseAdmin.db.collection("notifications").add({
                        userId: adminDoc.id,
                        type: "payment_request",
                        title: "Yêu cầu thanh toán mới",
                        message: `${requestRecord.userName} đã gửi yêu cầu ${packageItem.label}: ${packageItem.price.toLocaleString("vi-VN")}đ. Mã: ${transferReference}`,
                        link: "/admin/dashboard",
                        read: false,
                        createdAt: new Date(),
                    })));
                } catch (error) {
                    console.error("Could not create admin payment notifications:", error);
                }
                const emailResult = await sendPaymentRequestEmail({
                    userName: requestRecord.userName,
                    userEmail: requestRecord.userEmail,
                    packageLabel: packageItem.label,
                    amount: packageItem.price,
                    coins: packageItem.coins,
                    transferReference,
                    requestId: requestRecord._id,
                });
                if (!emailResult.success) {
                    console.error("Payment request was saved but email notification was not sent:", emailResult.error);
                }
                return NextResponse.json({ requestId: requestRecord._id, status: requestRecord.status });
            } catch (error) {
                if (error && typeof error === "object" && "code" in error && error.code === 11000) {
                    const existing = await requests.findOne({ _id: transferReference });
                    if (
                        existing?.userId === user.uid
                        && existing.packageId === packageItem.id
                        && (existing.status === "pending" || existing.status === "processing")
                    ) {
                        return NextResponse.json({
                            requestId: existing._id,
                            status: existing.status,
                            alreadySubmitted: true,
                        });
                    }
                    return NextResponse.json({ error: "PAYMENT_REQUEST_ALREADY_EXISTS" }, { status: 409 });
                }
                throw error;
            }
        }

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

        if (action === "review_payment_request") {
            if (!adminUser) return NextResponse.json({ error: "ADMIN_REQUIRED" }, { status: 403 });
            const requestId = typeof body.requestId === "string" ? body.requestId : "";
            const decision = body.decision;
            if (!/^[A-Z0-9_-]{8,64}$/.test(requestId) || (decision !== "approve" && decision !== "reject")) {
                return NextResponse.json({ error: "INVALID_PAYMENT_REVIEW" }, { status: 400 });
            }

            const requests = mongoDb.collection<MongoPaymentRequest>("monkoin_payment_requests");
            const requestRecord = await requests.findOne({ _id: requestId });
            if (!requestRecord) {
                return NextResponse.json({ error: "PAYMENT_REQUEST_NOT_FOUND" }, { status: 404 });
            }

            if (decision === "reject") {
                if (requestRecord.status === "rejected") {
                    return NextResponse.json({ status: "rejected" });
                }
                const rejected = await requests.updateOne(
                    { _id: requestId, status: "pending" },
                    {
                        $set: {
                            status: "rejected",
                            reviewedBy: adminUser.uid,
                            reviewedAt: new Date(),
                            updatedAt: new Date(),
                        },
                    }
                );
                if (rejected.modifiedCount !== 1) {
                    return NextResponse.json({ error: "PAYMENT_REQUEST_ALREADY_REVIEWED" }, { status: 409 });
                }
                return NextResponse.json({ status: "rejected" });
            }

            if (requestRecord.status === "approved") {
                await mongoDb.collection<MongoPromoCode>("monkoin_promo_codes").updateOne(
                    { _id: requestRecord.voucherCode, paymentRequestId: requestId },
                    { $set: { active: true } }
                );
                return NextResponse.json({ status: "approved", promoCode: requestRecord.voucherCode });
            }
            if (requestRecord.status === "rejected") {
                return NextResponse.json({ error: "PAYMENT_REQUEST_ALREADY_REVIEWED" }, { status: 409 });
            }

            if (requestRecord.tier && requestRecord.durationDays) {
                const userProfile = await mongoDb.collection<{
                    _id: string;
                    role?: string;
                    membershipExpiresAt?: Date;
                    membershipTier?: "vip" | "svip";
                }>("users").findOne({ _id: requestRecord.userId });
                const existingExpiry = userProfile?.membershipExpiresAt
                    ? new Date(userProfile.membershipExpiresAt)
                    : null;
                const canExtend = (userProfile?.role === requestRecord.tier || userProfile?.membershipTier === requestRecord.tier)
                    && existingExpiry
                    && existingExpiry.getTime() > Date.now();
                const expiresAt = canExtend
                    ? new Date(existingExpiry.getTime() + requestRecord.durationDays * 24 * 60 * 60 * 1000)
                    : new Date(Date.now() + requestRecord.durationDays * 24 * 60 * 60 * 1000);
                const effectiveRole = userProfile?.role === "admin" || requestRecord.isAdminAtRequest === true
                    ? "admin"
                    : requestRecord.tier;
                await mongoDb.collection<{ _id: string; role?: string; membershipExpiresAt?: Date; membershipTier?: "vip" | "svip" }>("users").updateOne(
                    { _id: requestRecord.userId },
                    { $set: { role: effectiveRole, membershipTier: requestRecord.tier, membershipExpiresAt: expiresAt, updatedAt: new Date() } },
                    { upsert: true }
                );
                try {
                    await getFirebaseAdmin().db.collection("users").doc(requestRecord.userId).set(
                        { role: effectiveRole, membershipTier: requestRecord.tier, membershipExpiresAt: expiresAt },
                        { merge: true }
                    );
                } catch (error) {
                    console.error("Could not sync membership role to Firestore:", error);
                }
                await requests.updateOne(
                    { _id: requestId },
                    {
                        $set: {
                            status: "approved",
                            reviewedBy: adminUser.uid,
                            reviewedAt: new Date(),
                            updatedAt: new Date(),
                            membershipExpiresAt: expiresAt,
                        },
                    }
                );
                return NextResponse.json({ status: "approved" });
            }

            if (requestRecord.status === "pending") {
                const reserved = await requests.updateOne(
                    { _id: requestId, status: "pending" },
                    {
                        $set: {
                            status: "processing",
                            reviewedBy: adminUser.uid,
                            updatedAt: new Date(),
                        },
                    }
                );
                if (reserved.modifiedCount !== 1) {
                    const latest = await requests.findOne({ _id: requestId });
                    if (latest?.status === "approved" && latest.voucherCode) {
                        return NextResponse.json({ status: "approved", promoCode: latest.voucherCode });
                    }
                    if (latest?.status !== "processing") {
                        return NextResponse.json({ error: "PAYMENT_REQUEST_ALREADY_REVIEWED" }, { status: 409 });
                    }
                }
            }

            const packageItem = ALL_MONKOIN_TOP_UP_PACKAGES.find(item => item.id === requestRecord.packageId);
            if (!packageItem || packageItem.price !== requestRecord.amount || packageItem.coins !== requestRecord.coins) {
                await requests.updateOne(
                    { _id: requestId, status: "processing" },
                    { $set: { status: "pending", updatedAt: new Date() }, $unset: { reviewedBy: "", reviewedAt: "" } }
                );
                return NextResponse.json({ error: "PAYMENT_REQUEST_PACKAGE_MISMATCH" }, { status: 409 });
            }

            const promoCodes = mongoDb.collection<MongoPromoCode>("monkoin_promo_codes");
            try {
                let promoCode = await promoCodes.findOne({ _id: requestRecord.voucherCode });
                if (!promoCode) {
                    const createdAt = new Date();
                    const newPromoCode: MongoPromoCode = {
                        _id: requestRecord.voucherCode,
                        code: requestRecord.voucherCode,
                        reward: packageItem.coins,
                        targetUserId: requestRecord.userId,
                        maxRedemptions: 1,
                        redemptionCount: 0,
                        active: true,
                        createdBy: adminUser.uid,
                        createdAt,
                        claimedBy: [],
                        creditedBy: [],
                        notificationRead: false,
                        paymentRequestId: requestId,
                    };
                    try {
                        await promoCodes.insertOne(newPromoCode);
                        promoCode = newPromoCode;
                    } catch (error) {
                        if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) {
                            throw error;
                        }
                        promoCode = await promoCodes.findOne({ _id: requestRecord.voucherCode });
                    }
                }

                if (
                    !promoCode
                    || promoCode.paymentRequestId !== requestId
                    || promoCode.targetUserId !== requestRecord.userId
                    || promoCode.reward !== packageItem.coins
                ) {
                    await requests.updateOne(
                        { _id: requestId, status: "processing" },
                        { $set: { status: "pending", updatedAt: new Date() }, $unset: { reviewedBy: "" } }
                    );
                    return NextResponse.json({ error: "PAYMENT_VOUCHER_CONFLICT" }, { status: 409 });
                }

                await requests.updateOne(
                    { _id: requestId, status: "processing" },
                    {
                        $set: {
                            status: "approved",
                            reviewedBy: adminUser.uid,
                            reviewedAt: new Date(),
                            updatedAt: new Date(),
                        },
                    }
                );
                await promoCodes.updateOne(
                    { _id: requestRecord.voucherCode, paymentRequestId: requestId },
                    { $set: { active: true } }
                );
                return NextResponse.json({ status: "approved", promoCode: requestRecord.voucherCode });
            } catch (error) {
                const existingPromo = await promoCodes.findOne({
                    _id: requestRecord.voucherCode,
                    paymentRequestId: requestId,
                });
                if (!existingPromo) {
                    await requests.updateOne(
                        { _id: requestId, status: "processing" },
                        { $set: { status: "pending", updatedAt: new Date() }, $unset: { reviewedBy: "" } }
                    );
                }
                throw error;
            }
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
