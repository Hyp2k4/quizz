import { AccessToken, TrackSource } from "livekit-server-sdk";
import { NextResponse } from "next/server";
import { firebaseApiKey, firebaseProjectId } from "@/lib/firebaseConfig";

export const runtime = "nodejs";

interface FirebaseLookupResponse {
    users?: Array<{
        localId: string;
        displayName?: string;
    }>;
}

interface FirestoreSessionResponse {
    fields?: {
        status?: { stringValue?: string };
        roomType?: { stringValue?: string };
        expiresAt?: { timestampValue?: string };
    };
}

export async function POST(request: Request) {
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const serverUrl = process.env.LIVEKIT_URL;
    if (!apiKey || !apiSecret || !serverUrl) {
        return NextResponse.json({ error: "VOICE_NOT_CONFIGURED" }, { status: 503 });
    }

    const idToken = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!idToken) {
        return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });
    }

    let sessionId: unknown;
    let requestedName: unknown;
    try {
        const body = await request.json() as { sessionId?: unknown; userName?: unknown };
        sessionId = body.sessionId;
        requestedName = body.userName;
    } catch {
        return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
    }

    if (typeof sessionId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(sessionId)) {
        return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
    }

    try {
        const identityResponse = await fetch(
            `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseApiKey}`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ idToken }),
                cache: "no-store"
            }
        );
        if (identityResponse.status === 400 || identityResponse.status === 401) {
            return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });
        }
        if (!identityResponse.ok) {
            console.error("Could not validate Firebase voice token:", identityResponse.status);
            return NextResponse.json({ error: "AUTH_VALIDATION_FAILED" }, { status: 502 });
        }
        const identity = await identityResponse.json() as FirebaseLookupResponse;
        const user = identity.users?.[0];
        if (!user?.localId) {
            return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });
        }

        const sessionResponse = await fetch(
            `https://firestore.googleapis.com/v1/projects/${firebaseProjectId}/databases/(default)/documents/classroom_study_sessions/${sessionId}`,
            {
                headers: { Authorization: `Bearer ${idToken}` },
                cache: "no-store"
            }
        );
        if (sessionResponse.status === 403) {
            return NextResponse.json({ error: "ROOM_ACCESS_DENIED" }, { status: 403 });
        }
        if (sessionResponse.status === 404) {
            return NextResponse.json({ error: "ROOM_NOT_FOUND" }, { status: 404 });
        }
        if (!sessionResponse.ok) {
            console.error("Could not validate LiveKit room access:", sessionResponse.status);
            return NextResponse.json({ error: "ROOM_VALIDATION_FAILED" }, { status: 502 });
        }

        const session = await sessionResponse.json() as FirestoreSessionResponse;
        if (session.fields?.status?.stringValue !== "active") {
            return NextResponse.json({ error: "ROOM_ENDED" }, { status: 409 });
        }
        if (session.fields?.roomType?.stringValue !== "voice") {
            return NextResponse.json({ error: "ROOM_TYPE_INVALID" }, { status: 409 });
        }
        const expiresAt = session.fields?.expiresAt?.timestampValue
            ? Date.parse(session.fields.expiresAt.timestampValue)
            : Number.NaN;
        if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
            return NextResponse.json({ error: "ROOM_ENDED" }, { status: 409 });
        }

        const displayName = (
            typeof requestedName === "string" && requestedName.trim()
                ? requestedName
                : user.displayName || "Student"
        ).trim().slice(0, 80);
        const accessToken = new AccessToken(apiKey, apiSecret, {
            identity: user.localId,
            name: displayName || "Student",
            ttl: 600
        });
        accessToken.addGrant({
            roomJoin: true,
            room: `classroom-${sessionId}`,
            canPublishSources: [TrackSource.MICROPHONE],
            canSubscribe: true,
            canPublishData: false
        });

        return NextResponse.json({ token: await accessToken.toJwt(), serverUrl });
    } catch (error) {
        console.error("Could not issue LiveKit access token:", error);
        return NextResponse.json({ error: "VOICE_TOKEN_FAILED" }, { status: 500 });
    }
}
