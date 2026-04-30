// Mint a one-time access token for an executive. Prints the room URL.
//
// Usage: npm run dryrun -- --executive <execId> [--room 14]

import { randomUUID, createHash } from "node:crypto";
import { getDb, closeDb } from "../packages/shared/src/db/index.js";
import * as schema from "../packages/shared/src/db/schema.js";
import { mintRoomToken } from "../packages/shared/src/auth.js";
import { env } from "../packages/shared/src/env.js";
import type { ExecutiveId, AccessTokenId } from "../packages/shared/src/types.js";
import { eq } from "drizzle-orm";

function arg(name: string, def?: string): string {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1]!;
  if (def !== undefined) return def;
  throw new Error(`missing --${name}`);
}

const execIdRaw = arg("executive", "sample-cto");
const roomNumber = parseInt(arg("room", "14"), 10);

const d = getDb();
const exec = d.select().from(schema.executives).where(eq(schema.executives.id, execIdRaw)).get();
if (!exec) {
  console.error(`executive not found: ${execIdRaw}. Run \`npm run seed:shell\` first.`);
  process.exit(1);
}

const tokenId = randomUUID() as AccessTokenId;
const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

const jwt = await mintRoomToken({ exec: execIdRaw as ExecutiveId, room: roomNumber, tokenId });
const tokenHash = createHash("sha256").update(jwt).digest("hex");

d.insert(schema.accessTokens).values({
  id: tokenId,
  executive_id: execIdRaw,
  token_hash: tokenHash,
  expires_at: expiresAt,
}).run();

const url = `${env().VESSEL_PUBLIC_ORIGIN}/r/${jwt}`;

console.log("");
console.log(`Tap the card → ${url}`);
console.log("");
console.log(`(executive: ${exec.full_name}, ${exec.title} · room ${roomNumber} · expires ${expiresAt})`);
console.log("");

closeDb();
