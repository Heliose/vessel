import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "@vessel/shared";

let cached: Anthropic | undefined;

export function anthropic(): Anthropic {
  if (cached) return cached;
  const e = env();
  cached = new Anthropic({
    apiKey: e.ANTHROPIC_API_KEY,
    // PROD: route via Helicone proxy for cost attribution + cache hit-rate visibility (plan §2).
    ...(e.HELICONE_API_KEY
      ? {
          baseURL: "https://anthropic.helicone.ai",
          defaultHeaders: { "Helicone-Auth": `Bearer ${e.HELICONE_API_KEY}` },
        }
      : {}),
  });
  return cached;
}
