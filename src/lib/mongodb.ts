import "server-only";
import { Db, MongoClient } from "mongodb";

declare global {
    var mongoClientPromise: Promise<MongoClient> | undefined;
}

export async function getMongoClient(): Promise<MongoClient> {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error("MISSING_MONGODB_URI");

    if (!global.mongoClientPromise) {
        global.mongoClientPromise = new MongoClient(uri).connect();
    }

    return global.mongoClientPromise;
}

export async function getMongoDb(): Promise<Db> {
    const client = await getMongoClient();
    return client.db(process.env.MONGODB_DB_NAME || "quizz");
}
