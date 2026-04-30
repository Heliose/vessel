# VESSEL

AI agent that personifies a target company's data center infrastructure. Per-company unique. Grounded-only conversation. Hand-off via parametric 3D artifact + persistent continuum URL.

This is the **functional build** of the campaign architected at `~/.claude/plans/vessel-campaign-brief-warm-fountain.md`. Everything in this repo is real code; vendor-specific edges (LiveKit, Form 4, Frame.io) are stubbed with `// PROD:` markers pointing to what they become at event time.

## Browser-only demo (no Node, no API key, no install at runtime)

The fastest path to seeing the journey. Pure-browser React app at [apps/web/](apps/web/) — Vite + React + Three.js. Conversation runs through the same scripted-turn logic, state lives in localStorage.

```bash
npm install
npm run dev:web
# open http://localhost:5173
```

To produce a static bundle you can host anywhere (or open via `file://`):

```bash
npm run build:web
# → apps/web/dist/  (drop into Netlify, Vercel, GitHub Pages, S3, or just open dist/index.html)
```

The journey: card landing → "Begin" → 40s assembly → exchange (with citations) → "VESSEL is yours now" → continuum surface (with prior-session summary + video offer band). State persists across refreshes; the `Reset demo` button at the closing or continuum screen wipes it.

---

## Full stack (with backend) — Quickstart (no API key needed)

```bash
# 1. Install. Note: better-sqlite3 has a native build step — Windows users need
#    Build Tools for Visual Studio 2022 (Desktop development with C++).
npm install

# 2. Generate .env with a fresh token secret (no Anthropic key required).
npm run init

# 3. Bring up the schema and seed the Shell persona.
npm run db:setup
npm run seed:shell

# 4. Start the room app.
npm run dev:room
# → http://localhost:3000

# 5. Mint a one-time access token. Tap the URL it prints.
npm run dryrun -- --executive sample-cto
```

You'll walk the full journey end-to-end: card tap → 40s assembly → VESSEL speaks → exchange with citations → close → continuum URL → video offer band.

In this mode the conversation is driven by the **scripted-turn engine** — VESSEL speaks only from its pre-approved `observation_seeds`, the same posture as the LLM-backed path but deterministic and free. To switch to live Claude, paste a key into `ANTHROPIC_API_KEY` in `.env` and restart `dev:room`.

To open the operator dashboard:

```bash
npm run dev:control
# → http://localhost:3001
# Click Shell → "Mint room token". The URL prints to the dev:control terminal.
```

The room URL looks like `http://localhost:3000/r/<jwt>`. The token is one-time — second tap binds the same session if used quickly, or returns "card no longer active" once expired.

## What you'll see

