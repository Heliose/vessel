// Browser-local copies of the types apps/web needs. Mirrors @vessel/shared/types — kept inline
// here so apps/web remains buildable as a standalone artifact (no Node-only deps in scope).

export interface SourceManifestEntry {
  ref: string;
  source_type: "filing" | "press" | "industry_report" | "news" | "internal_dpa";
  title: string;
  publisher: string;
  url?: string;
  retrieved_at: string;
  excerpt: string;
  hash: string;
}

export interface DerivedMetric<V = unknown> {
  value: V;
  citation_ref: string;
  confidence: "high" | "medium" | "low";
  hedge?: string;
}

export interface DerivedMetrics {
  compute_footprint: {
    global_dc_count?: DerivedMetric<number>;
    estimated_capacity_mw?: DerivedMetric<string>;
    primary_regions?: DerivedMetric<string>[];
    hyperscaler_partners?: DerivedMetric<string>[];
  };
  energy_profile: {
    renewables_pct?: DerivedMetric<number>;
    grid_co_location_signals?: DerivedMetric<string>[];
    sustainability_targets?: DerivedMetric<string>[];
  };
  ai_compute_signals: {
    gpu_intensity?: DerivedMetric<"low" | "medium" | "high">;
    workload_mix?: DerivedMetric<string>[];
    public_capex_dc?: DerivedMetric<string>;
  };
  cultural_signals: {
    integration_skew?: DerivedMetric<"vertical" | "balanced" | "hyperscaler_leaned">;
    voice_register?: DerivedMetric<string>;
  };
}

export interface ObservationSeed {
  id: string;
  text: string;
  citation_refs: string[];
  hedge: string;
  follow_up: string;
  delivery_note?: string;
}

export type RedLine =
  | { kind: "no_competitor_comparison" }
  | { kind: "no_litigation_or_ma" }
  | { kind: "no_financial_guidance" }
  | { kind: "no_safety_or_esg_beyond_published" }
  | { kind: "no_employee_references"; except: string[] }
  | { kind: "no_agency_or_sentience" }
  | { kind: "no_other_vessels_or_executives" }
  | { kind: "company_specific"; description: string };

export interface PersonaSpec {
  core_character: string;
  observation_seeds: ObservationSeed[];
  red_lines: RedLine[];
  voice_profile: {
    elevenlabs_voice_id?: string;
    pace: "slow" | "measured" | "brisk";
    register: "warm" | "neutral" | "austere";
    sample_text: string;
  };
  visual_profile: {
    palette: { base: string; accent: string; depth: string };
    motion_signature: { density: number; harshness: number; rotation_period_s: number };
  };
}

export interface MemoryEntry {
  id: string;
  kind: "derived_from_data" | "executive_provided" | "correction" | "retracted";
  content: string;
  citation_refs: string[];
  superseded_by_id?: string;
  redacted: boolean;
  created_at: string;
}

export interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
  cited_refs?: string[];
  filtered?: boolean;
  created_at: string;
}

export interface CompanySeed {
  id: string;
  display_name: string;
  legal_name: string;
  ticker?: string;
  hq_country: string;
  signature_hash: string;
  source_manifest: SourceManifestEntry[];
  derived_metrics: DerivedMetrics;
  persona: PersonaSpec;
  executive: { full_name: string; title: string };
}
