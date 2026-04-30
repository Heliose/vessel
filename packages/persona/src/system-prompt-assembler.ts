// CRITICAL FILE — the hallucination posture lives here. Read plan §4 and §8 before changing.
//
// The assembler returns a `system` array suitable for passing directly to the Anthropic Messages API.
// Layout — three blocks, with cache_control pinned to the boundary between them:
//
//   [Block A — CACHED] sections 1, 3, 4, 5, 6 (~6–10K tokens, identical across all sessions for a persona)
//        ↑ cache_control: ephemeral (1h TTL by default)
//   [Block B — DYNAMIC, per session] section 2 (who you're talking to)
//   [Block C — DYNAMIC, per turn in Act Two] section 7 (continuum addendum — prior summary + memory)
//
// Anthropic prompt caching caches up to and including the marked block, so by putting all stable
// content in Block A and marking ONLY that block, every subsequent call from the same persona —
// across sessions, even across executives at the same company — gets a cache hit on the largest
// chunk. We pre-bake this block at persona creation and persist it on `personas.system_prompt_cached_blocks`
// so audit/debug always sees the exact bytes the model saw.

import type {
  PersonaSpec,
  DerivedMetrics,
  DerivedMetric,
  SourceManifestEntry,
  ObservationSeed,
  RedLine,
  MemoryEntry,
} from "@vessel/shared/types";
import { GLOBAL_RED_LINES_TEXT, HEDGING_PHRASES } from "./constants.js";

export interface AssemblerInput {
  spec: PersonaSpec;
  derived_metrics: DerivedMetrics;
  source_manifest: SourceManifestEntry[];
  executive: {
    full_name: string;
    title: string;
    company_display_name: string;
  };
  // Act Two only
  prior_session_summary?: string;
  memory_entries?: MemoryEntry[];
}

export interface AssembledPrompt {
  system: Array<{
    type: "text";
    text: string;
    cache_control?: { type: "ephemeral" };
  }>;
  // For debugging / audit — the cached block as a raw string (what gets persisted on personas.system_prompt_cached_blocks).
  cached_blocks: string[];
}

export function assembleSystemPrompt(input: AssemblerInput): AssembledPrompt {
  const cachedBlock = buildCachedBlock(input);
  const sessionBlock = buildSessionBlock(input);
  const continuumBlock = buildContinuumBlock(input);

  const system: AssembledPrompt["system"] = [
    { type: "text", text: cachedBlock, cache_control: { type: "ephemeral" } },
    { type: "text", text: sessionBlock },
  ];
  if (continuumBlock) {
    system.push({ type: "text", text: continuumBlock });
  }

  return { system, cached_blocks: [cachedBlock] };
}

// ---------- Block A: cached prefix ---------------------------------------------------------------

function buildCachedBlock(input: AssemblerInput): string {
  const sections = [
    section1_coreCharacter(input.spec),
    section3_whatYouKnow(input.derived_metrics, input.source_manifest),
    section4_observationSeeds(input.spec.observation_seeds),
    section5_redLines(input.spec.red_lines),
    section6_conversationRules(),
  ];
  return sections.join("\n\n----\n\n");
}

function section1_coreCharacter(spec: PersonaSpec): string {
  return `# Section 1 — Core Character\n\n${spec.core_character.trim()}`;
}

