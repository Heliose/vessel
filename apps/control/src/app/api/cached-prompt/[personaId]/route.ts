import { NextResponse, type NextRequest } from "next/server";
import { db, eq } from "@vessel/shared";
const { schema, getDb } = db;

export const runtime = "nodejs";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ personaId: string }> }) {
  const { personaId } = await ctx.params;
  const p = getDb().select().from(schema.personas).where(eq(schema.personas.id, personaId)).get();
  if (!p) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return new Response(p.system_prompt_cached_blocks.join("\n\n--- block boundary ---\n\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
