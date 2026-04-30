// Phase-driven journey. Single page; localStorage resumes across refreshes.

import { useEffect, useMemo, useState } from "react";
import { signatureToGeometry } from "@vessel/three-d";
import { SHELL } from "./data/shell-seed";
import type { ConversationTurn } from "./types";
import { loadState, saveState, resetState, type Phase, type PersistedState } from "./engine/persistence";
import { Entry } from "./components/Entry";
import { Establishment } from "./components/Establishment";
import { Assembly40s } from "./components/Assembly40s";
import { Conversation } from "./components/Conversation";
import { Closing } from "./components/Closing";
import { VideoOfferBand } from "./components/VideoOfferBand";

const ROOM_NUMBER = 14;

export function App() {
  const [state, setState] = useState<PersistedState>(() => loadState());

  // Persist on every change.
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Single company for now — swap for a selector when more land.
  const company = SHELL;
  const mesh = useMemo(
    () =>
      signatureToGeometry({
        derived_metrics: company.derived_metrics,
        signature_hash: company.signature_hash,
        visual_profile: company.persona.visual_profile,
      }),
    [company],
  );

  const handlePhase = (phase: Phase, patch: Partial<PersistedState> = {}) =>
    setState((s) => ({ ...s, ...patch, phase }));

  const handleReset = () => {
    resetState();
    setState(loadState());
  };

  const appendRoomTurns = (turns: ConversationTurn[]) =>
    setState((s) => ({ ...s, roomLog: [...s.roomLog, ...turns] }));
  const appendContinuumTurns = (turns: ConversationTurn[]) =>
    setState((s) => ({ ...s, continuumLog: [...s.continuumLog, ...turns] }));

  switch (state.phase) {
    case "entry":
      return (
        <Entry
          companyDisplayName={company.display_name}
          onTap={() => handlePhase("establishment", { startedAt: new Date().toISOString() })}
        />
      );

    case "establishment":
      return (
        <Establishment
          companyDisplayName={company.display_name}
          roomNumber={ROOM_NUMBER}
          onBegin={() => handlePhase("assembling")}
        />
      );

    case "assembling":
      return <Assembly40s mesh={mesh} onComplete={() => handlePhase("exchange")} />;

    case "exchange":
      return (
        <Conversation
          persona={company.persona}
          derivedMetrics={company.derived_metrics}
          sourceManifest={company.source_manifest}
          memory={state.memory}
          initialLog={state.roomLog}
          executiveName={company.executive.full_name}
          companyDisplayName={company.display_name}
          mesh={mesh}
          onClose={() => handlePhase("closed", { closedAt: new Date().toISOString() })}
          onNewTurns={appendRoomTurns}
        />
      );

    case "closed":
      return (
        <Closing
          executiveName={company.executive.full_name}
          onContinuum={() => handlePhase("continuum")}
          onReset={handleReset}
        />
      );

    case "continuum":
      return (
        <ContinuumScreen
          state={state}
          mesh={mesh}
          companyDisplayName={company.display_name}
          executiveName={company.executive.full_name}
          persona={company.persona}
          derivedMetrics={company.derived_metrics}
          sourceManifest={company.source_manifest}
          onClose={() => handlePhase("entry")}
          onAppendTurns={appendContinuumTurns}
          onSetVideoOptIn={(v) => setState((s) => ({ ...s, videoOptIn: v }))}
          onReset={handleReset}
        />
      );
  }
}

interface ContinuumScreenProps {
  state: PersistedState;
  mesh: ReturnType<typeof signatureToGeometry>;
  companyDisplayName: string;
  executiveName: string;
  persona: typeof SHELL.persona;
  derivedMetrics: typeof SHELL.derived_metrics;
  sourceManifest: typeof SHELL.source_manifest;
  onClose: () => void;
  onAppendTurns: (turns: ConversationTurn[]) => void;
  onSetVideoOptIn: (v: PersistedState["videoOptIn"]) => void;
  onReset: () => void;
}

function ContinuumScreen({
  state, mesh, companyDisplayName, executiveName, persona, derivedMetrics, sourceManifest,
  onClose, onAppendTurns, onSetVideoOptIn, onReset,
}: ContinuumScreenProps) {
  const [videoBannerVisible, setVideoBannerVisible] = useState(false);

  // Surface the video offer after the second meaningful exchange OR after ~45s. Plan §6.
  useEffect(() => {
    if (state.videoOptIn !== "undecided") return;
    const meaningful = state.continuumLog.filter((t) => t.role === "user" && t.content.length > 10).length;
    if (meaningful >= 2) {
      setVideoBannerVisible(true);
      return;
    }
    const t = setTimeout(() => setVideoBannerVisible(true), 45_000);
    return () => clearTimeout(t);
  }, [state.continuumLog, state.videoOptIn]);

  const summary = priorRoomSummary(state.roomLog);

  return (
    <div className="min-h-screen flex flex-col">
      {summary && (
        <div className="border-b border-white/10 px-6 py-3 text-sm text-[var(--vessel-fg)]/70 italic">
          {summary}
        </div>
      )}
      <div className="flex-1 min-h-0">
        <Conversation
          persona={persona}
          derivedMetrics={derivedMetrics}
          sourceManifest={sourceManifest}
          memory={state.memory}
          initialLog={state.continuumLog}
          executiveName={executiveName}
          companyDisplayName={companyDisplayName}
          mesh={mesh}
          headerLabel={`Continuing with ${executiveName.split(/\s+/)[0]}`}
          onClose={onClose}
          onNewTurns={onAppendTurns}
          topBanner={
            videoBannerVisible && state.videoOptIn === "undecided" ? (
              <VideoOfferBand
                onMaybe={() => { onSetVideoOptIn("maybe"); setVideoBannerVisible(false); }}
                onTellMore={() => { onSetVideoOptIn("interested"); setVideoBannerVisible(false); }}
                onDismiss={() => { onSetVideoOptIn("declined"); setVideoBannerVisible(false); }}
              />
            ) : null
          }
        />
      </div>
      <div className="border-t border-white/10 px-6 py-2 flex items-center justify-between text-[10px] uppercase tracking-widest text-[var(--vessel-dim)]">
        <span>Continuum · video opt-in: {state.videoOptIn}</span>
        <button onClick={onReset} className="border-none text-[var(--vessel-dim)] hover:text-[var(--vessel-fg)]">
          Reset demo
        </button>
      </div>
    </div>
  );
}

function priorRoomSummary(roomLog: ConversationTurn[]): string | null {
  const firstAssistant = roomLog.find((t) => t.role === "assistant")?.content ?? "";
  const firstUser = roomLog.find((t) => t.role === "user")?.content ?? "";
  if (!firstAssistant) return null;
  const cleaned = firstAssistant.replace(/\[cite:[\w\-:.]+\]\s*/g, "").replace(/\s+/g, " ").trim();
  const trim = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  if (firstUser) return `When we last spoke, I noticed: "${trim(cleaned, 200)}" — and you said: "${trim(firstUser, 160)}".`;
  return `When we last spoke, I noticed: "${trim(cleaned, 240)}".`;
}
