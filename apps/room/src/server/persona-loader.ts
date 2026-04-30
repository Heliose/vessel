// Server-only loader. Hydrates everything the room/continuum needs to converse with one executive.

import "server-only";
import { db, eq, and } from "@vessel/shared";
import type { ExecutiveId, MemoryEntry, SessionId } from "@vessel/shared";

const { schema, getDb } = db;

export interface ConversationContext {
  executive: typeof schema.executives.$inferSelect;
  company: typeof schema.companies.$inferSelect;
  signature: typeof schema.infrastructureSignatures.$inferSelect;
  persona: typeof schema.personas.$inferSelect;
  memory: MemoryEntry[];
}

export async function loadConversationContext(execId: ExecutiveId): Promise<ConversationContext> {
  const d = getDb();
  const exec = d.select().from(schema.executives).where(eq(schema.executives.id, execId)).get();
  if (!exec) throw new Error(`Executive not found: ${execId}`);
  const company = d.select().from(schema.companies).where(eq(schema.companies.id, exec.company_id)).get();
  if (!company) throw new Error(`Company not found: ${exec.company_id}`);
  const persona = d
    .select()
    .from(schema.personas)
    .where(and(eq(schema.personas.company_id, exec.company_id), eq(schema.personas.status, "active")))
    .get();
  if (!persona) throw new Error(`No active persona for company: ${exec.company_id}`);
  const signature = d.select().from(schema.infrastructureSignatures).where(eq(schema.infrastructureSignatures.id, persona.signature_id)).get();
  if (!signature) throw new Error(`Signature not found: ${persona.signature_id}`);

  const memoryRows = d
    .select()
    .from(schema.memoryEntries)
    .where(eq(schema.memoryEntries.executive_id, execId))
    .all();
  const memory: MemoryEntry[] = memoryRows.map((r) => ({
    id: r.id,
    executive_id: r.executive_id as ExecutiveId,
    session_id: (r.session_id ?? null) as SessionId | null,
    kind: r.kind,
    content: r.content,
    citation_refs: r.citation_refs,
    superseded_by_id: r.superseded_by_id ?? undefined,
    redacted: !!r.redacted,
    created_at: r.created_at,
  }));

  return { executive: exec, company, signature, persona, memory };
}
