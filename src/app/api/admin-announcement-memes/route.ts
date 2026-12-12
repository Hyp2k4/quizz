import { NextRequest, NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import { FirebaseAdminConfigError, getFirebaseAdmin } from "@/lib/firebaseAdmin";

async function requireAdmin(request: NextRequest) {
    const authorization = request.headers.get("authorization");
    const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) return null;

    try {
        const { auth, db } = getFirebaseAdmin();
        const decoded = await auth.verifyIdToken(token);
        const user = await db.collection("users").doc(decoded.uid).get();
        return user.exists && user.data()?.role === "admin" ? decoded.uid : null;
    } catch (error) {
        if (error instanceof FirebaseAdminConfigError) throw error;
        return null;
    }
}

export async function POST(request: NextRequest) {
    try {
        const adminId = await requireAdmin(request);
        if (!adminId) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
        const form = await request.formData();
        const files = form.getAll("files").filter((value): value is File => value instanceof File);
        if (files.length === 0) {
            return NextResponse.json({ error: "NO_FILES" }, { status: 400 });
        }

        const { db } = getFirebaseAdmin();
        const uploaded = [];

        for (const file of files) {
            if (!file.type.startsWith("image/")) continue;
            if (file.size > 700 * 1024) {
                return NextResponse.json({ error: "MEME_TOO_LARGE" }, { status: 413 });
            }

            const docRef = db.collection("announcement_memes").doc();
            const bytes = Buffer.from(await file.arrayBuffer());
            const imageUrl = `data:${file.type};base64,${bytes.toString("base64")}`;
            await docRef.set({
                name: file.name,
                imageUrl,
                createdAt: Timestamp.now(),
            });
            uploaded.push({
                id: docRef.id,
                name: file.name,
                imageUrl,
                createdAt: null,
            });
        }

        return NextResponse.json({ memes: uploaded });
    } catch (error) {
        if (error instanceof FirebaseAdminConfigError) {
            return NextResponse.json({ error: "MISSING_FIREBASE_SERVICE_ACCOUNT" }, { status: 503 });
        }
        if (error instanceof Error && error.message === "UNAUTHORIZED") {
            return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
        }
        const message = error instanceof Error ? error.message : "UPLOAD_FAILED";
        console.error("Announcement meme upload failed:", error);
        return NextResponse.json({ error: "UPLOAD_FAILED", message }, { status: 500 });
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const adminId = await requireAdmin(request);
        if (!adminId) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

        const { id } = await request.json();
        if (typeof id !== "string") {
            return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
        }
        const { db } = getFirebaseAdmin();
        await db.collection("announcement_memes").doc(id).delete();
        return NextResponse.json({ success: true });
    } catch (error) {
        if (error instanceof FirebaseAdminConfigError) {
            return NextResponse.json({ error: "MISSING_FIREBASE_SERVICE_ACCOUNT" }, { status: 503 });
        }
        console.error("Announcement meme delete failed:", error);
        return NextResponse.json({ error: "DELETE_FAILED" }, { status: 500 });
    }
}
