// The `recall` tool — VESSEL's hedge against hallucination. Plan §4 reinforcement #1.
//
// Anthropic tool definition + the server-side runner. The model calls `recall` whenever it's about
// to assert a specific fact; we search both the persona's derived metrics (via citation refs) and
// the executive's memory_entries; the result tells the model whether it has standing to make the
// claim or whether to hedge.
//
// Tool-call frequency is observable. If it dips below an empirical floor, tighten the system prompt.

import type { Anthropic } from "@anthropic-ai/sdk";
import type { DerivedMetrics, MemoryEntry, SourceManifestEntry } from "@vessel/shared/types";

export const recallTool: Anthropic.Tool = {
  name: "recall",
  description:
    "Search what you know about this company before asserting a specific fact. Returns matching " +
    "items from your grounded knowledge sheet (Section 3) and from the executive's prior inputs " +
    "(Section 7). If recall returns no matching items, you do not have standing to assert the " +
    "specific fact — hedge instead.",
  input_schema: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description:
          "A short phrase describing the specific fact you're about to claim. Example: 'Permian basin compute build', 'renewable energy commitment by 2030', 'partnership with NVIDIA'.",
      },
    },
    required: ["query"],
  },
};

interface RecallContext {
  derived_metrics: DerivedMetrics;
  source_manifest: SourceManifestEntry[];
  memory_entries: MemoryEntry[];
}

interface RecallResult {
  query: string;
  hits: Array<
    | { kind: "metric"; label: string; value: string; citation_ref: string; confidence: string }
    | { kind: "manifest"; ref: string; title: string; excerpt: string }
    | { kind: "memory"; entry_kind: MemoryEntry["kind"]; content: string; citation_refs: string[] }
  >;
  guidance: string;
}

export function runRecall(query: string, ctx: RecallContext): RecallResult {
  const q = query.toLowerCase().trim();
  const hits: RecallResult["hits"] = [];

  // Derived metrics — flatten and lexically match.
  for (const [section, group] of Object.entries(ctx.derived_metrics) as [string, Record<string, unknown>][]) {
    for (const [label, m] of Object.entries(group)) {
      if (!m) continue;
      const items = Array.isArray(m) ? m : [m];
      for (const item of items) {
        const obj = item as { value: unknown; citation_ref: string; confidence: string };
        const text = `${section} ${label} ${stringify(obj.value)}`.toLowerCase();
        if (matches(text, q)) {
          hits.push({
            kind: "metric",
            label: `${section}.${label}`,
            value: stringify(obj.value),
            citation_ref: obj.citation_ref,
            confidence: obj.confidence,
          });
        }
      }
    }
  }

  // Source manifest — substring match against excerpts.
  for (const entry of ctx.source_manifest) {
    if (matches(entry.excerpt.toLowerCase(), q) || matches(entry.title.toLowerCase(), q)) {
      hits.push({
        kind: "manifest",
        ref: entry.ref,
        title: entry.title,
        excerpt: truncate(entry.excerpt, 240),
      });
    }
  }

  // Memory entries (executive-provided context, corrections).
  for (const e of ctx.memory_entries) {
    if (e.redacted || e.superseded_by_id || e.kind === "retracted") continue;
    if (matches(e.content.toLowerCase(), q)) {
      hits.push({
        kind: "memory",
        entry_kind: e.kind,
        content: truncate(e.content, 240),
        citation_refs: e.citation_refs,
      });
    }
  }

  const guidance = hits.length === 0
    ? "No grounded items match. You do not have standing to assert this specific fact. Hedge using the phrases in Section 6, or invite the executive to tell you."
    : `Found ${hits.length} grounded item(s). When you reference this in your reply, include the [cite:ref] marker(s) shown.`;

  return { query, hits, guidance };
}

function matches(haystack: string, q: string): boolean {
  // Bag-of-words overlap >= 1 token (>2 chars). Cheap and good enough for the demo;
  // PROD: pgvector cosine sim against signature_embedding + BM25 over corpus.
  const tokens = q.split(/\s+/).filter((t) => t.length > 2);
  return tokens.some((t) => haystack.includes(t));
}

function truncate(s: string, n: number): string {
  return s.length <= n ? s : s.slice(0, n - 1) + "…";
}

function stringify(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  return JSON.stringify(v);
}
