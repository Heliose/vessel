// GET /api/stl/[signatureId] → binary STL of the parametric form.
// PROD: signed URL gated to the operator console + the executive's persistent URL. MVP: open.

import { NextResponse, type NextRequest } from "next/server";
import { db, eq } from "@vessel/shared";
import { signatureToGeometry, exportStlBinary } from "@vessel/three-d";

const { schema, getDb } = db;

export const runtime = "nodejs";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ signatureId: string }> }) {
  const { signatureId } = await ctx.params;
  const d = getDb();
  const sig = d.select().from(schema.infrastructureSignatures).where(eq(schema.infrastructureSignatures.id, signatureId)).get();
  if (!sig) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const persona = d
    .select()
    .from(schema.personas)
    .where(eq(schema.personas.signature_id, signatureId))
    .get();
  if (!persona) return NextResponse.json({ error: "no_persona" }, { status: 404 });

  const mesh = signatureToGeometry({
    derived_metrics: sig.derived_metrics,
    signature_hash: sig.signature_hash,
    visual_profile: persona.spec.visual_profile,
  });
  const stl = exportStlBinary(mesh);

  return new Response(stl, {
    headers: {
      "Content-Type": "model/stl",
      "Content-Disposition": `attachment; filename="vessel-${sig.signature_hash.slice(0, 12)}.stl"`,
      "Cache-Control": "no-store",
    },
  });
}
