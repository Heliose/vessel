// Schema bootstrap. We avoid drizzle-kit's CLI workflow for the dev MVP — a single CREATE TABLE
// pass is sufficient. PROD: replace with drizzle-kit generate + migrate, versioned in source.

import { getRaw } from "./index.js";

const DDL = `
CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  legal_name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  ticker TEXT,
  hq_country TEXT,
  status TEXT NOT NULL DEFAULT 'prospect',
  data_sourcing_consent TEXT NOT NULL DEFAULT 'public_only',
  signed_dpa_url TEXT,
  account_owner_user_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS infrastructure_signatures (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id),
  version INTEGER NOT NULL DEFAULT 1,
  source_manifest TEXT NOT NULL,
  raw_corpus_path TEXT,
  derived_metrics TEXT NOT NULL,
  signature_hash TEXT NOT NULL,
  curator_notes TEXT,
  approved_by_user_id TEXT,
  approved_at TEXT,
  legal_reviewed_by_user_id TEXT,
  legal_reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS sig_by_company ON infrastructure_signatures(company_id, version);

CREATE TABLE IF NOT EXISTS personas (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id),
  signature_id TEXT NOT NULL REFERENCES infrastructure_signatures(id),
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft',
  spec TEXT NOT NULL,
  system_prompt_cached_blocks TEXT NOT NULL,
  approved_by_user_id TEXT,
  approved_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS persona_by_company ON personas(company_id, version);
-- A company has at most one 'active' persona at a time. Drafts/approved can coexist.
CREATE UNIQUE INDEX IF NOT EXISTS persona_one_active_per_company
  ON personas(company_id) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS executives (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id),
  full_name TEXT NOT NULL,
  title TEXT NOT NULL,
  email_hash TEXT,
  linkedin_url TEXT,
  consent_state TEXT NOT NULL DEFAULT 'cold',
  passkey_credentials TEXT NOT NULL DEFAULT '[]',
  created_by_user_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS exec_by_company ON executives(company_id);

CREATE TABLE IF NOT EXISTS access_tokens (
  id TEXT PRIMARY KEY,
  executive_id TEXT NOT NULL REFERENCES executives(id),
  token_hash TEXT NOT NULL UNIQUE,
  printed_card_serial TEXT,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  bound_session_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS token_by_exec ON access_tokens(executive_id);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  executive_id TEXT NOT NULL REFERENCES executives(id),
  persona_id TEXT NOT NULL REFERENCES personas(id),
  kind TEXT NOT NULL,
  room_number INTEGER,
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at TEXT,
  transport TEXT NOT NULL DEFAULT 'text',
  conversation_log TEXT NOT NULL DEFAULT '[]',
  derived_artifacts TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS session_by_exec ON sessions(executive_id, started_at);

CREATE TABLE IF NOT EXISTS memory_entries (
  id TEXT PRIMARY KEY,
  executive_id TEXT NOT NULL REFERENCES executives(id),
  session_id TEXT REFERENCES sessions(id),
  kind TEXT NOT NULL,
  content TEXT NOT NULL,
  citation_refs TEXT NOT NULL DEFAULT '[]',
  superseded_by_id TEXT,
  redacted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS memory_by_exec ON memory_entries(executive_id, created_at);

CREATE TABLE IF NOT EXISTS three_d_artifacts (
  id TEXT PRIMARY KEY,
  signature_id TEXT NOT NULL REFERENCES infrastructure_signatures(id),
  executive_id TEXT REFERENCES executives(id),
  kind TEXT NOT NULL,
  stl_path TEXT,
  print_status TEXT NOT NULL DEFAULT 'queued',
  print_started_at TEXT,
  print_completed_at TEXT,
  shipping_tracking TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS video_artifacts (
  id TEXT PRIMARY KEY,
  executive_id TEXT NOT NULL REFERENCES executives(id),
  session_id TEXT NOT NULL REFERENCES sessions(id),
  status TEXT NOT NULL DEFAULT 'drafting',
  storyboard TEXT,
  draft_path TEXT,
  final_path TEXT,
  consent_record_path TEXT,
  published_url TEXT,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  payload TEXT,
  ip TEXT,
  user_agent TEXT,
  occurred_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS events_by_target ON events(target_type, target_id, occurred_at);
`;

export function applyMigrations(): void {
  const raw = getRaw();
  raw.exec(DDL);
}
