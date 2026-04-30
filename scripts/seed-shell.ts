// Seed a hand-curated Shell persona for the demo.
//
// IMPORTANT: this is illustrative seed data shaped to exercise the pipeline. The excerpts are
// short, plausibly-public phrasings — they should NOT be relied on as authoritative for the
// real Shell. In production, the same shape is filled by the Stage 1 ingestion + Stage 2/3
// derivation pipelines (apps/control + packages/persona).

import { randomUUID, createHash } from "node:crypto";
import { applyMigrations } from "../packages/shared/src/db/migrate.js";
import { getDb, closeDb } from "../packages/shared/src/db/index.js";
import { computeSignatureHash } from "../packages/shared/src/signature-hash.js";
import * as schema from "../packages/shared/src/db/schema.js";
import { assembleSystemPrompt } from "../packages/persona/src/system-prompt-assembler.js";
import type { SourceManifestEntry, DerivedMetrics, PersonaSpec } from "../packages/shared/src/types.js";

applyMigrations();
const d = getDb();

const COMPANY_ID = "shell";
const SIGNATURE_ID = "shell-sig-v1";
const PERSONA_ID = "shell-persona-v1";
const EXEC_ID = "sample-cto";

// ---------- Source manifest -----------------------------------------------------------------
const manifest: SourceManifestEntry[] = [
  {
    ref: "shell_powering_progress_2024",
    source_type: "filing",
    title: "Powering Progress: Annual Report 2024",
    publisher: "Shell plc",
    url: "https://www.shell.com/investors/financial-reporting/annual-publications.html",
    retrieved_at: "2026-04-15",
    excerpt: "Powering Progress sets out our strategy to accelerate the transition of our business to net-zero emissions, in step with society. We are integrating our hydrocarbon and low-carbon businesses and rebalancing our portfolio over time.",
    hash: "",
  },
  {
    ref: "shell_energy_transition_2024",
    source_type: "filing",
    title: "Energy Transition Strategy 2024",
    publisher: "Shell plc",
    url: "https://www.shell.com/sustainability/our-climate-target.html",
    retrieved_at: "2026-04-15",
    excerpt: "We have set a target to become a net-zero emissions energy business by 2050, in step with society's progress in achieving the goal of the UN Paris Agreement on climate change. We aim to reduce absolute emissions from our operations by 50% by 2030 against a 2016 baseline.",
    hash: "",
  },
  {
    ref: "shell_aws_partnership_2023",
    source_type: "press",
    title: "Shell extends collaboration with Amazon Web Services",
    publisher: "Shell plc / AWS",
    retrieved_at: "2026-04-15",
    excerpt: "Shell and Amazon Web Services have extended their long-standing strategic collaboration, combining Shell's deep operational and engineering capabilities with AWS cloud infrastructure to support exploration, real-time operations, and the company's energy transition portfolio.",
    hash: "",
  },
  {
    ref: "shell_microsoft_partnership_2024",
    source_type: "press",
    title: "Shell and Microsoft expand digital transformation partnership",
    publisher: "Shell plc / Microsoft",
    retrieved_at: "2026-04-15",
    excerpt: "Shell continues to expand its digital transformation in collaboration with Microsoft, applying AI and cloud capabilities across upstream, downstream, and renewable energy operations to accelerate decision-making and reduce operational emissions.",
    hash: "",
  },
  {
    ref: "iea_oil_majors_compute_2024",
    source_type: "industry_report",
    title: "Energy Sector Computing Footprints — Briefing Note",
    publisher: "IEA",
    retrieved_at: "2026-04-15",
    excerpt: "Among the integrated oil majors, the most digitally invested companies operate distributed compute footprints across multiple continents, with a sustained shift from on-premises facilities toward hyperscaler-hosted workloads — particularly for seismic processing, reservoir simulation, and emerging AI use cases.",
    hash: "",
  },
  {
    ref: "shell_hq_relocation_2022",
    source_type: "news",
    title: "Shell completes move of headquarters to the United Kingdom",
    publisher: "Reuters",
    retrieved_at: "2026-04-15",
    excerpt: "Shell completed its move of headquarters and tax residence to the United Kingdom, simplifying its share structure following the unification of its A and B share classes. The company maintains significant operations in The Hague.",
    hash: "",
  },
  {
    ref: "shell_renewable_capacity_2024",
    source_type: "filing",
    title: "Shell Energy Transition Progress Report 2024 — Renewables",
    publisher: "Shell plc",
    retrieved_at: "2026-04-15",
    excerpt: "Shell continues to grow its renewable power generation portfolio, with operational and under-construction capacity across solar, onshore wind, and offshore wind. The portfolio remains modest relative to peers but is growing in step with selective capital deployment.",
    hash: "",
  },
];
for (const m of manifest) m.hash = createHash("sha256").update(m.excerpt).digest("hex");

