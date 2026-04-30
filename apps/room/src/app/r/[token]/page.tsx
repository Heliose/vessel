// Card → tap → /r/<jwt>. We validate the token, atomically bind a session, drop a session cookie,
// and redirect to /r/<jwt>/room. The cookie is what the room page and chat API trust thereafter.

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { auth } from "@vessel/shared";
import { bindRoomToken, findRoomSessionByToken } from "@/server/token-bind";

export const dynamic = "force-dynamic";

const ROOM_NUMBER = 14; // PROD: per-event room mapping. For MVP, every room is "Room 14".

interface PageProps {
  params: Promise<{ token: string }>;
}

export default async function TokenLanding({ params }: PageProps) {
  const { token } = await params;
  const verified = await auth.verifyRoomToken(token);

  if (!verified.ok) {
    // Don't disclose whether expired vs invalid vs wrong audience — single failure surface.
    return (
      <main className="min-h-screen flex items-center justify-center px-6">
        <div className="max-w-md text-center text-[var(--vessel-dim)] leading-relaxed">
          This card is no longer active.
        </div>
      </main>
    );
  }

  // Idempotent binding — if this exact token has already been bound, restore state instead of erroring.
  // (An executive might tap the card, lose connection, tap again. We don't want to lose them.)
  const existing = findRoomSessionByToken(verified.payload.tokenId);
  let bind = existing
    ? { ok: true as const, sessionId: existing.sessionId, executiveId: existing.executiveId, roomNumber: existing.roomNumber }
    : await bindRoomToken(token, verified.payload.exec, verified.payload.tokenId, verified.payload.room ?? ROOM_NUMBER);

  if (!bind.ok) {
    return (
      <main className="min-h-screen flex items-center justify-center px-6">
        <div className="max-w-md text-center text-[var(--vessel-dim)] leading-relaxed">
          This card is no longer active.
        </div>
      </main>
    );
  }

  // Mint a continuum cookie now too — the executive can return any time after this.
  const continuumCookie = await auth.mintContinuumCookie(bind.executiveId);
  const c = await cookies();
  c.set("vessel_session", bind.sessionId, { httpOnly: true, sameSite: "lax", secure: false, path: "/" });
  c.set("vessel_exec", bind.executiveId, { httpOnly: true, sameSite: "lax", secure: false, path: "/" });
  c.set("vessel_continuum", continuumCookie, { httpOnly: true, sameSite: "lax", secure: false, path: "/", maxAge: 60 * 60 * 24 * 365 });

  redirect(`/r/${token}/room`);
}
