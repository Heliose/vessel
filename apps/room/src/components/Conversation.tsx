"use client";

// Text-mode exchange. Voice is stubbed (the `Switch to text` button is the always-visible fallback
// from plan §5; in MVP we are already in text mode, so the button just collapses the voice affordance).
// Streams VESSEL's reply token-by-token via SSE from /api/converse.

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { MeshGraph } from "@vessel/three-d";

interface Turn {
  role: "user" | "assistant";
  text: string;
  cited?: string[];
  filtered?: boolean;
}

interface Props {
  sessionId: string;
  executiveName: string;
  mesh: MeshGraph;
  onClose: () => void;
}

export function Conversation({ sessionId, executiveName, mesh, onClose }: Props) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [bootstrapped, setBootstrapped] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // First turn — VESSEL speaks first. We trigger an empty user message that the server interprets as "open".
  useEffect(() => {
    if (bootstrapped) return;
    setBootstrapped(true);
    void send("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootstrapped]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [turns]);

  async function send(message: string) {
    if (streaming) return;
    setStreaming(true);
    const next = message ? [...turns, { role: "user" as const, text: message }] : turns;
    if (message) setTurns(next);
    setInput("");

    // Optimistic empty assistant turn we'll fill as the stream arrives.
    setTurns((cur) => [...cur, { role: "assistant", text: "" }]);

    try {
      const res = await fetch("/api/converse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, message }),
      });
      if (!res.ok || !res.body) {
        setTurns((cur) => updateLastAssistant(cur, "I'm having trouble reaching myself. Try again."));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let cited: string[] = [];
      let filtered = false;

      // Server emits newline-delimited JSON — `{type:"delta",text:"..."}` and a final `{type:"end",cited:[...]}`.
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) !== -1) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          try {
            const obj = JSON.parse(line) as
              | { type: "delta"; text: string }
              | { type: "end"; cited?: string[]; filtered?: boolean }
              | { type: "regen" }
              | { type: "error"; message: string };
            if (obj.type === "delta") {
              setTurns((cur) => updateLastAssistant(cur, (prev) => prev + obj.text));
            } else if (obj.type === "regen") {
              filtered = true;
              setTurns((cur) => updateLastAssistant(cur, ""));
            } else if (obj.type === "end") {
              cited = obj.cited ?? [];
              setTurns((cur) => updateLastAssistant(cur, undefined, { cited, filtered }));
            } else if (obj.type === "error") {
              setTurns((cur) => updateLastAssistant(cur, obj.message));
            }
          } catch {
            // ignore malformed line
          }
        }
      }
    } finally {
      setStreaming(false);
    }
  }

  return (
    <div className="flex-1 grid grid-cols-1 md:grid-cols-[1fr_minmax(360px,40%)] h-screen">
      <div className="relative h-full">
        <SettledForm mesh={mesh} />
      </div>

      <aside className="flex flex-col border-l border-white/10 bg-black/40 backdrop-blur-sm">
        <header className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="text-[10px] uppercase tracking-widest text-[var(--vessel-dim)]">
            Speaking with {executiveName}
          </div>
          <button
            onClick={onClose}
            className="text-[10px] uppercase tracking-widest px-3 py-1"
            disabled={streaming}
            title="The host will return"
          >
            Close
          </button>
        </header>

        <div ref={scrollRef} className="flex-1 overflow-auto px-6 py-6 space-y-6">
          {turns.map((t, i) => (
            <TurnView key={i} turn={t} />
          ))}
          {streaming && turns[turns.length - 1]?.role === "assistant" && turns[turns.length - 1]?.text === "" && (
            <div className="text-[var(--vessel-dim)] text-xs">…assembling…</div>
          )}
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); if (input.trim()) void send(input.trim()); }}
          className="border-t border-white/10 px-4 py-3 flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={streaming}
            placeholder="Reply…"
            className="flex-1 bg-transparent outline-none border border-white/15 rounded px-3 py-2 text-sm focus:border-white/40"
          />
          <button type="submit" disabled={streaming || !input.trim()} className="text-[10px] uppercase tracking-widest px-4">
            Send
          </button>
        </form>
      </aside>
    </div>
  );
}

function TurnView({ turn }: { turn: Turn }) {
  if (turn.role === "user") {
    return (
      <div className="text-right">
        <div className="inline-block max-w-[85%] text-sm leading-relaxed text-[var(--vessel-fg)]/70">
          {turn.text}
        </div>
      </div>
    );
  }
  return (
    <div>
      <div className="text-base leading-relaxed font-serif whitespace-pre-wrap">{turn.text}</div>
      {turn.cited && turn.cited.length > 0 && (
        <div className="mt-2 text-[10px] uppercase tracking-widest text-[var(--vessel-dim)]">
          cited: {turn.cited.join(", ")}
        </div>
      )}
      {turn.filtered && (
        <div className="mt-2 text-[10px] uppercase tracking-widest text-amber-300/60">
          regenerated for grounding
        </div>
      )}
    </div>
  );
}

function updateLastAssistant(turns: Turn[], replacement?: string | ((prev: string) => string), extra?: Partial<Turn>): Turn[] {
  for (let i = turns.length - 1; i >= 0; i--) {
    if (turns[i]!.role === "assistant") {
      const cur = turns[i]!;
      const text = replacement === undefined ? cur.text : typeof replacement === "function" ? replacement(cur.text) : replacement;
      const updated: Turn = { ...cur, text, ...(extra ?? {}) };
      return [...turns.slice(0, i), updated, ...turns.slice(i + 1)];
    }
  }
  return turns;
}

function SettledForm({ mesh }: { mesh: MeshGraph }) {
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

    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    const key = new THREE.DirectionalLight(0xffffff, 1);
    key.position.set(200, 300, 400);
    scene.add(ambient, key);

    const period = mesh.visual.rotation_period_s * 1000;
    let start = performance.now();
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
