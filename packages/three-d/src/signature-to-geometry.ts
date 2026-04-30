// CRITICAL FILE — same `signature_hash` must always produce the same mesh. Plan §6.
//
// Pure function: (DerivedMetrics, signature_hash, GeometryParams) → MeshGraph.
//
// Mapping (matches plan §6 table):
//   global_dc_count           → primary lattice nodes (controls subdivision level)
//   primary_regions           → spatial distribution along Earth bands (modulates by latitude)
//   estimated_capacity_mw     → density / structural weight (radial scale modifier)
//   renewables_pct            → translucency split point (visual only — exposed in MeshGraph.visual)
//   ai_compute_signals.gpu_intensity → facet sharpness (radial displacement amplitude)
//   cultural_signals.integration_skew → vertical channels vs floating nodes (currently encoded in
//                                       provenance only — channel carving is post-MVP)
//   signature_hash            → seeds the noise field; ensures uniqueness for similar majors
//
// Output is a watertight, manifold mesh of a subdivided icosahedron with radial displacement.
// Watertight = every edge is shared by exactly two triangles (true here because we never split
// the original topology — we only displace existing vertices).

import type { DerivedMetrics, PersonaSpec } from "@vessel/shared/types";
import type { GeometryParams, MeshGraph, Vec3, Triangle } from "./types.js";
import { subdividedIcosahedron } from "./icosahedron.js";
import { mulberry32, seedFromHash, radialField } from "./noise.js";

interface Inputs {
  derived_metrics: DerivedMetrics;
  signature_hash: string;
  visual_profile: PersonaSpec["visual_profile"];
  params?: GeometryParams;
}

const DEFAULT_SCALE_MM = 180;

export function signatureToGeometry(inputs: Inputs): MeshGraph {
  const seed = seedFromHash(inputs.signature_hash);
  const rng = mulberry32(seed);

  const dcCount = (inputs.derived_metrics.compute_footprint.global_dc_count?.value as number | undefined) ?? 6;
  const subdivisions = clampInt(Math.round(Math.log2(Math.max(dcCount, 1))), 1, 4);
  const { vertices: baseVerts, triangles } = subdividedIcosahedron(subdivisions);

  const gpu = (inputs.derived_metrics.ai_compute_signals.gpu_intensity?.value as string | undefined) ?? "medium";
  const facetSharpness = gpu === "high" ? 0.35 : gpu === "low" ? 0.08 : 0.20;

  const renewablesPct = numericOrDefault(inputs.derived_metrics.energy_profile.renewables_pct?.value, 30);
  const renewablesSplit = clamp(renewablesPct / 100, 0, 1);

  const integration = (inputs.derived_metrics.cultural_signals.integration_skew?.value as MeshGraph["provenance"]["integration_skew"] | undefined) ?? "balanced";

  const capacityMW = parseCapacityMidpoint(inputs.derived_metrics.compute_footprint.estimated_capacity_mw?.value as string | undefined);
  const capacityScale = capacityMW > 0 ? clamp(0.85 + Math.log10(capacityMW + 1) / 8, 0.85, 1.15) : 1.0;

  const regions = inputs.derived_metrics.compute_footprint.primary_regions ?? [];
  const regionLats = regionLatitudes(regions.length);

  const field = radialField(rng, 6);

  const scale = (inputs.params?.scale_mm ?? DEFAULT_SCALE_MM) / 2; // half — mesh extends from origin

  const displaced: Vec3[] = baseVerts.map(([x, y, z]) => {
    // Displacement = seeded noise field × facet sharpness, modulated by capacity.
    const noise = field(x, y, z);
    let r = 1 + noise * facetSharpness;
    r *= capacityScale;
    // Region latitudes pull mass toward those bands — small effect, just enough to vary forms.
    if (regionLats.length > 0) {
      const lat = Math.asin(clamp(z, -1, 1));
      const closest = regionLats.reduce((min, l) => Math.abs(l - lat) < Math.abs(min - lat) ? l : min, regionLats[0]!);
      r *= 1 + 0.04 * Math.exp(-Math.pow((lat - closest) * 3, 2));
    }
    return [x * r * scale, y * r * scale, z * r * scale];
  });

  return {
    vertices: displaced,
    triangles: triangles as Triangle[],
    visual: {
      palette_base: inputs.visual_profile.palette.base,
      palette_accent: inputs.visual_profile.palette.accent,
      palette_depth: inputs.visual_profile.palette.depth,
      motion_density: inputs.visual_profile.motion_signature.density,
      motion_harshness: inputs.visual_profile.motion_signature.harshness,
      rotation_period_s: inputs.visual_profile.motion_signature.rotation_period_s,
    },
    provenance: {
      signature_hash: inputs.signature_hash,
      subdivisions,
      primary_node_count: dcCount,
      facet_sharpness: facetSharpness,
      renewables_translucency_split: renewablesSplit,
      integration_skew: integration,
      seed,
    },
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function clampInt(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, Math.round(v)));
}

function numericOrDefault(v: unknown, d: number): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = parseFloat(v);
    if (Number.isFinite(n)) return n;
  }
  return d;
}

function parseCapacityMidpoint(s: string | undefined): number {
  if (!s) return 0;
  const m = s.match(/(\d+)\s*[-–]\s*(\d+)/);
  if (m) return (parseInt(m[1]!, 10) + parseInt(m[2]!, 10)) / 2;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

// Map a count of regions to a spread of equator-to-pole latitudes (radians). Even spread ensures
// determinism without requiring real geo lookup at this stage.
function regionLatitudes(n: number): number[] {
  if (n <= 0) return [];
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    out.push(((i + 0.5) / n - 0.5) * Math.PI);
  }
  return out;
}
