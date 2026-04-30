// Day-of view. MVP: live sessions, recent events, "Pause Everything" stub.
// PROD (plan §9): live status of every room, ceremonial print queue, host briefs, single
// big "Pause Everything" button that kills outbound Anthropic calls instantly.

import { db, eq, desc } from "@vessel/shared";
const { schema, getDb } = db;

export const dynamic = "force-dynamic";

export default function RunbookPage() {
  const d = getDb();
  const liveSessions = d.select().from(schema.sessions).where(eq(schema.sessions.kind, "room")).all().filter((s) => !s.ended_at).slice(0, 12);
  const recentEvents = d.select().from(schema.events).orderBy(desc(schema.events.occurred_at)).limit(20).all();

  return (
    <div className="space-y-8">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Runbook</h1>
          <p className="text-sm text-neutral-500 mt-1">Live event view. Pause + recover from here.</p>
        </div>
        <button
          className="text-xs uppercase tracking-widest px-4 py-2 rounded border-2 border-red-600 text-red-700 hover:bg-red-50"
          // PROD: server action that flips a kill-switch flag the converse route checks per call.
          disabled
          title="Stub — wire to a kill-switch flag in production"
        >
          Pause everything
        </button>
      </header>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-lg font-medium mb-3">Live rooms ({liveSessions.length})</h2>
        {liveSessions.length === 0 && <div className="text-sm text-neutral-500">No active rooms.</div>}
        <ul className="divide-y divide-neutral-100 text-sm">
          {liveSessions.map((s) => (
            <li key={s.id} className="py-2 flex items-center justify-between">
              <div>
                <div className="font-medium">Room {s.room_number ?? "?"}</div>
                <div className="text-xs text-neutral-500">{s.executive_id} · started {s.started_at.slice(11, 19)}</div>
              </div>
              <div className="text-xs text-neutral-500">turns: {(s.conversation_log ?? []).length}</div>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-lg font-medium mb-3">Recent events</h2>
        <ul className="space-y-1 text-xs font-mono">
          {recentEvents.map((e) => (
            <li key={e.id} className="text-neutral-700">
              <span className="text-neutral-400">{e.occurred_at.slice(11, 19)}</span>{" "}
              <span className="text-blue-700">{e.action}</span>{" "}
              <span className="text-neutral-500">{e.target_type}:{e.target_id.slice(0, 8)}</span>{" "}
              <span className="text-neutral-400">by {e.actor}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
