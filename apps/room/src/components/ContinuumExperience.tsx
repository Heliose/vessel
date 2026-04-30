"use client";

// Continuum surface. Visually calmer than the room — no 40s sequence, no host hand-off.
// The video offer band is rendered separately from VESSEL's voice (plan §6).

import { useState } from "react";
import type { MeshGraph } from "@vessel/three-d";
import { Conversation } from "./Conversation";

interface Props {
  sessionId: string;
  executiveName: string;
  mesh: MeshGraph;
  priorSummary: string | null;
}

export function ContinuumExperience({ sessionId, executiveName, mesh, priorSummary }: Props) {
  const [videoOfferDismissed, setVideoOfferDismissed] = useState(false);
  const [videoOfferShown, setVideoOfferShown] = useState(false);

  // Show the video offer band only after the executive has actually engaged (handled by counting
  // their messages — see Conversation prop). PROD: trigger after second "meaningful" exchange,
  // measured by turn length + topic shift.

  return (
    <div className="min-h-screen flex flex-col">
      {priorSummary && (
        <div className="border-b border-white/10 px-6 py-3 text-sm text-[var(--vessel-fg)]/70 italic">
          {priorSummary}
        </div>
      )}

      {videoOfferShown && !videoOfferDismissed && (
        <VideoOfferBand onMaybe={() => setVideoOfferDismissed(true)} />
      )}

      <div className="flex-1 flex">
        <Conversation
          sessionId={sessionId}
          executiveName={executiveName}
          mesh={mesh}
          onClose={() => {}}
        />
      </div>

      {/* Trip the video offer to visible after a short delay — coarse heuristic for MVP. */}
      <DelayedShow onShow={() => setVideoOfferShown(true)} delayMs={45_000} />
    </div>
  );
}

// Visually distinct: beige on white, NOT VESSEL's voice. Plan §6 verbatim.
function VideoOfferBand({ onMaybe }: { onMaybe: () => void }) {
  return (
    <div className="bg-[#f5efe1] text-[#3a2e1a] px-6 py-3 flex items-center justify-between gap-6 border-b border-[#d8cfb8]">
      <p className="text-sm leading-snug max-w-3xl">
        This conversation can be turned into a 90-second video. Your words, your position, your name on it. Infosys in the credits. Decide at the end.
      </p>
      <div className="flex gap-2">
        <button
          onClick={onMaybe}
          className="text-xs uppercase tracking-widest px-4 py-2 border-[#3a2e1a] text-[#3a2e1a] hover:bg-[#3a2e1a] hover:text-[#f5efe1]"
        >
          Maybe
        </button>
        <button
          onClick={onMaybe}
          className="text-xs uppercase tracking-widest px-4 py-2 border-[#3a2e1a] text-[#3a2e1a] hover:bg-[#3a2e1a] hover:text-[#f5efe1]"
        >
          Tell me more
        </button>
      </div>
    </div>
  );
}

function DelayedShow({ onShow, delayMs }: { onShow: () => void; delayMs: number }) {
  if (typeof window !== "undefined") {
    setTimeout(onShow, delayMs);
  }
  return null;
}
