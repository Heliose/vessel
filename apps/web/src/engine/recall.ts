// Browser port of @vessel/persona/recall — pure logic, no LLM.
// Mirrors the bag-of-words match the server uses; PROD: pgvector + BM25.

import type { DerivedMetrics, MemoryEntry, SourceManifestEntry } from "../types";

interface RecallContext {
  derived_metrics: DerivedMetrics;
  source_manifest: SourceManifestEntry[];
  memory_entries: MemoryEntry[];
}

export interface RecallResult {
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

  for (const entry of ctx.source_manifest) {
    if (matches(entry.excerpt.toLowerCase(), q) || matches(entry.title.toLowerCase(), q)) {
      hits.push({ kind: "manifest", ref: entry.ref, title: entry.title, excerpt: truncate(entry.excerpt, 240) });
    }
  }

  for (const e of ctx.memory_entries) {
    if (e.redacted || e.superseded_by_id || e.kind === "retracted") continue;
    if (matches(e.content.toLowerCase(), q)) {
      hits.push({ kind: "memory", entry_kind: e.kind, content: truncate(e.content, 240), citation_refs: e.citation_refs });
    }
  }

  const guidance = hits.length === 0
    ? "No grounded items match. You do not have standing to assert this specific fact. Hedge instead."
    : `Found ${hits.length} grounded item(s).`;
  return { query, hits, guidance };
}

function matches(haystack: string, q: string): boolean {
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
