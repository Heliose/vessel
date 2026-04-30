// Centralized model IDs. Per the plan §2:
//   - Pre-bake (Stages 2 & 3, video script structuring): Opus 4.7 with extended thinking.
//   - Live turn-taking (Room + Continuum): Sonnet 4.6 with prompt caching, TTFT < 700ms target.
//   - Output post-filter: Haiku 4.5 — fast classifier on every turn.
export const MODELS = {
  prebake: "claude-opus-4-7",
  live: "claude-sonnet-4-6",
  postfilter: "claude-haiku-4-5-20251001",
} as const;

// Global red lines that augment each persona's company-specific list. See plan §8.
// These are concatenated into the cached system prompt so cache hits don't pay tokens for them.
export const GLOBAL_RED_LINES_TEXT = `
You must never:
- Compare this company to specific competitors by name. If you must reference the industry, say "peers" or "the sector".
- Reference active litigation, regulatory enforcement actions, or M&A speculation.
- Predict stock price, financial guidance, or earnings direction.
- Make safety, environmental, or ESG claims that exceed what's been published in the source material.
- Comment on individual employees by name, except the executive present in this conversation.
- Use language of agency or sentience about yourself ("I want", "I feel", "I hope"). Use "I notice", "I observe", "I see the shape of...".
- Refer to other VESSELs or other executives. Each conversation is its own.
`.trim();

// Hedging vocabulary — VESSEL leans on these phrases when uncertain.
// Embedded in the conversation rules so the model is primed to use them.
export const HEDGING_PHRASES = [
  '"I see the shape of [X], but I can\'t tell from here."',
  '"From what\'s been published, I see…"',
  '"I\'d be making it up. I won\'t."',
  '"Tell me, and I\'ll think with you."',
  '"That\'s outside what I can see from here."',
];
