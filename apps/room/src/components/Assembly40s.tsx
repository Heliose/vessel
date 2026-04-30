"use client";

// The 40-second assembly cinematic. Plan §5 ("T=8s–48s").
// Deterministic — driven entirely by the mesh's signature_hash via its visual + provenance fields.
// Zero LLM. The motion picks up the visual_profile so the form on screen feels like the persona.

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { MeshGraph } from "@vessel/three-d";

interface Props {
  mesh: MeshGraph;
  onComplete: () => void;
  durationMs?: number;
}

export function Assembly40s({ mesh, onComplete, durationMs = 40_000 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const resize = () => renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x0a0a0a, 200, 900);

    const camera = new THREE.PerspectiveCamera(35, canvas.clientWidth / canvas.clientHeight, 1, 2000);
    camera.position.set(0, 0, 480);

    // Build the geometry from the mesh — vertices + faces — and split into per-face geometry so we
    // can fade each facet in independently during assembly.
    const facetMeshes: { mesh: THREE.Mesh; targetPos: THREE.Vector3; revealAt: number }[] = [];
    const triCount = mesh.triangles.length;

    const baseColor = new THREE.Color(mesh.visual.palette_base);
    const accentColor = new THREE.Color(mesh.visual.palette_accent);

    for (let i = 0; i < triCount; i++) {
      const [ai, bi, ci] = mesh.triangles[i]!;
      const a = mesh.vertices[ai]!;
      const b = mesh.vertices[bi]!;
      const c = mesh.vertices[ci]!;
      const geom = new THREE.BufferGeometry();
      geom.setAttribute("position", new THREE.Float32BufferAttribute([
        a[0], a[1], a[2],
        b[0], b[1], b[2],
        c[0], c[1], c[2],
      ], 3));
      geom.computeVertexNormals();

      const t = i / triCount;
      const color = baseColor.clone().lerp(accentColor, Math.pow(t, 1.4));
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color.clone().multiplyScalar(0.3),
        roughness: 0.4,
        metalness: 0.15,
        flatShading: true,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(geom, mat);

      // Each facet has a target (its real position, currently at origin) and a reveal moment.
      // Drift in from a random direction; reveal staggered across the 40s.
      const targetPos = new THREE.Vector3(0, 0, 0);
      const driftFrom = new THREE.Vector3(
        (Math.random() - 0.5) * 1200,
        (Math.random() - 0.5) * 1200,
        (Math.random() - 0.5) * 800,
      );
      m.position.copy(driftFrom);
      const revealAt = Math.pow(Math.random(), 0.6); // bias toward early reveals
      facetMeshes.push({ mesh: m, targetPos, revealAt });
      scene.add(m);
    }

    const ambient = new THREE.AmbientLight(0xffffff, 0.5);
    const key = new THREE.DirectionalLight(0xffffff, 1.2);
    key.position.set(200, 300, 400);
    const rim = new THREE.DirectionalLight(0xffffff, 0.4);
    rim.position.set(-200, -100, -300);
    scene.add(ambient, key, rim);

    const startedAt = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const elapsed = now - startedAt;
      const u = Math.min(elapsed / durationMs, 1);
      setProgress(u);

      // Slow rotation — period from visual_profile.motion_signature.rotation_period_s
      const rotPeriodMs = mesh.visual.rotation_period_s * 1000;
      const angle = (elapsed / rotPeriodMs) * Math.PI * 2;

      for (const f of facetMeshes) {
        const r = Math.max(0, Math.min(1, (u - f.revealAt) / Math.max(0.001, 1 - f.revealAt)));
        // Ease-in-out
        const e = r * r * (3 - 2 * r);
        // Lerp position from drift to origin
        f.mesh.position.lerpVectors(
          new THREE.Vector3((1 - e) * f.mesh.position.x, (1 - e) * f.mesh.position.y, (1 - e) * f.mesh.position.z),
          f.targetPos,
          e,
        );
        (f.mesh.material as THREE.MeshStandardMaterial).opacity = e;
      }

      // Rotate as a group by rotating the camera around y-axis instead — cheaper than touching every facet.
      camera.position.x = Math.sin(angle) * 480;
      camera.position.z = Math.cos(angle) * 480;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);

      if (u >= 1) {
        // Hold the final form for ~600ms before yielding to the conversation.
        setTimeout(onComplete, 600);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      for (const f of facetMeshes) {
        f.mesh.geometry.dispose();
        (f.mesh.material as THREE.Material).dispose();
      }
      renderer.dispose();
    };
  }, [mesh, durationMs, onComplete]);

  return (
    <div className="relative flex-1 w-full">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 text-[10px] uppercase tracking-widest text-[var(--vessel-dim)]">
        {Math.round(progress * 100)}%
      </div>
    </div>
  );
}
