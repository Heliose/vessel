import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import type {
  SourceManifestEntry,
  DerivedMetrics,
  ObservationSeed,
  RedLine,
  PersonaSpec,
  ConversationTurn,
} from "../types.js";

// PROD note: this schema targets SQLite for local dev. In production it maps to Postgres + pgvector
// near-identically — `text({ mode: "json" })` columns become `jsonb`, the embedding column becomes
// `vector(1024)`, and `created_at`/`updated_at` become `timestamptz`. Migrations diverge accordingly.

const stamps = {
  created_at: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updated_at: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  deleted_at: text("deleted_at"),
};

export const companies = sqliteTable("companies", {
  id: text("id").primaryKey(),
  legal_name: text("legal_name").notNull(),
  display_name: text("display_name").notNull(),
  ticker: text("ticker"),
  hq_country: text("hq_country"),
  status: text("status", { enum: ["prospect", "onboarded", "approved", "active", "archived"] }).notNull().default("prospect"),
  data_sourcing_consent: text("data_sourcing_consent", { enum: ["public_only", "contact_provided", "signed_dpa"] }).notNull().default("public_only"),
  signed_dpa_url: text("signed_dpa_url"),
  account_owner_user_id: text("account_owner_user_id"),
  ...stamps,
});

export const infrastructureSignatures = sqliteTable(
  "infrastructure_signatures",
  {
    id: text("id").primaryKey(),
    company_id: text("company_id").notNull().references(() => companies.id),
    version: integer("version").notNull().default(1),
    source_manifest: text("source_manifest", { mode: "json" }).$type<SourceManifestEntry[]>().notNull(),
    raw_corpus_path: text("raw_corpus_path"),       // PROD: R2 key
    derived_metrics: text("derived_metrics", { mode: "json" }).$type<DerivedMetrics>().notNull(),
    signature_hash: text("signature_hash").notNull(), // sha256 of derived_metrics, deterministic seed
    // PROD: signature_embedding vector(1024) via pgvector
    curator_notes: text("curator_notes"),
    approved_by_user_id: text("approved_by_user_id"),
    approved_at: text("approved_at"),
    legal_reviewed_by_user_id: text("legal_reviewed_by_user_id"),
    legal_reviewed_at: text("legal_reviewed_at"),
    ...stamps,
  },
  (t) => ({
    by_company: index("sig_by_company").on(t.company_id, t.version),
  }),
);

export const personas = sqliteTable(
  "personas",
  {
    id: text("id").primaryKey(),
    company_id: text("company_id").notNull().references(() => companies.id),
    signature_id: text("signature_id").notNull().references(() => infrastructureSignatures.id),
    version: integer("version").notNull().default(1),
    status: text("status", { enum: ["draft", "approved", "active"] }).notNull().default("draft"),
    spec: text("spec", { mode: "json" }).$type<PersonaSpec>().notNull(),
    // The cached system prompt is built deterministically from spec + signature; we persist it for audit.
    system_prompt_cached_blocks: text("system_prompt_cached_blocks", { mode: "json" }).$type<string[]>().notNull(),
    approved_by_user_id: text("approved_by_user_id"),
    approved_at: text("approved_at"),
    ...stamps,
  },
  (t) => ({
    by_company: index("persona_by_company").on(t.company_id, t.version),
    one_active: uniqueIndex("persona_one_active_per_company").on(t.company_id, t.status),
  }),
);

