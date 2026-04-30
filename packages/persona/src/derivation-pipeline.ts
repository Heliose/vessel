// Derivation pipeline — Stage 2 (metric extraction) + Stage 3 (persona crafting). Plan §4.
//
// Stage 1 (corpus ingestion) is operator-driven and lives in apps/control. By the time anything in
// this file runs, the operator has produced a SourceManifestEntry[] and a stitched markdown corpus.
//
// Stage 2 — Opus 4.7, structured tool use, temperature 0. The model walks the corpus and emits
// derived_metrics where every entry has a citation_ref into the manifest. Uncited claims are
// dropped server-side rather than synthesized — this is the load-bearing constraint.
//
// Stage 3 — Opus 4.7 with extended thinking. Takes derived_metrics + corpus excerpts and produces
// a PersonaSpec. Output is reviewed by a strategist (apps/control UI) before status flips to
// 'approved'. Voice samples are pre-generated at this stage; rejecting one re-runs only Stage 3.

import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type {
  DerivedMetrics,
  SourceManifestEntry,
  PersonaSpec,
  ObservationSeed,
} from "@vessel/shared/types";
import { MODELS } from "./constants.js";

// ---------- Stage 2: metric extraction -----------------------------------------------------------

const recordMetricInputSchema = {
  type: "object" as const,
  properties: {
    section: { type: "string", enum: ["compute_footprint", "energy_profile", "ai_compute_signals", "cultural_signals"] },
    label: { type: "string", description: "The metric name within the section, e.g. 'global_dc_count'." },
    value: { description: "The metric value. Type depends on the metric — number, string, or array of strings." },
    citation_ref: { type: "string", description: "Must match an entry in the source manifest." },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    hedge: { type: "string", description: "Optional natural-language hedge VESSEL should use when stating this." },
  },
  required: ["section", "label", "value", "citation_ref", "confidence"],
};

const recordMetricTool: Anthropic.Tool = {
  name: "record_metric",
  description:
    "Record a single derived metric with its citation. Call this once per fact you can ground. " +
    "Do not record a metric without a citation_ref that matches the source manifest. If you cannot " +
    "find a citation for something, do not record it — silence is correct.",
  input_schema: recordMetricInputSchema,
};

const STAGE2_SYSTEM = `You are a careful research assistant building an "infrastructure signature" for a target company. You will be given:
1. A list of source manifest entries — each with a stable \`ref\`, a title, a publisher, a retrieval date, and a verbatim excerpt.
2. A stitched corpus of the underlying source material.

Your job is to extract derived metrics that are GROUNDED in the manifest. For each metric you record, you must:
- Provide a \`citation_ref\` that matches an entry in the manifest.
- Choose the appropriate \`section\` and \`label\`.
- Set \`confidence\` honestly: high = directly stated in source; medium = derived from source via simple arithmetic or strong implication; low = inferred but defensible.
- Optionally provide a \`hedge\` — a natural-language phrase VESSEL can use when stating this metric.

Do not record metrics you cannot cite. If the corpus is silent on a topic, leave it unrecorded.

Sections and labels you may use:
- compute_footprint.global_dc_count (number)
- compute_footprint.estimated_capacity_mw (string, e.g. "180-220")
- compute_footprint.primary_regions (string per call — record each region separately)
- compute_footprint.hyperscaler_partners (string per call — record each partner separately)
- energy_profile.renewables_pct (number)
- energy_profile.grid_co_location_signals (string per call)
- energy_profile.sustainability_targets (string per call)
- ai_compute_signals.gpu_intensity ("low" | "medium" | "high")
- ai_compute_signals.workload_mix (string per call)
- ai_compute_signals.public_capex_dc (string)
- cultural_signals.integration_skew ("vertical" | "balanced" | "hyperscaler_leaned")
- cultural_signals.voice_register (string — a short corpus-grounded phrase about how the company writes about itself)

Call \`record_metric\` once per fact. When you have recorded everything you can ground, end your turn without further tool calls.`;

export interface ExtractMetricsInput {
  client: Anthropic;
  source_manifest: SourceManifestEntry[];
  corpus_markdown: string;
  company_display_name: string;
}

