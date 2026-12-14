import { randomBytes } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { FirebaseAdminConfigError, getFirebaseAdmin } from "@/lib/firebaseAdmin";
import { isMonkoinTopUpPackageId, MONKOIN_TOP_UP_PACKAGES } from "@/lib/monkoinShop";

export const runtime = "nodejs";

export async function POST(request: Request) {
    const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });

    let firebaseAdmin: ReturnType<typeof getFirebaseAdmin>;
    try {
        firebaseAdmin = getFirebaseAdmin();
    } catch (error) {
        if (error instanceof FirebaseAdminConfigError) {
            return NextResponse.json({ error: "FIREBASE_ADMIN_UNAVAILABLE" }, { status: 503 });
        }
        console.error("Could not initialize Firebase Admin for payment demo.");
        return NextResponse.json({ error: "PAYMENT_DEMO_UNAVAILABLE" }, { status: 503 });
    }

    let adminUid: string;
    try {
        const decoded = await firebaseAdmin.auth.verifyIdToken(token);
        adminUid = decoded.uid;
    } catch {
        return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });
    }

    try {
        const adminProfile = await firebaseAdmin.db.collection("users").doc(adminUid).get();
        if (adminProfile.data()?.role !== "admin") {
            return NextResponse.json({ error: "ADMIN_REQUIRED" }, { status: 403 });
        }
    } catch (error) {
        console.error("Could not verify payment demo administrator:", error);
        return NextResponse.json({ error: "PAYMENT_DEMO_UNAVAILABLE" }, { status: 503 });
    }

    let body: { recipientUserId?: unknown; packageId?: unknown };
    try {
        body = await request.json() as { recipientUserId?: unknown; packageId?: unknown };
    } catch {
        return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
    }

    if (
        typeof body.recipientUserId !== "string"
        || body.recipientUserId.length < 1
        || body.recipientUserId.length > 128
        || body.recipientUserId.includes("/")
        || !isMonkoinTopUpPackageId(body.packageId)
    ) {
        return NextResponse.json({ error: "INVALID_DEMO_REQUEST" }, { status: 400 });
    }

    try {
        const recipient = await firebaseAdmin.db.collection("users").doc(body.recipientUserId).get();
        if (!recipient.exists) {
            return NextResponse.json({ error: "RECIPIENT_NOT_FOUND" }, { status: 404 });
        }

        const selectedPackage = MONKOIN_TOP_UP_PACKAGES.find(item => item.id === body.packageId);
        if (!selectedPackage) {
            return NextResponse.json({ error: "INVALID_DEMO_REQUEST" }, { status: 400 });
        }
        const reference = `DEMO-${randomBytes(4).toString("hex").toUpperCase()}`;
        const notification = await firebaseAdmin.db.collection("notifications").add({
            userId: body.recipientUserId,
            type: "admin_message",
            title: "DEMO · Thanh toán đã xác nhận",
            message: `Đây là thông báo demo, không phải giao dịch thật. Mô phỏng gói ${selectedPackage.label}: ${selectedPackage.price.toLocaleString("vi-VN")}đ đổi ${selectedPackage.coins.toLocaleString("vi-VN")} Monkoins. Mã tham chiếu: ${reference}. Không có Monkoins nào được cộng.`,
            link: "/shop",
            read: false,
            demo: true,
            createdAt: FieldValue.serverTimestamp(),
        });

        return NextResponse.json({ success: true, notificationId: notification.id, reference });
    } catch (error) {
        console.error("Could not create payment demo notification:", error);
        return NextResponse.json({ error: "PAYMENT_DEMO_FAILED" }, { status: 500 });
    }
}
