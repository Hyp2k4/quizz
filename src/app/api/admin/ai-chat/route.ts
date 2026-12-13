import { NextRequest, NextResponse } from "next/server";
import { FirebaseAdminConfigError, getFirebaseAdmin } from "@/lib/firebaseAdmin";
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
        const mongoProfile = await mongoDb.collection<{ _id: string; role?: string }>("users")
            .findOne({ _id: decoded.uid });
        if (mongoProfile?.role === "admin") return { uid: decoded.uid };

        const firestoreProfile = await admin.db.collection("users").doc(decoded.uid).get();
        if (firestoreProfile.exists && firestoreProfile.data()?.role === "admin") {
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

    let body: { enabled?: unknown; freeMonthlyLimit?: unknown; uid?: unknown };
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "INVALID_AI_CHAT_SETTINGS" }, { status: 400 });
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
        if (typeof body.uid === "string" && body.uid.trim()) {
            const settings = await setAIChatUserSettings(mongoDb, body.uid.trim(), {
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
