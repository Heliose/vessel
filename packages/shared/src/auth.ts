import { SignJWT, jwtVerify, errors as joseErrors } from "jose";
import { env } from "./env.js";
import type { ExecutiveId, AccessTokenId } from "./types.js";

const issuer = "vessel.local";
const roomAudience = "vessel.room";

interface RoomTokenPayload {
  exec: ExecutiveId;
  room: number;
  tokenId: AccessTokenId;      // matches access_tokens.id — used for single-use enforcement
}

function key(): Uint8Array {
  const secret = env().VESSEL_TOKEN_SECRET;
  return new TextEncoder().encode(secret);
}

/** Mint a one-time room token. TTL is short — the card is meant to be used immediately on tap. */
export async function mintRoomToken(payload: RoomTokenPayload, ttlSeconds = 7 * 24 * 60 * 60): Promise<string> {
  // Default 7-day TTL — events span multiple days; once used, the access_tokens row marks it consumed.
  return await new SignJWT({ exec: payload.exec, room: payload.room, tokenId: payload.tokenId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(issuer)
    .setAudience(roomAudience)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(key());
}

export type RoomTokenError =
  | { kind: "invalid" }
  | { kind: "expired" }
  | { kind: "wrong_audience" };

export async function verifyRoomToken(jwt: string): Promise<{ ok: true; payload: RoomTokenPayload } | { ok: false; err: RoomTokenError }> {
  try {
    const { payload } = await jwtVerify(jwt, key(), { issuer, audience: roomAudience });
    if (typeof payload.exec !== "string" || typeof payload.room !== "number" || typeof payload.tokenId !== "string") {
      return { ok: false, err: { kind: "invalid" } };
    }
    return { ok: true, payload: { exec: payload.exec as ExecutiveId, room: payload.room, tokenId: payload.tokenId as AccessTokenId } };
  } catch (e) {
    if (e instanceof joseErrors.JWTExpired) return { ok: false, err: { kind: "expired" } };
    if (e instanceof joseErrors.JWTClaimValidationFailed) return { ok: false, err: { kind: "wrong_audience" } };
    return { ok: false, err: { kind: "invalid" } };
  }
}

// Continuum (Act Two) auth is a separate concern — in dev, a simple session cookie keyed by ExecutiveId.
// PROD: WebAuthn / passkeys. See plan §5 ("T=~5min — Close").
export async function mintContinuumCookie(execId: ExecutiveId): Promise<string> {
  return await new SignJWT({ exec: execId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(issuer)
    .setAudience("vessel.continuum")
    .setIssuedAt()
    .setExpirationTime("365d")
    .sign(key());
}

export async function verifyContinuumCookie(jwt: string): Promise<ExecutiveId | null> {
  try {
    const { payload } = await jwtVerify(jwt, key(), { issuer, audience: "vessel.continuum" });
    return typeof payload.exec === "string" ? (payload.exec as ExecutiveId) : null;
  } catch {
    return null;
  }
}
