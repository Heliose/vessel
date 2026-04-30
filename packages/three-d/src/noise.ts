// Tiny deterministic noise. We don't need Perlin/Simplex quality for a parametric form — we need
// reproducibility from a hash. Seed comes from signature_hash; the same seed always returns the
// same field. This is what guarantees identical re-prints.

/** mulberry32 PRNG — small, fast, good enough for displacement seeds. */
export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Convert a hex hash into a 32-bit seed (xor-fold). */
export function seedFromHash(hex: string): number {
  let s = 0;
  for (let i = 0; i + 8 <= hex.length; i += 8) {
    s ^= parseInt(hex.slice(i, i + 8), 16) >>> 0;
  }
  return s >>> 0;
}

/** Smooth radial bump. Drives surface displacement along a unit-vector direction. */
export function radialField(
  rng: () => number,
  octaves: number,
): (x: number, y: number, z: number) => number {
  // Pre-generate a small set of random "bump centers" on the unit sphere; sum gaussian falloff.
  const bumps: { cx: number; cy: number; cz: number; amp: number; sigma: number }[] = [];
  for (let i = 0; i < octaves; i++) {
    // uniform direction
    const u = rng() * 2 - 1;
    const t = rng() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    bumps.push({
      cx: r * Math.cos(t),
      cy: r * Math.sin(t),
      cz: u,
      amp: rng() * 2 - 1,
      sigma: 0.25 + rng() * 0.5,
    });
  }
  return (x, y, z) => {
    // Project onto unit sphere for stable falloff.
    const r = Math.sqrt(x * x + y * y + z * z) || 1;
    const ux = x / r, uy = y / r, uz = z / r;
    let sum = 0;
    for (const b of bumps) {
      const dot = ux * b.cx + uy * b.cy + uz * b.cz;
      const d = 1 - dot;                        // 0 at bump center, 2 antipodal
      sum += b.amp * Math.exp(-(d * d) / (2 * b.sigma * b.sigma));
    }
    return sum;
  };
}
