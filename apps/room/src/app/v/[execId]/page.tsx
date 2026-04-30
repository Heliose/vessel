// Continuum (Act Two). Plan §6.
//
// MVP: same conversation surface as the room, but the kickoff feeds VESSEL the prior session
// summary (computed inline) and renders a visually-distinct video offer band in Infosys's voice
// rather than VESSEL's.

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { db, auth, eq, desc } from "@vessel/shared";
import { signatureToGeometry } from "@vessel/three-d";
import { loadConversationContext } from "@/server/persona-loader";
import { ContinuumExperience } from "@/components/ContinuumExperience";
import type { ExecutiveId, SessionId } from "@vessel/shared";

const { schema, getDb } = db;
export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ execId: string }>;
}

export default async function ContinuumPage({ params }: PageProps) {
  const { execId: paramExecId } = await params;
  const c = await cookies();

  // Resolve "me" → exec from cookie. Anything else must match the cookie's exec.
  const continuumCookie = c.get("vessel_continuum")?.value;
  const cookieExec = continuumCookie ? await auth.verifyContinuumCookie(continuumCookie) : null;
  const execId = (paramExecId === "me" ? cookieExec : (paramExecId as ExecutiveId));
  if (!execId || !cookieExec || cookieExec !== execId) {
    return (
      <main className="min-h-screen flex items-center justify-center px-6">
        <div className="max-w-md text-center text-[var(--vessel-dim)] leading-relaxed">
          This URL belongs to one executive. You're not signed in.
        </div>
      </main>
    );
  }

  const ctx = await loadConversationContext(execId);
  const d = getDb();

  // Find the most recent room session — used to summarize "where we left off".
  const lastRoom = d
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.executive_id, execId))
    .orderBy(desc(schema.sessions.started_at))
    .limit(1)
    .get();

  // Open or reuse a continuum session. We let one continuum session persist across visits — turns
  // are appended to its conversation_log, which keeps the prompt-cache key stable.
  let continuumSession = d
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.executive_id, execId))
    .all()
    .find((s) => s.kind === "continuum" && !s.ended_at);
  if (!continuumSession) {
    const id = randomUUID() as SessionId;
    d.insert(schema.sessions).values({
      id,
      executive_id: execId,
      persona_id: ctx.persona.id,
      kind: "continuum",
      started_at: new Date().toISOString(),
      transport: "text",
      conversation_log: [],
      derived_artifacts: {},
    }).run();
    continuumSession = d.select().from(schema.sessions).where(eq(schema.sessions.id, id)).get();
  }

  // Stamp the session cookie so /api/converse trusts this session for this tab.
  c.set("vessel_session", continuumSession!.id, { httpOnly: true, sameSite: "lax", secure: false, path: "/" });
  c.set("vessel_exec", execId, { httpOnly: true, sameSite: "lax", secure: false, path: "/" });

  const mesh = signatureToGeometry({
    derived_metrics: ctx.signature.derived_metrics,
    signature_hash: ctx.signature.signature_hash,
    visual_profile: ctx.persona.spec.visual_profile,
  });

  const priorSummary = lastRoom && lastRoom.id !== continuumSession!.id
    ? summarizePriorRoom(lastRoom.conversation_log ?? [])
    : null;

  return (
    <ContinuumExperience
      sessionId={continuumSession!.id}
      executiveName={ctx.executive.full_name}
      mesh={mesh}
      priorSummary={priorSummary}
    />
  );
}

// Cheap rule-based summary — first VESSEL turn + executive's first reply, truncated.
// PROD: Opus-generated summary persisted on session_end (see plan §6 — summary "generated once and cached").
function summarizePriorRoom(log: { role: string; content: string }[]): string | null {
  const firstAssistant = log.find((t) => t.role === "assistant")?.content ?? "";
  const firstUser = log.find((t) => t.role === "user")?.content ?? "";
  if (!firstAssistant) return null;
  const trim = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  if (firstUser) {
    return `When we last spoke, I noticed: "${trim(firstAssistant, 200)}" — and you said: "${trim(firstUser, 160)}".`;
  }
  return `When we last spoke, I noticed: "${trim(firstAssistant, 240)}".`;
}
