// Browser port of apps/room/src/server/scripted-turn.ts.
// Async generator that yields text chunks for streaming UX. No server, no LLM.

import type {
  PersonaSpec,
  ConversationTurn,
  DerivedMetrics,
  SourceManifestEntry,
  MemoryEntry,
  ObservationSeed,
} from "../types";
import { runRecall } from "./recall";

const SPECIFIC_QUESTION_PATTERNS = [
  /\bhow many\b/i, /\bhow much\b/i,
  /\bwhat'?s? (the|your) (number|figure|count|cost|capacity|capex|revenue|share)\b/i,
  /\b(in|at|for) which (year|quarter|country)\b/i,
  /\bwhich (vendor|cloud|hyperscaler|partner|company|peer)\b/i,
  /\bdo you have\b/i, /\bgive me a number\b/i,
  /\bpredict\b/i, /\bforecast\b/i, /\bstock price\b/i, /\bguidance\b/i,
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

export interface ScriptedTurnInput {
  persona: PersonaSpec;
  executiveName: string;
  companyDisplayName: string;
  conversationLog: ConversationTurn[];
  userMessage: string;
  derivedMetrics: DerivedMetrics;
  sourceManifest: SourceManifestEntry[];
  memoryEntries: MemoryEntry[];
}

export interface ScriptedTurnOutput {
  text: string;
  cited: string[];
}

export type ScriptedEvent =
  | { type: "delta"; text: string }
  | { type: "end"; cited: string[] };

/** Async-iterable: yields delta events so the UI can stream text in. */
export async function* scriptedTurnStream(input: ScriptedTurnInput): AsyncGenerator<ScriptedEvent, void, void> {
  const priorAssistantTurns = input.conversationLog.filter((t) => t.role === "assistant").length;
  const priorUserTurns = input.conversationLog.filter((t) => t.role === "user").length;
  const isFirstTurn = priorUserTurns === 0;

  let text: string;
  let cited: string[] = [];

  if (isFirstTurn) {
    const seed = input.persona.observation_seeds[0]!;
    text = formatFirstTurn(input.executiveName, seed);
    cited = seed.citation_refs;
  } else if (priorAssistantTurns >= 4 || priorAssistantTurns >= input.persona.observation_seeds.length) {
    text = pick(CLOSINGS, priorAssistantTurns);
  } else if (looksLikeSpecificQuestion(input.userMessage)) {
    const recallResult = runRecall(input.userMessage, {
      derived_metrics: input.derivedMetrics,
      source_manifest: input.sourceManifest,
      memory_entries: input.memoryEntries,
    });
    if (recallResult.hits.length === 0) {
      text = pick(HEDGES, priorAssistantTurns);
    } else {
      const hit = recallResult.hits[0]!;
      const ref = hit.kind === "metric" ? hit.citation_ref : hit.kind === "manifest" ? hit.ref : (hit.citation_refs[0] ?? "");
      const value = hit.kind === "metric" ? hit.value : hit.kind === "manifest" ? hit.title : hit.content;
      text = `From what's been published [cite:${ref}], I can see "${truncate(value, 140)}". I wouldn't go further than that on my own.`;
      cited = ref ? [ref] : [];
    }
  } else {
    const seedIdx = priorAssistantTurns % input.persona.observation_seeds.length;
    const seed = input.persona.observation_seeds[seedIdx]!;
    text = formatFollowupTurn(seed, priorAssistantTurns);
    cited = seed.citation_refs;
  }

  // Stream chunked.
  const tokens = text.split(/(\s+)/);
  let buf = "";
  let count = 0;
  for (const tok of tokens) {
    buf += tok;
    if (/\S/.test(tok)) count++;
    if (count >= 3 || /[.!?\n]$/.test(tok)) {
      yield { type: "delta", text: buf };
      buf = "";
      count = 0;
      await sleep(70 + Math.floor(Math.random() * 60));
    }
  }
  if (buf) yield { type: "delta", text: buf };
  yield { type: "end", cited };
}

function formatFirstTurn(executiveName: string, seed: ObservationSeed): string {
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

function formatFollowupTurn(seed: ObservationSeed, turnIdx: number): string {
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
  if (/\b\d+\b/.test(m) && /\?$/.test(m)) return true;
  return false;
}

function pick<T>(arr: T[], i: number): T {
  return arr[i % arr.length]!;
}

function truncate(s: string, n: number): string {
  return s.length <= n ? s : s.slice(0, n - 1) + "…";
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
