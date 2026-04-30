import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { MeshGraph } from "@vessel/three-d";

interface Props {
  mesh: MeshGraph;
}

/** The form sitting on the left during exchange / continuum. Slow steady rotation. */
export function SettledForm({ mesh }: Props) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const resize = () => renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, canvas.clientWidth / canvas.clientHeight, 1, 2000);
    camera.position.set(0, 0, 480);

    const positions: number[] = [];
    for (const [ai, bi, ci] of mesh.triangles) {
      const a = mesh.vertices[ai]!, b = mesh.vertices[bi]!, c = mesh.vertices[ci]!;
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geom.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(mesh.visual.palette_base),
      emissive: new THREE.Color(mesh.visual.palette_accent).multiplyScalar(0.15),
      roughness: 0.45,
      metalness: 0.18,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    const obj = new THREE.Mesh(geom, mat);
    scene.add(obj);

    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const key = new THREE.DirectionalLight(0xffffff, 1);
    key.position.set(200, 300, 400);
    scene.add(key);

    const period = mesh.visual.rotation_period_s * 1000;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const angle = ((now - start) / period) * Math.PI * 2;
      camera.position.x = Math.sin(angle) * 480;
      camera.position.z = Math.cos(angle) * 480;
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      geom.dispose();
      mat.dispose();
      renderer.dispose();
    };
  }, [mesh]);

  return <canvas ref={ref} className="absolute inset-0 w-full h-full" />;
}
