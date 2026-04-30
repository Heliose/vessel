// Single-use room token enforcement. The card carries a JWT; we bind it to a session row on first use
// and refuse a second binding. Plan §5 ("T=0").

import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { db, eq } from "@vessel/shared";
import type { ExecutiveId, AccessTokenId, SessionId } from "@vessel/shared";

const { schema, getDb } = db;

export type TokenBindResult =
  | { ok: true; sessionId: SessionId; executiveId: ExecutiveId; roomNumber: number }
  | { ok: false; reason: "not_found" | "already_used" | "expired" };

/** Validate + atomically claim a one-time token, creating a room session if successful. */
export async function bindRoomToken(jwt: string, executiveId: ExecutiveId, tokenId: AccessTokenId, roomNumber: number): Promise<TokenBindResult> {
  const d = getDb();
  const tokenHash = createHash("sha256").update(jwt).digest("hex");

  const tokenRow = d.select().from(schema.accessTokens).where(eq(schema.accessTokens.id, tokenId)).get();
  if (!tokenRow) return { ok: false, reason: "not_found" };
  if (tokenRow.token_hash !== tokenHash) return { ok: false, reason: "not_found" };
  if (tokenRow.used_at) return { ok: false, reason: "already_used" };
  if (new Date(tokenRow.expires_at) < new Date()) return { ok: false, reason: "expired" };

  // Look up the active persona for the executive so we can stamp the session.
  const exec = d.select().from(schema.executives).where(eq(schema.executives.id, executiveId)).get();
  if (!exec) return { ok: false, reason: "not_found" };
  const persona = d.select().from(schema.personas).where(eq(schema.personas.company_id, exec.company_id)).get();
  if (!persona) return { ok: false, reason: "not_found" };

  const sessionId = randomUUID() as SessionId;
  const now = new Date().toISOString();

  d.insert(schema.sessions).values({
    id: sessionId,
    executive_id: executiveId,
    persona_id: persona.id,
    kind: "room",
    room_number: roomNumber,
    started_at: now,
    transport: "text",
    conversation_log: [],
    derived_artifacts: {},
  }).run();

  d.update(schema.accessTokens)
    .set({ used_at: now, bound_session_id: sessionId, updated_at: now })
    .where(eq(schema.accessTokens.id, tokenId))
    .run();

  d.insert(schema.events).values({
    id: randomUUID(),
    actor: `executive:${executiveId}`,
    action: "room.entered",
    target_type: "session",
    target_id: sessionId,
    payload: { room_number: roomNumber },
  }).run();

  return { ok: true, sessionId, executiveId, roomNumber };
}

/** Look up the room session bound to a token. Used by the room page to restore state on reload. */
export function findRoomSessionByToken(tokenId: AccessTokenId): { sessionId: SessionId; executiveId: ExecutiveId; roomNumber: number } | null {
  const d = getDb();
  const t = d.select().from(schema.accessTokens).where(eq(schema.accessTokens.id, tokenId)).get();
  if (!t || !t.bound_session_id) return null;
  const s = d.select().from(schema.sessions).where(eq(schema.sessions.id, t.bound_session_id)).get();
  if (!s) return null;
  return {
    sessionId: s.id as SessionId,
    executiveId: s.executive_id as ExecutiveId,
    roomNumber: s.room_number ?? 0,
  };
}
