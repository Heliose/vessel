import { z } from "zod";

const schema = z.object({
  // Optional: when unset (or VESSEL_MOCK=1), the converse route uses the scripted-turn engine.
  // The journey works end-to-end with no key — VESSEL speaks from its pre-approved observation seeds.
  ANTHROPIC_API_KEY: z.string().optional(),
  VESSEL_MOCK: z.enum(["0", "1"]).optional(),
  VESSEL_DB_URL: z.string().default("file:./data/vessel.db"),
  VESSEL_TOKEN_SECRET: z.string().min(32, "VESSEL_TOKEN_SECRET must be 32+ bytes (base64url)"),
  VESSEL_PUBLIC_ORIGIN: z.string().url().default("http://localhost:3000"),
  HELICONE_API_KEY: z.string().optional(),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment:\n${issues}\n\nCopy .env.example to .env and fill in.`);
  }
  cached = parsed.data;
  return cached;
}

/** True when the converse route should bypass Anthropic. Auto-on if no API key is set. */
export function isMockMode(): boolean {
  const e = env();
  if (e.VESSEL_MOCK === "1") return true;
  if (e.VESSEL_MOCK === "0") return false;
  return !e.ANTHROPIC_API_KEY;
}
