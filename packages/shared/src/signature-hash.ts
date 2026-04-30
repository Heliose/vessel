// Deterministic hash of derived_metrics. Same metrics → same hash → same VESSEL form, motion,
// voice timing. This is what makes dry runs reproducible. Plan §3 (data model decision #2).

import { createHash } from "node:crypto";
import type { DerivedMetrics } from "./types.js";

export function computeSignatureHash(metrics: DerivedMetrics): string {
  const canonical = canonicalize(metrics);
  return createHash("sha256").update(canonical).digest("hex");
}

// JSON.stringify with sorted keys at every level. Lists keep their order — order is information.
function canonicalize(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalize).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalize(obj[k])).join(",") + "}";
}