export async function extractMetrics(input: ExtractMetricsInput): Promise<DerivedMetrics> {
  const manifestRefs = new Set(input.source_manifest.map((e) => e.ref));
  const out: DerivedMetrics = {
    compute_footprint: {},
    energy_profile: {},
    ai_compute_signals: {},
    cultural_signals: {},
  };

  const userMessage = formatStage2User(input);
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: userMessage }];

  // Tool-use loop. We don't actually run a server-side recorder; we just collect tool_use blocks
  // and feed back tool_result confirmations so the model continues until it stops calling.
  for (let step = 0; step < 50; step++) {
    const resp = await input.client.messages.create({
      model: MODELS.prebake,
      max_tokens: 4096,
      system: STAGE2_SYSTEM,
      tools: [recordMetricTool],
      messages,
      temperature: 0,
    });

    const toolUses = resp.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (toolUses.length === 0 || resp.stop_reason !== "tool_use") break;

    const toolResults: Anthropic.ToolResultBlockParam[] = [];
    for (const tu of toolUses) {
      const validated = validateMetricCall(tu.input, manifestRefs);
      if (validated.ok) {
        applyMetric(out, validated.value);
        toolResults.push({ type: "tool_result", tool_use_id: tu.id, content: "recorded" });
      } else {
        toolResults.push({ type: "tool_result", tool_use_id: tu.id, content: `dropped: ${validated.error}`, is_error: true });
      }
    }

    messages.push({ role: "assistant", content: resp.content });
    messages.push({ role: "user", content: toolResults });
  }

  return out;
}

const metricCallSchema = z.object({
  section: z.enum(["compute_footprint", "energy_profile", "ai_compute_signals", "cultural_signals"]),
  label: z.string(),
  value: z.unknown(),
  citation_ref: z.string(),
  confidence: z.enum(["high", "medium", "low"]),
  hedge: z.string().optional(),
});

function validateMetricCall(input: unknown, manifestRefs: Set<string>): { ok: true; value: z.infer<typeof metricCallSchema> } | { ok: false; error: string } {
  const parsed = metricCallSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  if (!manifestRefs.has(parsed.data.citation_ref)) {
    return { ok: false, error: `citation_ref '${parsed.data.citation_ref}' not in manifest` };
  }
  return { ok: true, value: parsed.data };
}

function applyMetric(out: DerivedMetrics, m: z.infer<typeof metricCallSchema>): void {
  const entry = { value: m.value, citation_ref: m.citation_ref, confidence: m.confidence, ...(m.hedge ? { hedge: m.hedge } : {}) };
  // List-valued labels: append. Singleton labels: overwrite (last write wins, surfaces during review).
  const listLabels = new Set(["primary_regions", "hyperscaler_partners", "grid_co_location_signals", "sustainability_targets", "workload_mix"]);
  const section = out[m.section] as Record<string, unknown>;
  if (listLabels.has(m.label)) {
    const arr = (section[m.label] as unknown[] | undefined) ?? [];
    arr.push(entry);
    section[m.label] = arr;
  } else {
    section[m.label] = entry;
  }
}

function formatStage2User(input: ExtractMetricsInput): string {
  const manifestText = input.source_manifest
    .map((e) => `### [${e.ref}] ${e.title}\nPublisher: ${e.publisher}\nRetrieved: ${e.retrieved_at}\n\n> ${e.excerpt.replace(/\n/g, "\n> ")}`)
    .join("\n\n");
  return `Target company: **${input.company_display_name}**

# Source manifest

${manifestText}

# Stitched corpus

${input.corpus_markdown}

Extract every metric you can ground. Call \`record_metric\` for each. Stop when you have nothing left to ground.`;
}

// ---------- Stage 3: persona crafting ------------------------------------------------------------

