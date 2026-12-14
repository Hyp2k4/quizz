import { NextResponse } from "next/server";
import { getFirebaseAdmin, FirebaseAdminConfigError, isConfiguredAdminEmail } from "@/lib/firebaseAdmin";
import { getMongoDb } from "@/lib/mongodb";
import {
    DEFAULT_MEMBERSHIP_PACKAGES,
    DEFAULT_MONKOINS_PER_1000_VND,
    MembershipPackage,
} from "@/lib/membershipPackages";

export const runtime = "nodejs";

async function getPackageConfig() {
    const db = await getMongoDb();
    const config = await db.collection<{
        _id: string;
        packages: Record<string, { price: number; active: boolean }>;
        monkoinsPer1000Vnd?: number;
    }>("membership_package_config")
        .findOne({ _id: "current" });
    return {
        packages: DEFAULT_MEMBERSHIP_PACKAGES.map(item => {
        const override = config?.packages[item.id];
        return {
            ...item,
            price: override?.price ?? item.price,
            active: override?.active ?? true,
        };
        }),
        monkoinsPer1000Vnd: config?.monkoinsPer1000Vnd ?? DEFAULT_MONKOINS_PER_1000_VND,
    };
}

export async function GET(request: Request) {
    try {
        const packageConfig = await getPackageConfig();
        const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
        if (token) {
            try {
                const admin = getFirebaseAdmin();
                const decoded = await admin.auth.verifyIdToken(token);
                const db = await getMongoDb();
                const profile = await db.collection<{ _id: string; uid?: string; role?: string }>("users")
                    .findOne({ $or: [{ _id: decoded.uid }, { uid: decoded.uid }] });
                if (profile?.role === "admin") return NextResponse.json(packageConfig);
                if (isConfiguredAdminEmail(decoded.email, decoded.email_verified === true)) {
                    await db.collection<{ _id: string; uid?: string; role?: string }>("users").updateOne(
                        { _id: decoded.uid },
                        { $set: { role: "admin", uid: decoded.uid, updatedAt: new Date() } },
                        { upsert: true }
                    );
                    return NextResponse.json(packageConfig);
                }
            } catch {
                // Public package loading remains available to unauthenticated users.
            }
        }
        return NextResponse.json({
            ...packageConfig,
            packages: packageConfig.packages.filter(item => item.active),
        });
    } catch (error) {
        console.error("Could not load membership packages:", error);
        return NextResponse.json({ error: "MEMBERSHIP_PACKAGES_UNAVAILABLE" }, { status: 503 });
    }
}

export async function PUT(request: Request) {
    const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });

    try {
        const admin = getFirebaseAdmin();
        const decoded = await admin.auth.verifyIdToken(token);
        const db = await getMongoDb();
        const users = db.collection<{ _id: string; uid?: string; role?: string }>("users");
        const profile = await users.findOne({ $or: [{ _id: decoded.uid }, { uid: decoded.uid }] });
        if (profile?.role !== "admin") {
            if (!isConfiguredAdminEmail(decoded.email, decoded.email_verified === true)) {
                return NextResponse.json({ error: "ADMIN_REQUIRED" }, { status: 403 });
            }
            await users.updateOne(
                { _id: decoded.uid },
                { $set: { role: "admin", uid: decoded.uid, updatedAt: new Date() } },
                { upsert: true }
            );
        }

        const body = await request.json() as { packages?: unknown; monkoinsPer1000Vnd?: unknown };
        if (!body.packages || typeof body.packages !== "object" || Array.isArray(body.packages)) {
            return NextResponse.json({ error: "INVALID_MEMBERSHIP_PACKAGE_CONFIG" }, { status: 400 });
        }
        if (
            typeof body.monkoinsPer1000Vnd !== "number"
            || !Number.isSafeInteger(body.monkoinsPer1000Vnd)
            || body.monkoinsPer1000Vnd < 1
            || body.monkoinsPer1000Vnd > 100_000
        ) {
            return NextResponse.json({ error: "INVALID_MEMBERSHIP_MONKOIN_RATE" }, { status: 400 });
        }

        const incoming = body.packages as Record<string, unknown>;
        const packages: Record<string, { price: number; active: boolean }> = {};
        for (const item of DEFAULT_MEMBERSHIP_PACKAGES) {
            const value = incoming[item.id];
            if (!value || typeof value !== "object") continue;
            const record = value as { price?: unknown; active?: unknown };
            if (
                typeof record.price !== "number"
                || !Number.isSafeInteger(record.price)
                || record.price < 1000
                || record.price > 10_000_000
                || typeof record.active !== "boolean"
            ) {
                return NextResponse.json({ error: "INVALID_MEMBERSHIP_PACKAGE_CONFIG" }, { status: 400 });
            }
            packages[item.id] = { price: record.price, active: record.active };
        }

        await db.collection<{
            _id: string;
            packages: Record<string, { price: number; active: boolean }>;
            monkoinsPer1000Vnd?: number;
        }>("membership_package_config").updateOne(
            { _id: "current" },
            { $set: { packages, monkoinsPer1000Vnd: body.monkoinsPer1000Vnd, updatedAt: new Date(), updatedBy: decoded.uid } },
            { upsert: true }
        );
        return NextResponse.json({ success: true });
    } catch (error) {
        if (error instanceof FirebaseAdminConfigError) return NextResponse.json({ error: "FIREBASE_ADMIN_UNAVAILABLE" }, { status: 503 });
        console.error("Could not update membership packages:", error);
        return NextResponse.json({ error: "MEMBERSHIP_PACKAGES_UNAVAILABLE" }, { status: 503 });
    }
}