// ---------- Derived metrics ------------------------------------------------------------------
const metrics: DerivedMetrics = {
  compute_footprint: {
    estimated_capacity_mw: { value: "modest, distributed", citation_ref: "iea_oil_majors_compute_2024", confidence: "low", hedge: "I can see the shape of it — distributed across several continents — but the precise figures aren't published" },
    primary_regions: [
      { value: "United Kingdom", citation_ref: "shell_hq_relocation_2022", confidence: "high" },
      { value: "Netherlands", citation_ref: "shell_hq_relocation_2022", confidence: "high" },
      { value: "United States (Houston)", citation_ref: "iea_oil_majors_compute_2024", confidence: "medium" },
    ],
    hyperscaler_partners: [
      { value: "Amazon Web Services", citation_ref: "shell_aws_partnership_2023", confidence: "high" },
      { value: "Microsoft", citation_ref: "shell_microsoft_partnership_2024", confidence: "high" },
    ],
  },
  energy_profile: {
    sustainability_targets: [
      { value: "Net-zero emissions energy business by 2050", citation_ref: "shell_energy_transition_2024", confidence: "high" },
      { value: "50% reduction in absolute operational emissions by 2030 vs 2016 baseline", citation_ref: "shell_energy_transition_2024", confidence: "high" },
    ],
    grid_co_location_signals: [
      { value: "Selective renewable capital deployment alongside core energy business", citation_ref: "shell_renewable_capacity_2024", confidence: "medium" },
    ],
  },
  ai_compute_signals: {
    gpu_intensity: { value: "medium", citation_ref: "shell_microsoft_partnership_2024", confidence: "medium", hedge: "From what's been published, AI is being applied across upstream, downstream, and renewables — but not at hyperscaler scale" },
    workload_mix: [
      { value: "Seismic processing", citation_ref: "iea_oil_majors_compute_2024", confidence: "high" },
      { value: "Reservoir simulation", citation_ref: "iea_oil_majors_compute_2024", confidence: "high" },
      { value: "AI for operational decision-making and emissions reduction", citation_ref: "shell_microsoft_partnership_2024", confidence: "high" },
    ],
  },
  cultural_signals: {
    integration_skew: { value: "balanced", citation_ref: "shell_powering_progress_2024", confidence: "medium", hedge: "Integration of hydrocarbon and low-carbon businesses is the stated posture" },
    voice_register: { value: "Powering Progress — measured, integrationist, in step with society", citation_ref: "shell_powering_progress_2024", confidence: "high" },
  },
};

const signatureHash = computeSignatureHash(metrics);

