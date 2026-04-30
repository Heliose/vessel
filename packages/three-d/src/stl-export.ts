import type { MeshGraph, Vec3 } from "./types.js";

function triangleNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

/** ASCII STL — human-readable, useful for diff-checking determinism. PRD typically uses binary. */
export function exportStlAscii(mesh: MeshGraph, name = "vessel"): string {
  const lines: string[] = [`solid ${name}`];
  for (const [ai, bi, ci] of mesh.triangles) {
    const a = mesh.vertices[ai]!;
    const b = mesh.vertices[bi]!;
    const c = mesh.vertices[ci]!;
    const n = triangleNormal(a, b, c);
    lines.push(`  facet normal ${f(n[0])} ${f(n[1])} ${f(n[2])}`);
    lines.push(`    outer loop`);
    lines.push(`      vertex ${f(a[0])} ${f(a[1])} ${f(a[2])}`);
    lines.push(`      vertex ${f(b[0])} ${f(b[1])} ${f(b[2])}`);
    lines.push(`      vertex ${f(c[0])} ${f(c[1])} ${f(c[2])}`);
    lines.push(`    endloop`);
    lines.push(`  endfacet`);
  }
  lines.push(`endsolid ${name}`);
  return lines.join("\n");
}

function f(n: number): string {
  return n.toFixed(6);
}

/** Binary STL — what slicers actually want (PreForm, Cura, etc.). */
export function exportStlBinary(mesh: MeshGraph): Uint8Array {
  const triCount = mesh.triangles.length;
  const buf = new ArrayBuffer(80 + 4 + triCount * 50);
  const dv = new DataView(buf);
  // 80-byte header (ignored by parsers).
  const header = new TextEncoder().encode("VESSEL " + mesh.provenance.signature_hash.slice(0, 16));
  new Uint8Array(buf, 0, Math.min(80, header.length)).set(header.slice(0, 80));
  dv.setUint32(80, triCount, true);
  let off = 84;
  for (const [ai, bi, ci] of mesh.triangles) {
    const a = mesh.vertices[ai]!;
    const b = mesh.vertices[bi]!;
    const c = mesh.vertices[ci]!;
    const n = triangleNormal(a, b, c);
    dv.setFloat32(off, n[0], true); dv.setFloat32(off + 4, n[1], true); dv.setFloat32(off + 8, n[2], true); off += 12;
    dv.setFloat32(off, a[0], true); dv.setFloat32(off + 4, a[1], true); dv.setFloat32(off + 8, a[2], true); off += 12;
    dv.setFloat32(off, b[0], true); dv.setFloat32(off + 4, b[1], true); dv.setFloat32(off + 8, b[2], true); off += 12;
    dv.setFloat32(off, c[0], true); dv.setFloat32(off + 4, c[1], true); dv.setFloat32(off + 8, c[2], true); off += 12;
    dv.setUint16(off, 0, true); off += 2;
  }
  return new Uint8Array(buf);
}