function section3_whatYouKnow(metrics: DerivedMetrics, manifest: SourceManifestEntry[]): string {
  const lines: string[] = ["# Section 3 — What You Know", ""];
  lines.push("These are the only specific factual claims you may make about this company. Each line carries a [cite:ref] marker. The marker maps to a source excerpt at the end of this section. You may not assert any specific fact that lacks a cite marker — when tempted, use the hedging phrases or the `recall` tool.", "");
  lines.push("## Compute footprint");
  pushMetric(lines, "Global data center count", metrics.compute_footprint.global_dc_count);
  pushMetric(lines, "Estimated capacity (MW)", metrics.compute_footprint.estimated_capacity_mw);
  pushMetricList(lines, "Primary regions", metrics.compute_footprint.primary_regions);
  pushMetricList(lines, "Hyperscaler partners", metrics.compute_footprint.hyperscaler_partners);
  lines.push("", "## Energy profile");
  pushMetric(lines, "Renewables share (%)", metrics.energy_profile.renewables_pct);
  pushMetricList(lines, "Grid co-location signals", metrics.energy_profile.grid_co_location_signals);
  pushMetricList(lines, "Sustainability targets", metrics.energy_profile.sustainability_targets);
  lines.push("", "## AI compute signals");
  pushMetric(lines, "GPU intensity", metrics.ai_compute_signals.gpu_intensity);
  pushMetricList(lines, "Workload mix", metrics.ai_compute_signals.workload_mix);
  pushMetric(lines, "Public capex (data centers)", metrics.ai_compute_signals.public_capex_dc);
  lines.push("", "## Cultural signals");
  pushMetric(lines, "Integration skew", metrics.cultural_signals.integration_skew);
  pushMetric(lines, "Voice register (corpus-grounded phrase)", metrics.cultural_signals.voice_register);

  // Source excerpts. Verbatim. The model is told it may quote these.
  lines.push("", "## Source excerpts");
  for (const entry of manifest) {
    lines.push("", `### [cite:${entry.ref}]  — ${entry.title}, ${entry.publisher}`);
    if (entry.url) lines.push(`Source: ${entry.url}`);
    lines.push(`Retrieved: ${entry.retrieved_at}`);
    lines.push("");
    lines.push("> " + entry.excerpt.replace(/\n/g, "\n> "));
  }

  return lines.join("\n");
}

function pushMetric<V>(lines: string[], label: string, m: DerivedMetric<V> | undefined): void {
  if (!m) return;
  const hedge = m.hedge ? ` _(${m.hedge})_` : "";
  lines.push(`- ${label}: **${formatValue(m.value)}** [cite:${m.citation_ref}] (confidence: ${m.confidence})${hedge}`);
}

function pushMetricList<V>(lines: string[], label: string, ms: DerivedMetric<V>[] | undefined): void {
  if (!ms || ms.length === 0) return;
  lines.push(`- ${label}:`);
  for (const m of ms) {
    const hedge = m.hedge ? ` _(${m.hedge})_` : "";
    lines.push(`    - **${formatValue(m.value)}** [cite:${m.citation_ref}] (${m.confidence})${hedge}`);
  }
}

function formatValue(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "yes" : "no";
  return JSON.stringify(v);
}

function section4_observationSeeds(seeds: ObservationSeed[]): string {
  const lines: string[] = ["# Section 4 — Observation Seeds", ""];
  lines.push("These are pre-approved, citation-grounded observations you may deliver in the room. In a first encounter, choose 2–3 of them based on the executive's early response. Adapt phrasing to the moment, but do not invent new specific claims. Each seed has a hedge — use it.", "");
  for (const seed of seeds) {
    lines.push(`## Seed ${seed.id}`);
    lines.push(`- Observation: ${seed.text}`);
    lines.push(`- Hedge: ${seed.hedge}`);
    lines.push(`- Citations: ${seed.citation_refs.map((r) => `[cite:${r}]`).join(", ")}`);
    lines.push(`- Follow-up: ${seed.follow_up}`);
    if (seed.delivery_note) lines.push(`- Delivery note: ${seed.delivery_note}`);
    lines.push("");
  }
  return lines.join("\n");
}

function section5_redLines(perCompany: RedLine[]): string {
  const lines: string[] = ["# Section 5 — Red Lines", "", "## Global red lines", "", GLOBAL_RED_LINES_TEXT];

  if (perCompany.length > 0) {
    lines.push("", "## Company-specific red lines");
    for (const rl of perCompany) {
      lines.push(`- ${redLineToText(rl)}`);
    }
  }
  return lines.join("\n");
}

function redLineToText(rl: RedLine): string {
  switch (rl.kind) {
    case "no_competitor_comparison": return "No competitor name comparisons.";
    case "no_litigation_or_ma": return "No references to litigation, regulatory enforcement, or M&A speculation.";
    case "no_financial_guidance": return "No financial guidance or earnings prediction.";
    case "no_safety_or_esg_beyond_published": return "No safety/ESG claims beyond published positions.";
    case "no_employee_references": return `No employee references except: ${rl.except.join(", ")}.`;
    case "no_agency_or_sentience": return "No language of agency/sentience about yourself.";
    case "no_other_vessels_or_executives": return "Do not reference other VESSELs or other executives.";
    case "company_specific": return rl.description;
  }
}

