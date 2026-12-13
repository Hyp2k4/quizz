/**
 * Copy Firestore collections into MongoDB, preserving document IDs.
 *
 * Usage:
 *   node scripts/migrate-firestore-to-mongodb.mjs
 *   node scripts/migrate-firestore-to-mongodb.mjs --dry-run
 *   node scripts/migrate-firestore-to-mongodb.mjs --drop
 *
 * Env (.env.local):
 *   FIREBASE_SERVICE_ACCOUNT_JSON   JSON string of the service account
 *   FIREBASE_SERVICE_ACCOUNT_PATH   path to the service-account .json file
 *   MONGODB_URI                     mongodb://... or mongodb+srv://...
 *   MONGODB_DB_NAME                 default: quizz
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { MongoClient } from "mongodb";

const ROOT = resolve(import.meta.dirname, "..");
const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has("--dry-run");
const DROP = args.has("--drop");
const PAGE_SIZE = 400;

function unescapeQuoted(value, quote) {
    let out = "";
    for (let i = 0; i < value.length; i += 1) {
        const char = value[i];
        if (char !== "\\") {
            out += char;
            continue;
        }
        const next = value[i + 1];
        // Single-quoted .env values keep \n as two characters so JSON stays valid.
        if (quote === "'") {
            if (next === "'" || next === "\\") out += next;
            else out += `\\${next ?? ""}`;
            i += 1;
            continue;
        }
        if (next === "n") out += "\n";
        else if (next === "r") out += "\r";
        else if (next === "t") out += "\t";
        else if (next === quote || next === "\\") out += next;
        else out += next ?? "";
        i += 1;
    }
    return out;
}

function parseEnvAssignments(text) {
    const vars = {};
    let i = 0;
    const src = text.replace(/^\uFEFF/, "");

    while (i < src.length) {
        while (i < src.length && /[\s]/.test(src[i])) i += 1;
        if (i >= src.length) break;
        if (src[i] === "#") {
            while (i < src.length && src[i] !== "\n") i += 1;
            continue;
        }
        if (src.startsWith("export ", i)) i += 7;

        const keyStart = i;
        while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) i += 1;
        const key = src.slice(keyStart, i);
        while (i < src.length && (src[i] === " " || src[i] === "\t")) i += 1;
        if (!key || src[i] !== "=") {
            while (i < src.length && src[i] !== "\n") i += 1;
            continue;
        }
        i += 1;
        while (i < src.length && (src[i] === " " || src[i] === "\t")) i += 1;

        let value = "";
        const quote = src[i];
        if (quote === '"' || quote === "'") {
            i += 1;
            let raw = "";
            while (i < src.length) {
                if (src[i] === "\\" && i + 1 < src.length) {
                    raw += src[i] + src[i + 1];
                    i += 2;
                    continue;
                }
                if (src[i] === quote) {
                    i += 1;
                    break;
                }
                raw += src[i];
                i += 1;
            }
            value = unescapeQuoted(raw, quote);
        } else if (src[i] === "{") {
            let depth = 0;
            const start = i;
            while (i < src.length) {
                if (src[i] === "{") depth += 1;
                else if (src[i] === "}") {
                    depth -= 1;
                    i += 1;
                    if (depth === 0) break;
                    continue;
                }
                i += 1;
            }
            value = src.slice(start, i).trim();
        } else {
            const start = i;
            while (i < src.length && src[i] !== "\n") i += 1;
            value = src.slice(start, i).trim();
        }

        vars[key] = value;
    }

    return vars;
}

function loadEnvFile(filePath, { override = false } = {}) {
    if (!existsSync(filePath)) return;
    const fileText = readFileSync(filePath, "utf8");
    console.log(
        `loaded ${filePath}: len=${fileText.length} hasBegin=${fileText.includes("BEGIN PRIVATE KEY")}`
    );
    const vars = parseEnvAssignments(fileText);
    for (const [key, value] of Object.entries(vars)) {
        if (override || !(key in process.env)) process.env[key] = value;
    }
}

loadEnvFile(resolve(ROOT, ".env"));
loadEnvFile(resolve(ROOT, ".env.local"), { override: true });

function extractJsonObject(raw) {
    const text = String(raw);
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end <= start) return text.trim();
    return text.slice(start, end + 1);
}

function repairNewlinesInJsonStrings(text) {
    return text.replace(/"(?:\\.|[^"\\])*"/gs, (chunk) => chunk.replace(/\r?\n/g, "\\n"));
}

function parseServiceAccountJson(raw) {
    const extracted = extractJsonObject(raw);
    const attempts = [extracted, repairNewlinesInJsonStrings(extracted)];

    for (const attempt of attempts) {
        try {
            const parsed = JSON.parse(attempt);
            if (typeof parsed === "string") {
                const nested = JSON.parse(parsed);
                if (nested && typeof nested === "object") return nested;
                continue;
            }
            if (parsed && typeof parsed === "object") return parsed;
        } catch {
            // try next shape
        }
    }

    throw new Error(
        "FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON. Put the service-account file on disk and set FIREBASE_SERVICE_ACCOUNT_PATH=./serviceAccount.json instead."
    );
}

function loadServiceAccountFromPath(filePath) {
    const absolute = resolve(ROOT, filePath);
    if (!existsSync(absolute)) {
        throw new Error(`Service account file not found: ${absolute}`);
    }
    return JSON.parse(readFileSync(absolute, "utf8"));
}

function loadServiceAccount() {
    const filePath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
    if (filePath) return loadServiceAccountFromPath(filePath);

    const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (json) return parseServiceAccountJson(json);

    throw new Error(
        "Missing Firebase credentials. Set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_SERVICE_ACCOUNT_PATH in .env.local"
    );
}

function toPlain(value) {
    if (value == null) return value;

    if (typeof value.toDate === "function") {
        return value.toDate();
    }

    if (typeof value.latitude === "number" && typeof value.longitude === "number" && value.constructor?.name === "GeoPoint") {
        return { latitude: value.latitude, longitude: value.longitude };
    }

    if (typeof value.path === "string" && typeof value.id === "string" && value._path) {
        return { __ref: value.path };
    }

    if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
        return Buffer.from(value).toString("base64");
    }

    if (Array.isArray(value)) return value.map(toPlain);

    if (typeof value === "object") {
        const out = {};
        for (const [key, nested] of Object.entries(value)) {
            out[key] = toPlain(nested);
        }
        return out;
    }

    return value;
}

function mongoCollectionName(collectionPath) {
    return collectionPath.replaceAll("/", "_");
}

function parentIdField(parentCollectionName) {
    const last = parentCollectionName.split("_").at(-1);
    if (last === "sessions") return "sessionId";
    if (last === "chats") return "chatId";
    if (last === "playlists") return "userId";
    if (last === "quotas") return "userId";
    return "parentId";
}

async function listCollectionIds(ref) {
    const collections = await ref.listCollections();
    return collections.map((col) => col.id);
}

async function readCollection(colRef) {
    const docs = [];
    let last = null;

    while (true) {
        let query = colRef.limit(PAGE_SIZE);
        if (last) query = query.startAfter(last);
        const snap = await query.get();
        if (snap.empty) break;
        for (const doc of snap.docs) docs.push(doc);
        last = snap.docs.at(-1);
        if (snap.size < PAGE_SIZE) break;
    }

    return docs;
}

async function exportRecursive(db, colRef, collectionPath, parentContext, buckets) {
    const docs = await readCollection(colRef);
    const mongoName = mongoCollectionName(collectionPath);
    if (!buckets.has(mongoName)) buckets.set(mongoName, []);

    for (const doc of docs) {
        const data = toPlain(doc.data());
        const record = {
            _id: parentContext.mongoIdPrefix ? `${parentContext.mongoIdPrefix}_${doc.id}` : doc.id,
            id: doc.id,
            ...parentContext.fields,
            ...data,
        };
        buckets.get(mongoName).push(record);

        const childIds = await listCollectionIds(doc.ref);
        for (const childId of childIds) {
            const childPath = `${collectionPath}/${childId}`;
            const fieldName = parentIdField(mongoName);
            await exportRecursive(
                db,
                doc.ref.collection(childId),
                childPath,
                {
                    mongoIdPrefix: `${record._id}_${childId}`,
                    fields: {
                        ...parentContext.fields,
                        [fieldName]: doc.id,
                    },
                },
                buckets
            );
        }
    }

    console.log(`  ${collectionPath}: ${docs.length} documents`);
}

async function writeMongo(uri, dbName, buckets) {
    const client = new MongoClient(uri);
    await client.connect();
    const mongoDb = client.db(dbName);

    try {
        for (const [name, docs] of buckets) {
            if (docs.length === 0) {
                console.log(`  skip empty ${name}`);
                continue;
            }

            const collection = mongoDb.collection(name);
            if (DROP) {
                await collection.drop().catch((error) => {
                    if (error?.codeName !== "NamespaceNotFound") throw error;
                });
            }

            const operations = docs.map((doc) => ({
                replaceOne: {
                    filter: { _id: doc._id },
                    replacement: doc,
                    upsert: true,
                },
            }));

            const result = await collection.bulkWrite(operations, { ordered: false });
            console.log(
                `  ${name}: upserted ${result.upsertedCount}, modified ${result.modifiedCount}, matched ${result.matchedCount}`
            );
        }
    } finally {
        await client.close();
    }
}

async function main() {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri && !DRY_RUN) {
        throw new Error("Missing MONGODB_URI in .env.local");
    }

    const dbName = process.env.MONGODB_DB_NAME || "quizz";
    const envJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "";
    console.log(
        `env json: len=${envJson.length} hasBegin=${envJson.includes("BEGIN PRIVATE KEY")} hasEnd=${envJson.includes("END PRIVATE KEY")}`
    );
    const serviceAccount = loadServiceAccount();
    const rawKey = String(serviceAccount.private_key || serviceAccount.privateKey || "");
    const privateKey = rawKey.replace(/\\n/g, "\n").replace(/\r/g, "").trim();

    if (!privateKey.includes("BEGIN PRIVATE KEY") || !privateKey.includes("\n")) {
        throw new Error(
            "Firebase private_key is malformed after parsing .env.local. " +
            `keys=${Object.keys(serviceAccount).join(",")} len=${rawKey.length} ` +
            `begin=${rawKey.includes("BEGIN")} realNl=${JSON.stringify(rawKey).includes("\\n")} ` +
            `head=${JSON.stringify(rawKey.slice(0, 30))}`
        );
    }

    initializeApp({
        credential: cert({
            projectId: serviceAccount.project_id,
            clientEmail: serviceAccount.client_email,
            privateKey,
        }),
        projectId: serviceAccount.project_id,
    });

    const firestore = getFirestore();
    const rootCollections = await listCollectionIds(firestore);
    if (rootCollections.length === 0) {
        console.log("No Firestore collections found.");
        return;
    }

    console.log(`Firestore project: ${serviceAccount.project_id}`);
    console.log(`Collections: ${rootCollections.join(", ")}`);
    if (DRY_RUN) console.log("Mode: dry-run (no MongoDB writes)");
    if (DROP) console.log("Mode: drop existing MongoDB collections before import");

    const buckets = new Map();
    for (const name of rootCollections) {
        await exportRecursive(firestore, firestore.collection(name), name, { fields: {} }, buckets);
    }

    const summary = [...buckets.entries()].map(([name, docs]) => `${name}=${docs.length}`);
    console.log(`Ready to import: ${summary.join(", ")}`);

    if (DRY_RUN) {
        console.log("Dry run complete.");
        return;
    }

    console.log(`Writing to MongoDB database "${dbName}"...`);
    await writeMongo(mongoUri, dbName, buckets);
    console.log("Migration finished.");
    console.log("Note: Firebase Auth accounts are not copied. Users still log in through Firebase Auth.");
}

main().catch((error) => {
    console.error(error.message || error);
    process.exit(1);
});
