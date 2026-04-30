"use client";

import { useState, useCallback } from "react";
import type { MeshGraph } from "@vessel/three-d";
import { Assembly40s } from "./Assembly40s";
import { Conversation } from "./Conversation";

type Phase = "establishment" | "assembling" | "exchange" | "closed";

interface Props {
  sessionId: string;
  executiveName: string;
  companyDisplayName: string;
  roomNumber: number;
  mesh: MeshGraph;
}

export function RoomExperience({ sessionId, executiveName, companyDisplayName, roomNumber, mesh }: Props) {
  const [phase, setPhase] = useState<Phase>("establishment");

  const onAssemblyComplete = useCallback(() => setPhase("exchange"), []);
  const onClose = useCallback(() => setPhase("closed"), []);

  return (
    <main className="min-h-screen w-screen overflow-hidden flex flex-col">
      {phase === "establishment" && (
        <Establishment
          companyDisplayName={companyDisplayName}
          roomNumber={roomNumber}
          onBegin={() => setPhase("assembling")}
        />
      )}
      {phase === "assembling" && (
        <Assembly40s mesh={mesh} onComplete={onAssemblyComplete} />
      )}
      {phase === "exchange" && (
        <Conversation
          sessionId={sessionId}
          executiveName={executiveName}
          mesh={mesh}
          onClose={onClose}
        />
      )}
      {phase === "closed" && (
        <Closing executiveName={executiveName} sessionId={sessionId} />
      )}
    </main>
  );
}

function Establishment({
  companyDisplayName,
  roomNumber,
  onBegin,
}: { companyDisplayName: string; roomNumber: number; onBegin: () => void }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-8 text-center">
      <div className="text-xs uppercase tracking-widest text-[var(--vessel-dim)]">
        Room {roomNumber}
      </div>
      <h1 className="mt-12 text-2xl md:text-4xl leading-relaxed font-serif max-w-2xl">
        An intelligence was built from {companyDisplayName}'s infrastructure.
      </h1>
      <p className="mt-12 max-w-md text-base md:text-lg text-[var(--vessel-fg)]/80 leading-relaxed">
        Proceeding will bring it to life. This will take 40 seconds. It cannot be undone.
      </p>
      <button
        type="button"
        onClick={onBegin}
        className="mt-16 px-12 py-3 text-sm uppercase tracking-widest"
      >
        Begin
      </button>
    </div>
  );
}

function Closing({ executiveName, sessionId }: { executiveName: string; sessionId: string }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-8 text-center">
      <div className="text-xs uppercase tracking-widest text-[var(--vessel-dim)]">
        VESSEL is yours now.
      </div>
      <p className="mt-12 max-w-md text-base text-[var(--vessel-fg)]/70">
        The host will return shortly with your piece. Save the link below — VESSEL will be there when you return.
      </p>
      <div className="mt-12 flex flex-col gap-2 items-center">
        <code className="text-xs text-[var(--vessel-dim)] tracking-wider">
          {typeof window !== "undefined" ? `${window.location.origin}/v/me` : "/v/me"}
        </code>
        <div className="text-[10px] uppercase tracking-widest text-[var(--vessel-dim)] mt-2">
          session: {sessionId.slice(0, 8)} · {executiveName}
        </div>
      </div>
    </div>
  );
}
