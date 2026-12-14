import "server-only";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { firebaseProjectId } from "@/lib/firebaseConfig";

export class FirebaseAdminConfigError extends Error {
    constructor() {
        super("FIREBASE_SERVICE_ACCOUNT_JSON is missing or invalid.");
        this.name = "FirebaseAdminConfigError";
    }
}

export function isConfiguredAdminEmail(email: string | undefined, emailVerified: boolean): boolean {
    if (!email || !emailVerified) return false;
    const configuredEmails = (process.env.ADMIN_EMAILS || process.env.ADMIN_NOTIFICATION_EMAIL || "")
        .split(",")
        .map(value => value.trim().toLowerCase())
        .filter(Boolean);
    return configuredEmails.includes(email.toLowerCase());
}

export function getFirebaseAdmin() {
    const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!rawServiceAccount) throw new FirebaseAdminConfigError();

    let serviceAccount: { project_id?: unknown; client_email?: unknown; private_key?: unknown };
    try {
        serviceAccount = JSON.parse(rawServiceAccount);
    } catch {
        throw new FirebaseAdminConfigError();
    }

    if (
        serviceAccount.project_id !== firebaseProjectId
        || typeof serviceAccount.client_email !== "string"
        || typeof serviceAccount.private_key !== "string"
    ) {
        throw new FirebaseAdminConfigError();
    }

    const existingApp = getApps().find((app) => app.name === "quizz-admin");
    const app = existingApp || initializeApp({
        credential: cert({
            projectId: serviceAccount.project_id,
            clientEmail: serviceAccount.client_email,
            privateKey: serviceAccount.private_key,
        }),
        projectId: firebaseProjectId,
    }, "quizz-admin");

    return {
        auth: getAuth(app),
        db: getFirestore(app),
        storage: getStorage(app),
    };
}
