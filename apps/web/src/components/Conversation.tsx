// Browser-only chat — feeds the scripted-turn engine directly (no fetch, no server).
// Streams VESSEL's reply via the engine's async generator.

import { useEffect, useRef, useState } from "react";
import type { MeshGraph } from "@vessel/three-d";
import type { ConversationTurn, MemoryEntry, PersonaSpec, DerivedMetrics, SourceManifestEntry } from "../types";
import { scriptedTurnStream } from "../engine/scripted-turn";
import { SettledForm } from "./SettledForm";

interface ViewTurn {
  role: "user" | "assistant";
  text: string;
  cited?: string[];
}

interface Props {
  persona: PersonaSpec;
  derivedMetrics: DerivedMetrics;
  sourceManifest: SourceManifestEntry[];
  memory: MemoryEntry[];
  initialLog: ConversationTurn[];
  executiveName: string;
  companyDisplayName: string;
  mesh: MeshGraph;
  /** Right-rail label override (e.g. "Continuing with Aisha"). */
  headerLabel?: string;
  /** Called when user taps Close in the chat header. */
  onClose: () => void;
  /** Persist any new turns produced. Called once per assistant turn (after streaming ends). */
  onNewTurns: (turns: ConversationTurn[]) => void;
  /** Optional banner mounted above the chat (e.g. video offer band in continuum). */
  topBanner?: React.ReactNode;
}

export function Conversation(props: Props) {
  const {
    persona, derivedMetrics, sourceManifest, memory,
    initialLog, executiveName, companyDisplayName, mesh,
    headerLabel, onClose, onNewTurns, topBanner,
  } = props;

  const [view, setView] = useState<ViewTurn[]>(() =>
    initialLog.map((t) => ({ role: t.role, text: t.content, ...(t.cited_refs ? { cited: t.cited_refs } : {}) })),
  );
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [bootstrapped, setBootstrapped] = useState(initialLog.length > 0);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const logRef = useRef<ConversationTurn[]>(initialLog);

  // First-turn kickoff if we landed in the room with no prior log.
  useEffect(() => {
    if (bootstrapped) return;
    setBootstrapped(true);
    void send("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootstrapped]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [view]);

  async function send(message: string) {
    if (streaming) return;
    setStreaming(true);

    const newUserTurns: ConversationTurn[] = message
      ? [{ role: "user", content: message, created_at: new Date().toISOString() }]
      : [];
    if (message) {
      setView((cur) => [...cur, { role: "user", text: message }, { role: "assistant", text: "" }]);
      logRef.current = [...logRef.current, ...newUserTurns];
    } else {
      setView((cur) => [...cur, { role: "assistant", text: "" }]);
    }
    setInput("");

    let collected = "";
    let cited: string[] = [];

    try {
      for await (const ev of scriptedTurnStream({
        persona,
        executiveName,
        companyDisplayName,
        conversationLog: logRef.current,
        userMessage: message,
        derivedMetrics,
        sourceManifest,
        memoryEntries: memory,
      })) {
        if (ev.type === "delta") {
          collected += ev.text;
          setView((cur) => updateLastAssistant(cur, collected));
        } else if (ev.type === "end") {
          cited = ev.cited;
          setView((cur) => updateLastAssistant(cur, undefined, { cited }));
        }
      }
    } finally {
      const assistantTurn: ConversationTurn = {
        role: "assistant",
        content: collected,
        cited_refs: cited,
        created_at: new Date().toISOString(),
      };
      const allNewTurns = [...newUserTurns, assistantTurn];
      logRef.current = [...logRef.current, assistantTurn];
      onNewTurns(allNewTurns);
      setStreaming(false);
    }
  }

  return (
    <div className="flex flex-col h-screen">
      {topBanner}
      <div className="flex-1 grid grid-cols-1 md:grid-cols-[1fr_minmax(360px,40%)] min-h-0">
        <div className="relative h-full hidden md:block">
          <SettledForm mesh={mesh} />
        </div>

        <aside className="flex flex-col border-l border-white/10 bg-black/40 backdrop-blur-sm min-h-0">
          <header className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
            <div className="text-[10px] uppercase tracking-widest text-[var(--vessel-dim)]">
              {headerLabel ?? `Speaking with ${executiveName}`}
            </div>
            <button onClick={onClose} disabled={streaming} className="text-[10px] uppercase tracking-widest px-3 py-1">
              Close
            </button>
          </header>

          <div ref={scrollRef} className="flex-1 overflow-auto px-6 py-6 space-y-6">
            {view.map((t, i) => (
              <TurnView key={i} turn={t} />
            ))}
            {streaming && view[view.length - 1]?.role === "assistant" && view[view.length - 1]?.text === "" && (
              <div className="text-[var(--vessel-dim)] text-xs">…assembling…</div>
            )}
          </div>

          <form
            onSubmit={(e) => { e.preventDefault(); if (input.trim()) void send(input.trim()); }}
            className="border-t border-white/10 px-4 py-3 flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={streaming}
              placeholder="Reply…"
              className="flex-1 bg-transparent outline-none border border-white/15 rounded px-3 py-2 text-sm focus:border-white/40 text-[var(--vessel-fg)]"
            />
            <button type="submit" disabled={streaming || !input.trim()} className="text-[10px] uppercase tracking-widest px-4">
              Send
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}

function TurnView({ turn }: { turn: ViewTurn }) {
  if (turn.role === "user") {
    return (
      <div className="text-right">
        <div className="inline-block max-w-[85%] text-sm leading-relaxed text-[var(--vessel-fg)]/70">
          {turn.text}
        </div>
      </div>
    );
  }
  return (
    <div>
      <div className="text-base leading-relaxed font-serif whitespace-pre-wrap">{stripCiteMarkers(turn.text)}</div>
      {turn.cited && turn.cited.length > 0 && (
        <div className="mt-2 text-[10px] uppercase tracking-widest text-[var(--vessel-dim)]">
          cited: {turn.cited.join(" · ")}
        </div>
      )}
    </div>
  );
}

function stripCiteMarkers(text: string): string {
  // Citations are shown as a row of refs underneath; the inline markers were a server-side
  // signal for the post-filter. Hide them in the rendered transcript.
  return text.replace(/\[cite:[\w\-:.]+\]\s*/g, "").replace(/\n{3,}/g, "\n\n").trimEnd();
}

function updateLastAssistant(view: ViewTurn[], replacement?: string, extra?: Partial<ViewTurn>): ViewTurn[] {
  for (let i = view.length - 1; i >= 0; i--) {
    if (view[i]!.role === "assistant") {
      const cur = view[i]!;
      const text = replacement === undefined ? cur.text : replacement;
      const updated: ViewTurn = { ...cur, text, ...(extra ?? {}) };
      return [...view.slice(0, i), updated, ...view.slice(i + 1)];
    }
  }
  return view;
}
