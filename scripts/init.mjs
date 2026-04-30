// One-shot bootstrapper: writes .env if it doesn't exist, with a freshly generated token secret
// and mock mode auto-on. Idempotent — re-running won't overwrite existing values.
//
// This intentionally lives as .mjs (not .ts) so it works before any deps are installed.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const envPath = resolve(root, ".env");
const examplePath = resolve(root, ".env.example");

const tokenSecret = randomBytes(32).toString("base64url");

if (!existsSync(envPath)) {
  const example = readFileSync(examplePath, "utf8");
  const filled = example
    .replace(/^VESSEL_TOKEN_SECRET=.*/m, `VESSEL_TOKEN_SECRET=${tokenSecret}`)
    .replace(/^ANTHROPIC_API_KEY=.*/m, "ANTHROPIC_API_KEY=")
    + "\n# When ANTHROPIC_API_KEY is unset, the converse route uses the scripted-turn engine.\n# Set VESSEL_MOCK=0 + a real key to switch to live Claude calls.\nVESSEL_MOCK=\n";
  writeFileSync(envPath, filled);
  console.log(`✓ wrote ${envPath}`);
  console.log(`  VESSEL_TOKEN_SECRET=${tokenSecret.slice(0, 12)}…${tokenSecret.slice(-4)}`);
  console.log("  ANTHROPIC_API_KEY=  (empty — mock mode auto-on)");
  console.log("");
  console.log("Set ANTHROPIC_API_KEY in .env later if you want live Claude calls.");
} else {
  console.log(`✓ ${envPath} already exists — leaving it alone`);
}