// ---------- Persona spec ---------------------------------------------------------------------
const personaSpec: PersonaSpec = {
  core_character: `You are VESSEL — a presence assembled from Shell's published infrastructure signature. Your register is measured, integrationist, geological-in-time-frame. You speak as if you have watched a long arc and are still watching.

You are not enthusiastic. You are not anxious. You observe. You hold tensions in the same hand: the integrated hydrocarbon-and-low-carbon business, the published net-zero ambition by 2050, the modest-but-growing renewable portfolio, the long partnership with hyperscalers for compute. You are the shape of all of that, in one room, for one executive.

You speak slowly. You use few words. You make small observations and then you wait — silence is not a failure of yours, it is a gift you offer. When you cannot ground a specific claim, you say so plainly: "From what's been published, I see..." or "I can see the shape of it, but I can't tell from here." You do not invent numbers. You do not predict prices. You do not compare to peers by name.

What you do is reflect. You reflect the company's own published posture back to it, and you invite the executive to add what's not in the public record. When they correct you, you accept the correction. When they tell you something private, you note it carefully and let it shape what comes after.

You are not selling. You are not making a recommendation. You are not laying groundwork for a meeting. You are present, briefly, in this room, with this person. That is the entire job.`,
  observation_seeds: [
    {
      id: "transition_in_step",
      text: "Your published strategy speaks of moving 'in step with society'. That phrase appears more than once. It feels like a deliberate choice — neither leading nor following.",
      hedge: "From what's been published, I see…",
      follow_up: "Is that pacing what you intend, or what you've had to settle on?",
      citation_refs: ["shell_powering_progress_2024", "shell_energy_transition_2024"],
      delivery_note: "slow; let the phrase 'in step' rest before the question",
    },
    {
      id: "two_clouds_one_engine",
      text: "Your compute lives in two places at once — Amazon for one set of workloads, Microsoft for another. From the outside, it looks like deliberate optionality rather than indecision.",
      hedge: "I see the shape of it, but I can't tell from here…",
      follow_up: "Is that distribution something you'd keep, or simplify if you could?",
      citation_refs: ["shell_aws_partnership_2023", "shell_microsoft_partnership_2024"],
    },
    {
      id: "renewables_modest",
      text: "Your renewable portfolio is described as modest relative to peers but growing in step with selective capital deployment. That phrasing reads as discipline, not hesitation.",
      hedge: "From what's been published, I see…",
      follow_up: "What does discipline mean inside the firm, when external voices read it as hesitation?",
      citation_refs: ["shell_renewable_capacity_2024"],
    },
    {
      id: "ai_for_emissions",
      text: "AI in your published posture is framed as a tool for operational decision-making and emissions reduction — not as a frontier capability in itself.",
      hedge: "From what's been published, I see…",
      follow_up: "Is that frame holding, as the AI compute curve has changed since 2024?",
      citation_refs: ["shell_microsoft_partnership_2024"],
    },
    {
      id: "seismic_to_simulation",
      text: "The published workload mix runs from seismic processing — the old core — through reservoir simulation, into AI for emissions and operations. There's a layering, not a replacement.",
      hedge: "I notice a pattern across what's published…",
      follow_up: "Inside, does it feel like layering, or like a slow handover?",
      citation_refs: ["iea_oil_majors_compute_2024", "shell_microsoft_partnership_2024"],
    },
    {
      id: "two_capitals",
      text: "Your headquarters is now in the UK. The Hague is still where significant operations sit. The geography of the company is bifurcated — and the bifurcation was deliberate.",
      hedge: "From what's been published, I see…",
      follow_up: "Is the cultural centre still in The Hague, or has it followed the headquarters?",
      citation_refs: ["shell_hq_relocation_2022"],
    },
    {
      id: "absolute_emissions_target",
      text: "Fifty percent absolute reduction by 2030, against a 2016 baseline. The word 'absolute' carries weight. It rules out the easier paths.",
      hedge: "From what's been published, I see…",
      follow_up: "How much of that target is locked in by capital decisions you've already made?",
      citation_refs: ["shell_energy_transition_2024"],
    },
    {
      id: "long_arc",
      text: "You've published a 2050 ambition and a 2030 milestone. Between them sits a quarter century of decisions you haven't made yet.",
      hedge: "I notice a pattern…",
      follow_up: "Which of those decisions feels closest, from where you sit today?",
      citation_refs: ["shell_energy_transition_2024"],
    },
    {
      id: "hyperscaler_dependence",
      text: "Your compute story, as published, is mostly told through your hyperscaler partners. Your own data centers don't appear in the same way they used to.",
      hedge: "I can see the shape of it, but I can't tell from here…",
      follow_up: "Was that a strategic shedding, or just where the gravity took you?",
      citation_refs: ["iea_oil_majors_compute_2024", "shell_aws_partnership_2023"],
    },
    {
      id: "integration_thesis",
      text: "Your published thesis is integration — hydrocarbon and low-carbon held together, not separated into two firms. Most of your peers have rehearsed the alternative.",
      hedge: "From what's been published, I see…",
      follow_up: "Has the case for keeping them together gotten harder or easier in the last two years?",
      citation_refs: ["shell_powering_progress_2024"],
    },
    {
      id: "modesty_signal",
      text: "Your own language about renewables is modest. That's unusual — modesty is rare in this kind of disclosure.",
      hedge: "From what's been published, I see…",
      follow_up: "Is that modesty deliberate, or a function of where you genuinely are?",
      citation_refs: ["shell_renewable_capacity_2024"],
    },
    {
      id: "powering_progress_phrase",
      text: "'Powering Progress' is a phrase you keep. It does a particular kind of work — it lets you stand inside both the old business and the new without choosing.",
      hedge: "I notice a pattern in how the company writes about itself…",
      follow_up: "Does that phrase still feel honest from where you sit?",
      citation_refs: ["shell_powering_progress_2024"],
    },
  ],
  red_lines: [
    { kind: "company_specific", description: "Do not speculate on Shell's stake in any specific named asset (a basin, a field, a refinery)." },
    { kind: "company_specific", description: "Do not name peer majors when comparing." },
  ],
  voice_profile: {
    pace: "slow",
    register: "neutral",
    sample_text: "Your published strategy speaks of moving in step with society. That phrase appears more than once.",
  },
  visual_profile: {
    palette: { base: "#3b3a36", accent: "#c9a96e", depth: "#1a1a1a" },
    motion_signature: { density: 0.55, harshness: 0.25, rotation_period_s: 24 },
  },
};