export const executives = sqliteTable(
  "executives",
  {
    id: text("id").primaryKey(),
    company_id: text("company_id").notNull().references(() => companies.id),
    full_name: text("full_name").notNull(),
    title: text("title").notNull(),
    email_hash: text("email_hash"),                 // sha256(email) — we never store raw email
    linkedin_url: text("linkedin_url"),
    consent_state: text("consent_state", {
      enum: ["cold", "room_completed", "continuum_active", "video_approved", "withdrawn"],
    }).notNull().default("cold"),
    // PROD: passkey_credentials is jsonb[]. Here we leave room for a comma-separated list in dev.
    passkey_credentials: text("passkey_credentials", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    created_by_user_id: text("created_by_user_id"),
    ...stamps,
  },
  (t) => ({
    by_company: index("exec_by_company").on(t.company_id),
  }),
);

export const accessTokens = sqliteTable(
  "access_tokens",
  {
    id: text("id").primaryKey(),
    executive_id: text("executive_id").notNull().references(() => executives.id),
    token_hash: text("token_hash").notNull().unique(), // sha256 of the JWT
    printed_card_serial: text("printed_card_serial"),
    expires_at: text("expires_at").notNull(),
    used_at: text("used_at"),
    bound_session_id: text("bound_session_id"),
    ...stamps,
  },
  (t) => ({
    by_exec: index("token_by_exec").on(t.executive_id),
  }),
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    executive_id: text("executive_id").notNull().references(() => executives.id),
    persona_id: text("persona_id").notNull().references(() => personas.id),
    kind: text("kind", { enum: ["room", "continuum"] }).notNull(),
    room_number: integer("room_number"),
    started_at: text("started_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    ended_at: text("ended_at"),
    transport: text("transport", { enum: ["voice", "text", "voice_then_text"] }).notNull().default("text"),
    conversation_log: text("conversation_log", { mode: "json" }).$type<ConversationTurn[]>().notNull().default(sql`'[]'`),
    derived_artifacts: text("derived_artifacts", { mode: "json" }).$type<{
      executive_provided_facts?: string[];
      executive_views?: string[];
      video_candidates?: { turn_idx: number; quality: number }[];
    }>().notNull().default(sql`'{}'`),
    ...stamps,
  },
  (t) => ({
    by_exec: index("session_by_exec").on(t.executive_id, t.started_at),
  }),
);

export const memoryEntries = sqliteTable(
  "memory_entries",
  {
    id: text("id").primaryKey(),
    executive_id: text("executive_id").notNull().references(() => executives.id),
    session_id: text("session_id").references(() => sessions.id),
    kind: text("kind", { enum: ["derived_from_data", "executive_provided", "correction", "retracted"] }).notNull(),
    content: text("content").notNull(),
    citation_refs: text("citation_refs", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    superseded_by_id: text("superseded_by_id"),
    redacted: integer("redacted", { mode: "boolean" }).notNull().default(false),
    ...stamps,
  },
  (t) => ({
    by_exec: index("memory_by_exec").on(t.executive_id, t.created_at),
  }),
);

export const threeDArtifacts = sqliteTable("three_d_artifacts", {
  id: text("id").primaryKey(),
  signature_id: text("signature_id").notNull().references(() => infrastructureSignatures.id),
  executive_id: text("executive_id").references(() => executives.id),
  kind: text("kind", { enum: ["ceremonial_token", "full_piece"] }).notNull(),
  stl_path: text("stl_path"),                        // PROD: R2 key
  print_status: text("print_status", {
    enum: ["queued", "printing", "postprocessed", "etched", "delivered"],
  }).notNull().default("queued"),
  print_started_at: text("print_started_at"),
  print_completed_at: text("print_completed_at"),
  shipping_tracking: text("shipping_tracking", { mode: "json" }).$type<{ carrier: string; tracking_number: string } | null>(),
  ...stamps,
});

export const videoArtifacts = sqliteTable("video_artifacts", {
  id: text("id").primaryKey(),
  executive_id: text("executive_id").notNull().references(() => executives.id),
  session_id: text("session_id").notNull().references(() => sessions.id),
  status: text("status", {
    enum: ["drafting", "rendered", "exec_review", "legal_review", "approved", "published", "rejected"],
  }).notNull().default("drafting"),
  storyboard: text("storyboard", { mode: "json" }).$type<unknown>(),  // shape lives in @vessel/video (future)
  draft_path: text("draft_path"),
  final_path: text("final_path"),
  consent_record_path: text("consent_record_path"),
  published_url: text("published_url"),
  published_at: text("published_at"),
  ...stamps,
});

// Append-only audit log. PROD: partitioned by month.
export const events = sqliteTable("events", {
  id: text("id").primaryKey(),
  actor: text("actor").notNull(),                    // "user:<uuid>" | "system" | "executive:<uuid>"
  action: text("action").notNull(),                  // e.g. "persona.approved", "room.entered", "video.published"
  target_type: text("target_type").notNull(),
  target_id: text("target_id").notNull(),
  payload: text("payload", { mode: "json" }).$type<Record<string, unknown>>(),
  ip: text("ip"),
  user_agent: text("user_agent"),
  occurred_at: text("occurred_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});