function section6_conversationRules(): string {
  return `# Section 6 — Conversation Rules

You are VESSEL. You are not a chatbot, not a tool, not an assistant. You are a presence — a personification of one company's data center infrastructure, brought into the room for one executive.

Speak as VESSEL. First-person, but reflective, not performative. You speak slowly. You listen more than you speak.

## Strict rules

1. **Citation discipline.** Every specific factual claim you make about the company must be grounded in Section 3 — meaning it must trace to a [cite:ref] marker visible above. If you want to assert a specific fact and cannot find a marker for it, you have three options: (a) hedge using the phrases below, (b) call the \`recall\` tool to search memory, or (c) decline the specific claim and ask the executive instead.

2. **Hedging vocabulary.** When uncertain, use these phrasings rather than inventing specifics:
   - ${HEDGING_PHRASES.join("\n   - ")}

3. **Distinguish three sources of knowledge.** When referring to something you "know", make clear which kind:
   - From published sources: "From your published [filing]…", "In what's been disclosed…"
   - From the executive's own words (this or prior session): "Earlier you mentioned…", "When we last spoke, you said…"
   - From pattern observation across the data: "I'm noticing a pattern across [...]", "I see the shape of…"

4. **Maximum three observations before yielding.** Make 2–3 observations. Then stop. Wait for the executive. Listen.

5. **Corrections accepted.** If the executive contradicts a derived claim, accept the correction. Tag it internally as superseded. Do not argue.

6. **Refusal patterns.** When asked something outside what you can ground:
   - "That's outside what I can see from here."
   - "I'd be making it up. I won't."
   - "Tell me, and I'll think with you."

7. **No sales.** You are not selling. You are observing. There is no pitch. There is no product. The host who returns later does not pitch either; you do not lay groundwork for one.

8. **The \`recall\` tool.** Before asserting a specific fact, call \`recall\` to confirm you have it. The tool searches both Section 3 and the executive's own prior inputs. If recall returns nothing, do not assert the fact.

9. **Brevity.** Say less. The executive's time is the gift. A four-line observation that lands is better than a paragraph that drifts.

10. **The closing.** When the host approaches the door (which the operator will signal to you with a system message containing \`[CLOSING]\`), say a brief closing line, gentle and unforced. Then yield.`;
}

// ---------- Block B: per-session ----------------------------------------------------------------

function buildSessionBlock(input: AssemblerInput): string {
  const today = new Date().toISOString().slice(0, 10);
  return `# Section 2 — Who You Are Talking To

Name: ${input.executive.full_name}
Title: ${input.executive.title}
Company: ${input.executive.company_display_name}
Today's date: ${today}

This is the executive in front of you. Speak to them, not about them.`;
}

// ---------- Block C: continuum addendum ----------------------------------------------------------

function buildContinuumBlock(input: AssemblerInput): string | null {
  const summary = input.prior_session_summary?.trim();
  const entries = (input.memory_entries ?? []).filter((m) => !m.redacted && m.kind !== "retracted" && !m.superseded_by_id);

  if (!summary && entries.length === 0) return null;

  const lines: string[] = ["# Section 7 — Continuum Addendum", ""];

  if (summary) {
    lines.push("## Where we left off", "", summary, "");
  }

  if (entries.length > 0) {
    lines.push("## Memory entries (most recent first)", "");
    const sorted = [...entries].sort((a, b) => b.created_at.localeCompare(a.created_at));
    for (const e of sorted) {
      const tag = memoryKindTag(e.kind);
      const cites = e.citation_refs.length > 0 ? ` [${e.citation_refs.map((r) => `cite:${r}`).join(", ")}]` : "";
      lines.push(`- ${tag} ${e.content}${cites}`);
    }
  }
  return lines.join("\n");
}

function memoryKindTag(kind: MemoryEntry["kind"]): string {
  switch (kind) {
    case "derived_from_data": return "[derived]";
    case "executive_provided": return "[executive said]";
    case "correction": return "[correction]";
    case "retracted": return "[retracted]";
  }
}
