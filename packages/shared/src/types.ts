// Branded ID types — prevent passing a CompanyId where an ExecutiveId is expected.
export type Brand<T, B extends string> = T & { readonly __brand: B };

export type CompanyId = Brand<string, "CompanyId">;
export type SignatureId = Brand<string, "SignatureId">;
export type PersonaId = Brand<string, "PersonaId">;
export type ExecutiveId = Brand<string, "ExecutiveId">;
export type SessionId = Brand<string, "SessionId">;
export type AccessTokenId = Brand<string, "AccessTokenId">;

export const id = {
  company: (s: string) => s as CompanyId,
  signature: (s: string) => s as SignatureId,
  persona: (s: string) => s as PersonaId,
  executive: (s: string) => s as ExecutiveId,
  session: (s: string) => s as SessionId,
  accessToken: (s: string) => s as AccessTokenId,
};

// A single source fragment. Every claim VESSEL makes must trace back to one.
export interface SourceManifestEntry {
  ref: string;                 // stable ID, e.g. "shell_10k_2024_p47"
  source_type: "filing" | "press" | "industry_report" | "news" | "internal_dpa";
  title: string;
  publisher: string;
  url?: string;
  retrieved_at: string;        // ISO date
  excerpt: string;             // verbatim snippet that grounds the metric
  hash: string;                // sha256 of excerpt — proves it didn't drift
}

export interface DerivedMetric<V = unknown> {
  value: V;
  citation_ref: string;        // must match a SourceManifestEntry.ref
  confidence: "high" | "medium" | "low";
  hedge?: string;              // optional natural-language hedge VESSEL should use
}

// Schema is intentionally narrow. Add fields here when the Stage-2 prompt is upgraded.
export interface DerivedMetrics {
  compute_footprint: {
    global_dc_count?: DerivedMetric<number>;
    estimated_capacity_mw?: DerivedMetric<string>; // ranges allowed, e.g. "180-220"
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
    voice_register?: DerivedMetric<string>; // a corpus-grounded phrase about how the company writes about itself
  };
}

export interface ObservationSeed {
  id: string;
  text: string;                // VESSEL's first-person observation
  citation_refs: string[];
  hedge: string;               // e.g. "I see the shape of...", "From what's been published..."
  follow_up: string;           // VESSEL's invitation back to the executive
  delivery_note?: string;      // tone/pacing hint for voice rendering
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
  core_character: string;      // ~500 words, VESSEL's voice for this company
  observation_seeds: ObservationSeed[];
  red_lines: RedLine[];
  voice_profile: {
    elevenlabs_voice_id?: string;
    pace: "slow" | "measured" | "brisk";
    register: "warm" | "neutral" | "austere";
    sample_text: string;       // 30-second sample for strategist approval
  };
  visual_profile: {
    palette: { base: string; accent: string; depth: string };
    motion_signature: { density: number; harshness: number; rotation_period_s: number };
  };
}

export interface MemoryEntry {
  id: string;
  executive_id: ExecutiveId;
  session_id: SessionId | null;
  kind: "derived_from_data" | "executive_provided" | "correction" | "retracted";
  content: string;
  citation_refs: string[];     // empty for executive_provided
  superseded_by_id?: string;
  redacted: boolean;
  created_at: string;
}

export interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
  cited_refs?: string[];       // refs the assistant cited in this turn
  recall_calls?: { query: string; result_count: number }[];
  filtered?: boolean;          // true if post-filter regenerated this turn
  created_at: string;
}