1. **Establishment** (Room 14): a single line — *An intelligence was built from Shell's infrastructure. Proceeding will bring it to life. This will take 40 seconds. It cannot be undone.* — and a single button.
2. **40s assembly**: a deterministic Three.js cinematic. Facets drift in from random directions and settle into the final form. Same `signature_hash` always produces the same form — re-runs are reproducible.
3. **VESSEL speaks first**: streamed reply from Claude Sonnet 4.6 with the cached persona system prompt. VESSEL chooses 1–2 of its pre-approved [observation seeds](packages/persona/src/system-prompt-assembler.ts) and waits.
4. **Exchange**: the executive replies; VESSEL `recall`s before specific claims; uncited specifics get flagged by the Haiku post-filter and regenerated. Every cited reference shows under VESSEL's reply.
5. **Close**: a stable persistent URL (`/v/me`) is saved to a long-lived cookie. Returning to that URL resumes the conversation; after ~45 seconds in continuum, the beige-on-white Infosys video offer band appears (visually distinct from VESSEL's voice).

## Where to look

| File | What it does |
|---|---|
| [packages/persona/src/system-prompt-assembler.ts](packages/persona/src/system-prompt-assembler.ts) | The hallucination posture. 7-section system prompt with one cache_control marker. |
| [packages/persona/src/derivation-pipeline.ts](packages/persona/src/derivation-pipeline.ts) | Stage 2 (metric extraction with citation enforcement) + Stage 3 (persona crafting). |
| [packages/persona/src/recall-tool.ts](packages/persona/src/recall-tool.ts) | The `recall` tool VESSEL calls before specific claims. |
| [packages/persona/src/post-filter.ts](packages/persona/src/post-filter.ts) | Haiku 4.5 strict classifier — uncited claim detection. |
| [packages/three-d/src/signature-to-geometry.ts](packages/three-d/src/signature-to-geometry.ts) | Parametric mapping; deterministic from `signature_hash`. |
| [apps/room/src/app/r/[token]/room/page.tsx](apps/room/src/app/r/[token]/room/page.tsx) | The 40s-to-5min experience. |
| [apps/room/src/app/api/converse/route.ts](apps/room/src/app/api/converse/route.ts) | The streaming turn engine — tool-use loop + post-filter + persistence. |
| [scripts/seed-shell.ts](scripts/seed-shell.ts) | Hand-curated demo data; mirrors what the operator dashboard produces in production. |

## Layout

```
vessel/
├── apps/
│   ├── web/          # browser-only React/Vite demo (no backend)
│   ├── room/         # in-room experience + continuum URL (Next.js, port 3000)
│   └── control/      # operator dashboard (Next.js, port 3001)
├── packages/
│   ├── shared/       # DB schema, types, env, auth, signature_hash
│   ├── persona/      # derivation + system-prompt assembler + recall + post-filter
│   └── three-d/      # signatureToGeometry + STL export (used by web AND room)
├── scripts/
│   ├── db-setup.ts   # idempotent schema bootstrap
│   ├── seed-shell.ts # hand-curated Shell persona end-to-end
│   └── dryrun.ts     # mint a one-time access token
└── data/             # SQLite db lands here
```

## What's stubbed vs. what's real

**Real and wired**:
- **Mock-mode scripted-turn engine** ([apps/room/src/server/scripted-turn.ts](apps/room/src/server/scripted-turn.ts)) — deterministic VESSEL behavior driven by the pre-approved observation seeds, with specific-question detection → hedge, recall lookup, and word-grouped streaming. Auto-on when `ANTHROPIC_API_KEY` is unset. Lets the full journey work without any API key.
- Persona derivation pipeline (Stages 2–3) — Anthropic Opus 4.7 with structured tool use, citation enforcement, JSON schema validation, ungrounded-seed dropping. (Live mode only.)
- System prompt assembly with prompt caching (`cache_control: ephemeral` on the cached prefix).
- `recall` tool with server-side execution against derived metrics + source manifest + memory entries.
- Output post-filter (Haiku 4.5 strict classifier).
- Streaming turn engine with tool-use loop.
- Single-use access tokens (EdDSA-equivalent HMAC JWT), session binding, audit log.
- Memory entries with `kind` discrimination (derived / executive_provided / correction / retracted).
- Continuum (Act Two) URL with passkey-stub auth and visually-distinct video offer band.
- Parametric 3D form generation (deterministic mesh from signature_hash, watertight icosahedron with seeded radial displacement).
- STL export (binary + ASCII).
- 40s Three.js assembly cinematic (per-facet stagger driven by `mesh.visual.rotation_period_s`).
- Operator dashboard: companies list, persona review, executives + token minting, audit log, runbook view.

**Stubbed** (interfaces present, marked `// PROD:`):
- Voice (LiveKit + Deepgram + ElevenLabs) — current MVP is text-only with the `Switch to text` affordance already in the UI.
- 3D printing — STL export is real; Form 4 print queue + ceremonial token shipping are not.
- Video pipeline — `video_artifacts` table + status state machine present; Remotion render + Frame.io + LinkedIn API are not.
- WebAuthn — replaced by signed continuum cookies for dev.
- Hosted infra — local SQLite (Postgres/Neon-ready: schema diverges minimally), `next dev` (Vercel Enterprise + Fly.io ready).
- Helicone proxy — set `HELICONE_API_KEY` and the Anthropic client routes through it; otherwise direct.
- Pause Everything button — present, not wired to a kill-switch flag yet.
- Operator SSO — open access in dev. PROD: Google Workspace SSO + WebAuthn step-up.

## Verifying it works

End-to-end smoke test:

1. `npm run db:setup && npm run seed:shell` — should print `seeded:` lines for company, signature, persona, executive.
2. `npm run dev:room` — page at `localhost:3000` shows just the word "vessel" (intentional — bare origin gives strangers nothing).
3. `npm run dryrun -- --executive sample-cto` — prints a URL.
4. Open the URL in a browser. You should see:
   - "An intelligence was built from Shell's infrastructure…" with a **Begin** button.
   - On Begin: 40-second assembly with progress counter.
   - Settled form on the left; chat panel on the right; VESSEL's first observation streams in.
   - Type a reply. VESSEL responds with cited refs visible underneath each turn.
5. Open `localhost:3001/audit` — you should see `room.entered`, `token.minted` events for this session.
6. Return to the URL after the room closes — continuum should show "When we last spoke, I noticed: …" at the top.

To prove the hedging works (mock mode): in conversation, ask VESSEL "How many GPUs do you have in Houston?" — it'll detect a specific-question pattern, run a server-side `recall`, find nothing groundable, and reply with one of the canonical refusals ("I'd be making it up. I won't.").

In **live mode**, the same input runs through the LLM with the full citation-required system prompt and the Haiku post-filter — if the model slips, you'll see the `regenerated for grounding` indicator under the regenerated turn.

To prove determinism: re-run `npm run seed:shell`. The `signature_hash` should print the same prefix. The 40s assembly should look identical. The STL at `localhost:3000/api/stl/shell-sig-v1` should byte-match across runs.

## Building toward the real campaign

The plan's 12-week phasing maps onto this build as:

- **Weeks 1–2 (Foundations)** — covered by `packages/shared`, root configs, Inngest is not yet integrated (background jobs are direct in MVP).
- **Weeks 3–4 (Persona pipeline)** — covered by `packages/persona`, executable for any company once `apps/control` ingestion UI is built.
- **Weeks 4–5 (Room experience)** — covered by `apps/room` for text. Voice (LiveKit/Deepgram/ElevenLabs) lands here next.
- **Weeks 5–6 (3D pipeline)** — STL is in `packages/three-d`; Form 4 print queue and Trotec etching workflow are operator-side, not built yet.
- **Weeks 6–7 (Continuum + video)** — continuum is in. Video lands here next; Remotion scaffolding goes in `packages/video` (not yet created).
- **Weeks 8+** — operator polish, dry-runs, hardening, legal pass.

The architecture decisions are locked in code, not just diagrams. Adding voice means wiring [`apps/room/src/server/voice-pipeline.ts`](apps/room/src/server/voice-pipeline.ts) (the file is referenced in the plan but not created yet — the next thing to add). Adding video means a new `packages/video` with a Remotion `<Vessel90sVideo>` component reading the same `signature_hash` for visual continuity.

---

License: internal — campaign IP belongs to Infosys.
