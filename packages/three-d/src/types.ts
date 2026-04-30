export type Vec3 = readonly [number, number, number];

/** Triangle indices into MeshGraph.vertices, oriented counter-clockwise (right-hand normal points out). */
export type Triangle = readonly [number, number, number];

export interface MeshGraph {
  vertices: Vec3[];
  triangles: Triangle[];
  // Visual hints — used by the in-room Three.js scene; STL ignores these.
  visual: {
    palette_base: string;
    palette_accent: string;
    palette_depth: string;
    motion_density: number;     // 0..1
    motion_harshness: number;   // 0..1
    rotation_period_s: number;
  };
  // Audit — what shaped this mesh.
  provenance: {
    signature_hash: string;
    subdivisions: number;
    primary_node_count: number;
    facet_sharpness: number;    // 0..1, derived from gpu_intensity
    renewables_translucency_split: number; // 0..1 height where translucency begins
    integration_skew: "vertical" | "balanced" | "hyperscaler_leaned";
    seed: number;
  };
}

export interface GeometryParams {
  scale_mm: number;             // overall vertical extent (Form 4 print bed: ≤185mm)
}
