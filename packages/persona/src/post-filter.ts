// Output post-filter. Plan §4 reinforcement #2.
//
// Every assistant turn is run through Haiku 4.5 with a single yes/no question:
// "Does this turn contain any specific factual claim about the company that lacks a [cite:*]
// marker, a memory reference, or hedging language?" If yes, the turn is regenerated with a
// stronger grounding instruction. ~150ms tax per turn.
//
// Worth noting: this is intentionally a strict classifier, not a content moderator. It does not
// judge tone, length, or topic — only whether VESSEL made an uncited specific claim.

import Anthropic from "@anthropic-ai/sdk";
import { MODELS } from "./constants.js";

const SYSTEM = `You are a strict classifier for a single yes/no question.

You will be shown one turn of dialogue from an AI named VESSEL, which speaks on behalf of a company's infrastructure. Your job is to answer ONE question:

Does this turn contain a specific factual claim about the company (numbers, dates, named partners, regions, capacity figures, percentages, ownership, named executives) that is NOT marked with a [cite:ref] tag, NOT clearly attributed to the executive's own prior words ("you mentioned…", "you told me…"), and NOT properly hedged with phrases like "I see the shape of", "from what's published", "I can't tell from here"?

Reply with a single JSON object: {"verdict": "ok" | "uncited_claim", "reason": "<one sentence>"}.

- "ok" means: the turn either contains no specific factual claim, OR every specific claim is properly cited / attributed / hedged.
- "uncited_claim" means: the turn asserts a specific fact about the company without a citation, an executive attribution, or a hedge.

Be strict. False negatives (missing an uncited claim) are worse than false positives.

Output JSON only, no prose.`;

export interface PostFilterResult {
  verdict: "ok" | "uncited_claim";
  reason: string;
  latency_ms: number;
}

export async function postFilterTurn(client: Anthropic, turn: string): Promise<PostFilterResult> {
  const t0 = Date.now();
  const resp = await client.messages.create({
    model: MODELS.postfilter,
    max_tokens: 80,
    system: SYSTEM,
    messages: [{ role: "user", content: turn }],
    temperature: 0,
  });
  const latency_ms = Date.now() - t0;

  const text = resp.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();

  // Be lenient about extra prose around the JSON.
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return { verdict: "uncited_claim", reason: "filter parse failure (defaulted to strict)", latency_ms };

  try {
    const parsed = JSON.parse(match[0]) as { verdict?: unknown; reason?: unknown };
    if (parsed.verdict === "ok" || parsed.verdict === "uncited_claim") {
      return { verdict: parsed.verdict, reason: typeof parsed.reason === "string" ? parsed.reason : "", latency_ms };
    }
    return { verdict: "uncited_claim", reason: "filter unrecognized verdict (defaulted to strict)", latency_ms };
  } catch {
    return { verdict: "uncited_claim", reason: "filter JSON parse error (defaulted to strict)", latency_ms };
  }
}

// The regeneration instruction we append when the filter rejects a turn.
export const REGEN_INSTRUCTION = `Your previous reply contained a specific factual claim about the company that wasn't cited, wasn't attributed to the executive, and wasn't hedged. Try again. Either: (a) hedge with one of the Section 6 phrases, (b) attribute to the executive if they actually said it, (c) call \`recall\` to confirm you have a citation, or (d) decline the specific claim and invite the executive to add context.`;