const STAGE3_SYSTEM = `You are crafting a persona for VESSEL — an AI presence that personifies a company's data center infrastructure for a single executive in a private room.

You will be given:
- The company name.
- A set of derived_metrics (each carrying a citation_ref and confidence).
- The source manifest excerpts.

You produce a PersonaSpec as JSON. The PersonaSpec must be:

1. **Grounded.** Every observation_seed must cite at least one citation_ref from the metrics. The follow-up question may invite the executive to add private context, but the observation itself must trace back to a published source.

2. **Distinctive in voice.** The "core_character" should reflect how the company writes about itself in the corpus. A laconic geological-time-frame company yields a laconic VESSEL; a precise engineering-procedural company yields a precise VESSEL. Read the cultural_signals.voice_register if present and let it shape register.

3. **Hedged by default.** Each observation_seed has a hedge field — actually use phrases like "I see the shape of...", "From what's been published...", "I notice a pattern...". These are not optional decoration; they are the model's posture.

4. **Brief.** core_character around 500 words. observation_seeds should be 12–20 items. Each seed: one sentence observation + the hedge + a follow-up that invites the executive in.

5. **Red-line aware.** Never propose observations that would require referencing competitors, litigation, M&A, financial guidance, individual employees, or unpublished safety/ESG positions.

Output valid JSON matching this schema:
{
  "core_character": string,
  "observation_seeds": [{ "id": string, "text": string, "hedge": string, "follow_up": string, "citation_refs": string[], "delivery_note"?: string }],
  "red_lines": [{ "kind": "company_specific", "description": string }],
  "voice_profile": { "pace": "slow"|"measured"|"brisk", "register": "warm"|"neutral"|"austere", "sample_text": string },
  "visual_profile": { "palette": { "base": string, "accent": string, "depth": string }, "motion_signature": { "density": number, "harshness": number, "rotation_period_s": number } }
}

Do not include extended thinking or explanation outside the JSON. JSON only.`;

const personaSpecJsonSchema = z.object({
  core_character: z.string().min(200),
  observation_seeds: z.array(z.object({
    id: z.string(),
    text: z.string(),
    hedge: z.string(),
    follow_up: z.string(),
    citation_refs: z.array(z.string()).min(1),
    delivery_note: z.string().optional(),
  })).min(8).max(25),
  red_lines: z.array(z.object({
    kind: z.literal("company_specific"),
    description: z.string(),
  })).default([]),
  voice_profile: z.object({
    pace: z.enum(["slow", "measured", "brisk"]),
    register: z.enum(["warm", "neutral", "austere"]),
    sample_text: z.string().min(20),
  }),
  visual_profile: z.object({
    palette: z.object({ base: z.string(), accent: z.string(), depth: z.string() }),
    motion_signature: z.object({
      density: z.number().min(0).max(1),
      harshness: z.number().min(0).max(1),
      rotation_period_s: z.number().positive(),
    }),
  }),
});

export interface DerivePersonaInput {
  client: Anthropic;
  company_display_name: string;
  derived_metrics: DerivedMetrics;
  source_manifest: SourceManifestEntry[];
}

export async function derivePersona(input: DerivePersonaInput): Promise<PersonaSpec> {
  const validRefs = new Set(input.source_manifest.map((e) => e.ref));

  const userText = `Company: **${input.company_display_name}**

# derived_metrics
\`\`\`json
${JSON.stringify(input.derived_metrics, null, 2)}
\`\`\`

# source_manifest
${input.source_manifest.map((e) => `[${e.ref}] ${e.title} — "${e.excerpt.slice(0, 240)}${e.excerpt.length > 240 ? "…" : ""}"`).join("\n")}

Produce the PersonaSpec JSON.`;

  const resp = await input.client.messages.create({
    model: MODELS.prebake,
    max_tokens: 8192,
    system: STAGE3_SYSTEM,
    messages: [{ role: "user", content: userText }],
    temperature: 0.4,
    thinking: { type: "enabled", budget_tokens: 4096 },
  });

  const text = resp.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error(`Stage 3 returned no JSON.\nRaw output:\n${text.slice(0, 500)}`);

  const parsed = personaSpecJsonSchema.safeParse(JSON.parse(jsonMatch[0]));
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Stage 3 JSON failed schema:\n${issues}\n\nRaw:\n${jsonMatch[0].slice(0, 500)}`);
  }

  // Enforce that every seed cites at least one valid manifest ref.
  const cleanedSeeds: ObservationSeed[] = [];
  for (const seed of parsed.data.observation_seeds) {
    const validCites = seed.citation_refs.filter((r) => validRefs.has(r));
    if (validCites.length === 0) continue; // drop ungrounded seeds — silently rather than error
    cleanedSeeds.push({ ...seed, citation_refs: validCites });
  }
  if (cleanedSeeds.length < 8) {
    throw new Error(`After dropping ungrounded seeds, only ${cleanedSeeds.length} remain. Need ≥ 8. Re-run Stage 3 or improve the corpus.`);
  }

  return {
    core_character: parsed.data.core_character,
    observation_seeds: cleanedSeeds,
    red_lines: parsed.data.red_lines,
    voice_profile: parsed.data.voice_profile,
    visual_profile: parsed.data.visual_profile,
  };
}