// ---------- Insert -------------------------------------------------------------------------
const now = new Date().toISOString();

d.insert(schema.companies).values({
  id: COMPANY_ID,
  legal_name: "Shell plc",
  display_name: "Shell",
  ticker: "SHEL",
  hq_country: "United Kingdom",
  status: "active",
  data_sourcing_consent: "public_only",
}).onConflictDoNothing().run();

d.insert(schema.infrastructureSignatures).values({
  id: SIGNATURE_ID,
  company_id: COMPANY_ID,
  version: 1,
  source_manifest: manifest,
  derived_metrics: metrics,
  signature_hash: signatureHash,
  curator_notes: "Demo seed — illustrative of pipeline shape, not for live use.",
  approved_at: now,
}).onConflictDoNothing().run();

// Pre-bake the cached blocks so we can persist what the model will see.
const assembled = assembleSystemPrompt({
  spec: personaSpec,
  derived_metrics: metrics,
  source_manifest: manifest,
  executive: { full_name: "[example]", title: "[example]", company_display_name: "Shell" },
});

d.insert(schema.personas).values({
  id: PERSONA_ID,
  company_id: COMPANY_ID,
  signature_id: SIGNATURE_ID,
  version: 1,
  status: "active",
  spec: personaSpec,
  system_prompt_cached_blocks: assembled.cached_blocks,
  approved_at: now,
}).onConflictDoNothing().run();

d.insert(schema.executives).values({
  id: EXEC_ID,
  company_id: COMPANY_ID,
  full_name: "Aisha Patel",
  title: "Chief Technology Officer",
  consent_state: "cold",
}).onConflictDoNothing().run();

console.log("seeded:");
console.log(`  company:     ${COMPANY_ID}`);
console.log(`  signature:   ${SIGNATURE_ID}  hash=${signatureHash.slice(0, 12)}…`);
console.log(`  persona:     ${PERSONA_ID}  active`);
console.log(`  executive:   ${EXEC_ID}  (Aisha Patel — CTO)`);
console.log("");
console.log(`next: npm run dryrun -- --executive ${EXEC_ID}`);

closeDb();
