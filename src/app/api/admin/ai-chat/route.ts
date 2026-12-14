import { NextRequest, NextResponse } from "next/server";
import { FirebaseAdminConfigError, getFirebaseAdmin, isConfiguredAdminEmail } from "@/lib/firebaseAdmin";
import { getMongoDb } from "@/lib/mongodb";
import {
    getAIChatSettings,
    getAIChatUserSettings,
    setAIChatSettings,
    setAIChatUserSettings,
} from "@/services/aiChatQuotaService";

async function requireAdmin(request: NextRequest) {
    const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return null;

    try {
        const admin = getFirebaseAdmin();
        const decoded = await admin.auth.verifyIdToken(token);
        const mongoDb = await getMongoDb();
        const users = mongoDb.collection<{ _id: string; uid?: string; role?: string }>("users");
        const mongoProfile = await users.findOne({ $or: [{ _id: decoded.uid }, { uid: decoded.uid }] });
        if (mongoProfile?.role === "admin") return { uid: decoded.uid };

        if (isConfiguredAdminEmail(decoded.email, decoded.email_verified === true)) {
            await users.updateOne(
                { _id: decoded.uid },
                { $set: { role: "admin", uid: decoded.uid, updatedAt: new Date() } },
                { upsert: true }
            );
            return { uid: decoded.uid };
        }
        return null;
    } catch (error) {
        if (error instanceof FirebaseAdminConfigError) return null;
        console.error("Could not authorize AI chat admin:", error);
        return null;
    }
}

export async function GET(request: NextRequest) {
    const admin = await requireAdmin(request);
    if (!admin) return NextResponse.json({ error: "ADMIN_REQUIRED" }, { status: 403 });

    try {
        const mongoDb = await getMongoDb();
        const userId = request.nextUrl.searchParams.get("uid");
        if (userId) {
            return NextResponse.json(await getAIChatUserSettings(mongoDb, userId));
        }
        return NextResponse.json(await getAIChatSettings(mongoDb));
    } catch (error) {
        console.error("Could not load AI chat settings:", error);
        return NextResponse.json({ error: "AI_CHAT_SETTINGS_UNAVAILABLE" }, { status: 500 });
    }
}

export async function PUT(request: NextRequest) {
    const admin = await requireAdmin(request);
    if (!admin) return NextResponse.json({ error: "ADMIN_REQUIRED" }, { status: 403 });

    let body: {
        enabled?: unknown;
        freeMonthlyLimit?: unknown;
        uid?: unknown;
        uids?: unknown;
        role?: unknown;
    };
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "INVALID_AI_CHAT_SETTINGS" }, { status: 400 });
    }

    if (typeof body.uid === "string" && typeof body.role === "string") {
        if (!["user", "vip", "svip", "admin"].includes(body.role)) {
            return NextResponse.json({ error: "INVALID_AI_CHAT_ROLE" }, { status: 400 });
        }
        try {
            const mongoDb = await getMongoDb();
            const membershipExpiresAt = body.role === "vip" || body.role === "svip"
                ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
                : null;
            await mongoDb.collection<{
                _id: string;
                role: string;
                uid: string;
                membershipTier?: string | null;
                membershipExpiresAt?: Date | null;
                updatedAt: Date;
            }>("users").updateOne(
                { _id: body.uid },
                {
                    $set: {
                        role: body.role,
                        uid: body.uid,
                        membershipTier: body.role === "vip" || body.role === "svip" ? body.role : null,
                        membershipExpiresAt,
                        updatedAt: new Date(),
                    },
                },
                { upsert: true }
            );
            return NextResponse.json({ uid: body.uid, role: body.role, membershipExpiresAt });
        } catch (error) {
            console.error("Could not sync AI chat role:", error);
            return NextResponse.json({ error: "AI_CHAT_ROLE_UPDATE_FAILED" }, { status: 500 });
        }
    }

    if (
        typeof body.enabled !== "boolean"
        || (
            body.freeMonthlyLimit !== null
            && (
                typeof body.freeMonthlyLimit !== "number"
                || !Number.isSafeInteger(body.freeMonthlyLimit)
                || body.freeMonthlyLimit < 0
                || body.freeMonthlyLimit > 10000
            )
        )
    ) {
        return NextResponse.json({ error: "INVALID_AI_CHAT_SETTINGS" }, { status: 400 });
    }

    try {
        const mongoDb = await getMongoDb();
        if (Array.isArray(body.uids)) {
            const uids = [...new Set(body.uids.filter((uid): uid is string => typeof uid === "string" && uid.trim().length > 0))];
            if (uids.length === 0) {
                return NextResponse.json({ error: "INVALID_AI_CHAT_SETTINGS" }, { status: 400 });
            }
            for (const uid of uids) {
                const profile = await mongoDb.collection<{ _id: string; role?: string }>("users")
                    .findOne({ _id: uid.trim() });
                const firestoreProfile = await getFirebaseAdmin().db.collection("users").doc(uid.trim()).get();
                const role = firestoreProfile.data()?.role || profile?.role || "user";
                if (role === "vip" || role === "svip" || role === "admin") continue;
                await setAIChatUserSettings(mongoDb, uid.trim(), {
                    enabled: body.enabled as boolean,
                    freeMonthlyLimit: body.freeMonthlyLimit as number,
                });
            }
            return NextResponse.json({ updated: uids.length });
        }
        if (typeof body.uid === "string" && body.uid.trim()) {
            const uid = body.uid.trim();
            const profile = await mongoDb.collection<{ _id: string; role?: string }>("users").findOne({ _id: uid });
            const firestoreProfile = await getFirebaseAdmin().db.collection("users").doc(uid).get();
            const role = firestoreProfile.data()?.role || profile?.role || "user";
            if (role === "vip" || role === "svip" || role === "admin") {
                return NextResponse.json({ error: "AI_CHAT_ROLE_PROTECTED" }, { status: 403 });
            }
            const settings = await setAIChatUserSettings(mongoDb, uid, {
                enabled: body.enabled,
                freeMonthlyLimit: body.freeMonthlyLimit as number | null,
            });
            return NextResponse.json(settings);
        }
        if (typeof body.freeMonthlyLimit !== "number") {
            return NextResponse.json({ error: "INVALID_AI_CHAT_SETTINGS" }, { status: 400 });
        }
        const settings = await setAIChatSettings(mongoDb, {
            enabled: body.enabled,
            freeMonthlyLimit: body.freeMonthlyLimit as number,
        });
        return NextResponse.json(settings);
    } catch (error) {
        console.error("Could not update AI chat settings:", error);
        return NextResponse.json({ error: "AI_CHAT_SETTINGS_UPDATE_FAILED" }, { status: 500 });
    }
}
