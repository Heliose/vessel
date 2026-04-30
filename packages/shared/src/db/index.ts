import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { env } from "../env.js";
import * as schema from "./schema.js";

export * as schema from "./schema.js";
export { eq, and, or, desc, asc, isNull, isNotNull } from "drizzle-orm";

let cached: ReturnType<typeof drizzle<typeof schema>> | undefined;
let rawCached: Database.Database | undefined;

function dbPath(): string {
  const url = env().VESSEL_DB_URL;
  if (!url.startsWith("file:")) {
    // PROD: swap to drizzle-orm/postgres-js when VESSEL_DB_URL is a postgres:// URL.
    throw new Error(`Only file: URLs are supported in this build. Got ${url}`);
  }
  return url.slice("file:".length);
}

export function getDb() {
  if (cached) return cached;
  const sqlite = new Database(dbPath());
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  rawCached = sqlite;
  cached = drizzle(sqlite, { schema });
  return cached;
}

export function getRaw(): Database.Database {
  if (!rawCached) getDb();
  return rawCached!;
}

export function closeDb(): void {
  rawCached?.close();
  rawCached = undefined;
  cached = undefined;
}
