import { notFound } from "next/navigation";
import { randomUUID, createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { db, eq, auth } from "@vessel/shared";
import type { ExecutiveId, AccessTokenId } from "@vessel/shared";
import { env } from "@vessel/shared";

const { schema, getDb } = db;

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function CompanyDetail({ params }: PageProps) {
  const { id } = await params;
  const d = getDb();
  const company = d.select().from(schema.companies).where(eq(schema.companies.id, id)).get();
  if (!company) notFound();
  const persona = d.select().from(schema.personas).where(eq(schema.personas.company_id, id)).get();
  const signature = persona ? d.select().from(schema.infrastructureSignatures).where(eq(schema.infrastructureSignatures.id, persona.signature_id)).get() : null;
  const execs = d.select().from(schema.executives).where(eq(schema.executives.company_id, id)).all();
  const tokens = d.select().from(schema.accessTokens).all();

  return (
    <div className="space-y-8">
      <header>
        <a href="/" className="text-xs text-neutral-500 hover:text-black">← Companies</a>
        <h1 className="text-2xl font-semibold tracking-tight mt-2">{company.display_name}</h1>
        <div className="text-neutral-500 text-sm mt-1">{company.legal_name} · {company.hq_country}</div>
      </header>

      {persona && signature && (
        <section className="rounded-lg border border-neutral-200 bg-white p-5">
          <h2 className="text-lg font-medium mb-3">Active persona</h2>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-xs uppercase tracking-widest text-neutral-500">Signature hash</div>
              <code className="text-xs">{signature.signature_hash.slice(0, 24)}…</code>
            </div>
            <div>
              <div className="text-xs uppercase tracking-widest text-neutral-500">Voice</div>
              <div>{persona.spec.voice_profile.pace} · {persona.spec.voice_profile.register}</div>
            </div>
            <div className="col-span-2">
              <div className="text-xs uppercase tracking-widest text-neutral-500 mb-1">Sample voice</div>
              <div className="italic text-neutral-700">"{persona.spec.voice_profile.sample_text}"</div>
            </div>
            <div className="col-span-2">
              <div className="text-xs uppercase tracking-widest text-neutral-500 mb-1">Observation seeds ({persona.spec.observation_seeds.length})</div>
              <ul className="space-y-2 text-sm text-neutral-800">
                {persona.spec.observation_seeds.slice(0, 6).map((seed) => (
                  <li key={seed.id} className="border-l-2 border-neutral-200 pl-3">
                    <div>{seed.text}</div>
                    <div className="text-xs text-neutral-500 mt-0.5">cite: {seed.citation_refs.join(", ")}</div>
                  </li>
                ))}
                {persona.spec.observation_seeds.length > 6 && (
                  <li className="text-xs text-neutral-500">+ {persona.spec.observation_seeds.length - 6} more</li>
                )}
              </ul>
            </div>
          </div>
          <div className="mt-4">
            <a
              href={`/api/cached-prompt/${persona.id}`}
              className="text-blue-700 text-sm hover:underline"
              target="_blank"
            >
              View cached system prompt
            </a>
            {" · "}
            <a
              href={`http://localhost:3000/api/stl/${signature.id}`}
              className="text-blue-700 text-sm hover:underline"
              target="_blank"
            >
              Download STL
            </a>
          </div>
        </section>
      )}

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-lg font-medium mb-3">Executives</h2>
        {execs.length === 0 && <div className="text-sm text-neutral-500">No executives yet.</div>}
        <ul className="divide-y divide-neutral-100">
          {execs.map((e) => {
            const liveTokens = tokens.filter((t) => t.executive_id === e.id && !t.used_at && new Date(t.expires_at) > new Date());
            return (
              <li key={e.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="font-medium">{e.full_name}</div>
                  <div className="text-sm text-neutral-500">{e.title} · {e.consent_state.replaceAll("_", " ")}</div>
                  {liveTokens.length > 0 && (
                    <div className="text-xs text-amber-700 mt-1">
                      {liveTokens.length} live token{liveTokens.length > 1 ? "s" : ""}
                    </div>
                  )}
                </div>
                <form action={mintTokenAction.bind(null, e.id as ExecutiveId)}>
                  <button
                    type="submit"
                    className="text-xs uppercase tracking-widest px-3 py-2 rounded border border-neutral-300 hover:bg-neutral-100"
                  >
                    Mint room token
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-lg font-medium mb-3">Recent tokens</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-widest text-neutral-500">
            <tr>
              <th className="py-2 pr-4">Executive</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2 pr-4">Expires</th>
              <th className="py-2 pr-4">URL</th>
            </tr>
          </thead>
          <tbody>
            {tokens
              .filter((t) => execs.some((e) => e.id === t.executive_id))
              .sort((a, b) => b.created_at.localeCompare(a.created_at))
              .slice(0, 8)
              .map((t) => {
                const exec = execs.find((e) => e.id === t.executive_id);
                const status = t.used_at ? "used" : new Date(t.expires_at) < new Date() ? "expired" : "live";
                return (
                  <tr key={t.id} className="border-t border-neutral-100">
                    <td className="py-2 pr-4">{exec?.full_name ?? t.executive_id}</td>
                    <td className="py-2 pr-4 text-xs uppercase tracking-widest">{status}</td>
                    <td className="py-2 pr-4 text-xs text-neutral-500">{t.expires_at.slice(0, 10)}</td>
                    <td className="py-2 pr-4 text-xs">
                      {status === "live" ? <span className="text-green-700">ready</span> : <span className="text-neutral-400">—</span>}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </section>
    </div>
  );
}

async function mintTokenAction(execId: ExecutiveId): Promise<void> {
  "use server";
  const d = getDb();
  const tokenId = randomUUID() as AccessTokenId;
  const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  const jwt = await auth.mintRoomToken({ exec: execId, room: 14, tokenId });
  const tokenHash = createHash("sha256").update(jwt).digest("hex");

  d.insert(schema.accessTokens).values({
    id: tokenId,
    executive_id: execId,
    token_hash: tokenHash,
    expires_at: expiresAt,
  }).run();

  d.insert(schema.events).values({
    id: randomUUID(),
    actor: "operator:dev",
    action: "token.minted",
    target_type: "executive",
    target_id: execId,
    payload: { tokenId, room_number: 14 },
  }).run();

  // The dev workflow prints the URL to the terminal where `npm run dev:control` is running.
  // PROD: render the URL in a one-shot reveal modal in the operator UI; never persist plaintext.
  const url = `${env().VESSEL_PUBLIC_ORIGIN}/r/${jwt}`;
  console.log("");
  console.log(`[control] minted token for ${execId}:`);
  console.log(`  ${url}`);
  console.log("");

  revalidatePath(`/companies/${(d.select().from(schema.executives).where(eq(schema.executives.id, execId)).get())?.company_id ?? ""}`);
}
