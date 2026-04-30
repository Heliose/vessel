// Scripted-turn engine. No LLM. Used when ANTHROPIC_API_KEY is unset (or VESSEL_MOCK=1) so the
// full user journey can be walked end-to-end without any API key.
//
// Behavior is grounded in the persona's pre-approved observation_seeds — VESSEL never says anything
// it didn't already have permission to say at persona-approval time, which is the same posture as
// the LLM-backed path. The illusion is mostly about pacing (chunked streaming) and routing
// (specific-question detection → hedge; otherwise → next unused seed → close).

import "server-only";
import type {
  PersonaSpec,
  ConversationTurn,
  DerivedMetrics,
  SourceManifestEntry,
  MemoryEntry,
} from "@vessel/shared";
import { runRecall } from "@vessel/persona/recall";

interface ScriptedTurnInput {
  persona: PersonaSpec;
  executiveName: string;
  companyDisplayName: string;
  conversationLog: ConversationTurn[];
  userMessage: string;
  derivedMetrics: DerivedMetrics;
  sourceManifest: SourceManifestEntry[];
  memoryEntries: MemoryEntry[];
  emit: (obj: unknown) => void;
}

interface ScriptedTurnOutput {
  text: string;
  cited: string[];
}

const SPECIFIC_QUESTION_PATTERNS = [
  /\bhow many\b/i,
  /\bhow much\b/i,
  /\bwhat'?s? (the|your) (number|figure|count|cost|capacity|capex|revenue|share)\b/i,
  /\b(in|at|for) which (year|quarter|country)\b/i,
  /\bwhich (vendor|cloud|hyperscaler|partner|company|peer)\b/i,
  /\bdo you have\b/i,
  /\bgive me a number\b/i,
  /\bpredict\b/i,
  /\bforecast\b/i,
  /\bstock price\b/i,
  /\bguidance\b/i,
];

const HEDGES = [
  "That's outside what I can see from here. Tell me, and I'll think with you.",
  "I'd be making it up. I won't.",
  "I can see the shape of it, but I can't tell from here. What do you know that I don't?",
  "From what's been published, I can't ground that. I won't invent it.",
];

const TRANSITIONS = [
  "I hear you.\n\n",
  "Yes. And while you said that, I noticed something I hadn't named yet.\n\n",
  "I'll come back to that. There's another shape I want to point to first.\n\n",
  "Thank you. Let me look at one more thing.\n\n",
];

const CLOSINGS = [
  "I'll be here when you return.",
  "The host is at the door. I'll wait for you.",
];

export async function scriptedTurn(input: ScriptedTurnInput): Promise<ScriptedTurnOutput> {
  const priorAssistantTurns = input.conversationLog.filter((t) => t.role === "assistant").length;
  const priorUserTurns = input.conversationLog.filter((t) => t.role === "user").length;
  const isFirstTurn = priorUserTurns === 0;

  // Decide what to do this turn.
  let text: string;
  let cited: string[] = [];

  if (isFirstTurn) {
    const seed = input.persona.observation_seeds[0]!;
    text = formatFirstTurn(input.executiveName, input.companyDisplayName, seed);
    cited = seed.citation_refs;
  } else if (priorAssistantTurns >= 4 || priorAssistantTurns >= input.persona.observation_seeds.length) {
    // After 4 observations the room moment naturally winds down.
    text = pick(CLOSINGS, priorAssistantTurns);
  } else if (looksLikeSpecificQuestion(input.userMessage)) {
    // Demonstrate the hedging behavior — also "call recall" for narrative effect.
    const recallResult = runRecall(input.userMessage, {
      derived_metrics: input.derivedMetrics,
      source_manifest: input.sourceManifest,
      memory_entries: input.memoryEntries,
    });
    if (recallResult.hits.length === 0) {
      text = pick(HEDGES, priorAssistantTurns);
    } else {
      // We do have a grounded reference for it — produce a hedged statement using the recall hit.
      const hit = recallResult.hits[0]!;
      const ref = hit.kind === "metric" ? hit.citation_ref : hit.kind === "manifest" ? hit.ref : (hit.citation_refs[0] ?? "");
      const value = hit.kind === "metric" ? hit.value : hit.kind === "manifest" ? hit.title : hit.content;
      text = `From what's been published [cite:${ref}], I can see "${truncate(value, 140)}". I wouldn't go further than that on my own.`;
      cited = [ref];
    }
  } else {
    // Pick the next unused observation seed (in order — deterministic).
    const seed = input.persona.observation_seeds[priorAssistantTurns]
      ?? input.persona.observation_seeds[priorAssistantTurns % input.persona.observation_seeds.length]!;
    text = formatFollowupTurn(seed, priorAssistantTurns);
    cited = seed.citation_refs;
  }

  await streamText(text, input.emit);
  return { text, cited };
}

function formatFirstTurn(executiveName: string, companyDisplayName: string, seed: { text: string; hedge: string; follow_up: string; citation_refs: string[] }): string {
  const firstName = executiveName.split(/\s+/)[0] ?? executiveName;
  const cites = seed.citation_refs.map((r) => `[cite:${r}]`).join(" ");
  return [
    `${firstName}.`,
    "",
    `${seed.hedge.replace(/[…\.]+$/, "")} — ${seed.text}`,
    "",
    cites,
    "",
    seed.follow_up,
  ].join("\n");
}

function formatFollowupTurn(seed: { text: string; hedge: string; follow_up: string; citation_refs: string[] }, turnIdx: number): string {
  const transition = pick(TRANSITIONS, turnIdx);
  const cites = seed.citation_refs.map((r) => `[cite:${r}]`).join(" ");
  return [
    transition.trimEnd(),
    "",
    `${seed.hedge.replace(/[…\.]+$/, "")} — ${seed.text}`,
    "",
    cites,
    "",
    seed.follow_up,
  ].join("\n");
}

function looksLikeSpecificQuestion(message: string): boolean {
  const m = message.trim();
  if (!m) return false;
  if (SPECIFIC_QUESTION_PATTERNS.some((re) => re.test(m))) return true;
  // "How [is|are|was|were]" without quantifiers is fine; "[number] [unit]" requests are not.
  if (/\b\d+\b/.test(m) && /\?$/.test(m)) return true;
  return false;
}

function pick<T>(arr: T[], i: number): T {
  return arr[i % arr.length]!;
}

function truncate(s: string, n: number): string {
  return s.length <= n ? s : s.slice(0, n - 1) + "…";
}

// Stream the text in word-group chunks, ~70ms apart, so the UI feels like the LLM streaming path.
async function streamText(text: string, emit: (obj: unknown) => void): Promise<void> {
  // Split preserving whitespace. Group 2-4 tokens per chunk.
  const tokens = text.split(/(\s+)/);
  let buf = "";
  let count = 0;
  for (const tok of tokens) {
    buf += tok;
    if (/\S/.test(tok)) count++;
    if (count >= 3 || /[.!?\n]$/.test(tok)) {
      emit({ type: "delta", text: buf });
      buf = "";
      count = 0;
      await sleep(70 + Math.floor(Math.random() * 60));
    }
  }
  if (buf) emit({ type: "delta", text: buf });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
