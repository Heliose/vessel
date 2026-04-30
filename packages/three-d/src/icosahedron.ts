import type { Vec3, Triangle } from "./types.js";

const PHI = (1 + Math.sqrt(5)) / 2;

const BASE_VERTICES: Vec3[] = [
  [-1,  PHI, 0], [ 1,  PHI, 0], [-1, -PHI, 0], [ 1, -PHI, 0],
  [ 0, -1,  PHI], [ 0,  1,  PHI], [ 0, -1, -PHI], [ 0,  1, -PHI],
  [ PHI, 0, -1], [ PHI, 0,  1], [-PHI, 0, -1], [-PHI, 0,  1],
].map((v) => normalize(v as Vec3));

const BASE_FACES: Triangle[] = [
  [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
  [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
  [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
];

function normalize(v: Vec3): Vec3 {
  const r = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / r, v[1] / r, v[2] / r];
}

function midpointOnSphere(a: Vec3, b: Vec3): Vec3 {
  return normalize([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
}

/** Subdivide an icosahedron `levels` times. Each subdivision quadruples face count (cap at 4). */
export function subdividedIcosahedron(levels: number): { vertices: Vec3[]; triangles: Triangle[] } {
  const lvl = Math.min(Math.max(levels, 0), 4);
  const verts: Vec3[] = BASE_VERTICES.map((v) => [...v] as Vec3);
  let tris: Triangle[] = BASE_FACES.map((t) => [...t] as Triangle);

  for (let i = 0; i < lvl; i++) {
    const cache = new Map<string, number>();
    const next: Triangle[] = [];
    const midIndex = (a: number, b: number): number => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      const found = cache.get(key);
      if (found !== undefined) return found;
      const m = midpointOnSphere(verts[a]!, verts[b]!);
      const idx = verts.push(m) - 1;
      cache.set(key, idx);
      return idx;
    };
    for (const [a, b, c] of tris) {
      const ab = midIndex(a, b);
      const bc = midIndex(b, c);
      const ca = midIndex(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    tris = next;
  }
  return { vertices: verts, triangles: tris };
}
