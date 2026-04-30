// POST /api/converse — VESSEL's turn engine. SSE-style newline-delimited JSON stream out.
//
// Pipeline per request:
//   1. Validate session cookie, append the user message (if any) to conversation_log.
//   2. Build cached system prompt via @vessel/persona.
//   3. Run a tool-use loop with Anthropic streaming:
//        - stream text deltas to the client live
//        - if stop_reason === "tool_use", run `recall` server-side and continue the loop
//   4. Post-filter the final text. If uncited specific claim detected: signal regen, re-run with
//      REGEN_INSTRUCTION appended, stream the new attempt.
//   5. Persist the (final, filter-passed) turn to conversation_log + the executive's memory_entries.

import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import type Anthropic from "@anthropic-ai/sdk";
import { db, eq, isMockMode } from "@vessel/shared";
import type { ExecutiveId, SessionId, ConversationTurn } from "@vessel/shared";
import {
  assembleSystemPrompt,
  recallTool,
  runRecall,
  postFilterTurn,
  MODELS,
} from "@vessel/persona";
import { REGEN_INSTRUCTION } from "@vessel/persona/post-filter";
import { loadConversationContext } from "@/server/persona-loader";
import { anthropic } from "@/server/anthropic";
import { scriptedTurn } from "@/server/scripted-turn";

const { schema, getDb } = db;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  sessionId: z.string(),
  message: z.string().max(4000),
});

export async function POST(req: NextRequest) {
  let parsed: z.infer<typeof bodySchema>;
  try {
    parsed = bodySchema.parse(await req.json());
  } catch (e) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const c = await cookies();
  const sessionCookie = c.get("vessel_session")?.value as SessionId | undefined;
  const execCookie = c.get("vessel_exec")?.value as ExecutiveId | undefined;
  if (!sessionCookie || !execCookie || sessionCookie !== parsed.sessionId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const ctx = await loadConversationContext(execCookie);
  const session = getDb().select().from(schema.sessions).where(eq(schema.sessions.id, sessionCookie)).get();
  if (!session) return NextResponse.json({ error: "session_not_found" }, { status: 404 });

  const conversationLog = (session.conversation_log ?? []) as ConversationTurn[];

  // Build the assembler input from db + ctx.
  const assembled = assembleSystemPrompt({
    spec: ctx.persona.spec,
    derived_metrics: ctx.signature.derived_metrics,
    source_manifest: ctx.signature.source_manifest,
    executive: {
      full_name: ctx.executive.full_name,
      title: ctx.executive.title,
      company_display_name: ctx.company.display_name,
    },
    // Continuum-only fields are absent for room sessions.
    ...(session.kind === "continuum" ? { memory_entries: ctx.memory } : {}),
  });

  const messages: Anthropic.MessageParam[] = [];
  for (const turn of conversationLog) {
    messages.push({ role: turn.role, content: turn.content });
  }
  // Empty `message` → first turn; we feed a synthetic kickoff so VESSEL speaks first.
  const userText = parsed.message || "[The room is quiet. Begin.]";
  messages.push({ role: "user", content: userText });

  const recallCtx = {
    derived_metrics: ctx.signature.derived_metrics,
    source_manifest: ctx.signature.source_manifest,
    memory_entries: ctx.memory,
  };
  const mock = isMockMode();

  // Build the SSE-ish JSON-lines response stream.
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enc = new TextEncoder();
      const emit = (obj: unknown) => controller.enqueue(enc.encode(JSON.stringify(obj) + "\n"));

      try {
        let finalText: string;
        let filtered = false;

        if (mock) {
          // No-API-key path. The full journey works end-to-end against pre-approved seeds.
          const out = await scriptedTurn({
            persona: ctx.persona.spec,
            executiveName: ctx.executive.full_name,
            companyDisplayName: ctx.company.display_name,
            conversationLog,
            userMessage: parsed.message,
            derivedMetrics: ctx.signature.derived_metrics,
            sourceManifest: ctx.signature.source_manifest,
            memoryEntries: ctx.memory,
            emit,
          });
          finalText = out.text;
        } else {
          const client = anthropic();
          const firstAttempt = await runTurn({
            client,
            system: assembled.system,
            messages,
            recallCtx,
            emit,
          });

          finalText = firstAttempt.text;
          if (finalText.trim()) {
            const fr = await postFilterTurn(client, finalText);
            if (fr.verdict === "uncited_claim") {
              filtered = true;
              emit({ type: "regen" });
              const retryMessages: Anthropic.MessageParam[] = [
                ...messages,
                { role: "assistant", content: firstAttempt.assistantBlocks },
                { role: "user", content: REGEN_INSTRUCTION + "\n\n(Original prompt: " + userText + ")" },
              ];
              const retry = await runTurn({
                client,
                system: assembled.system,
                messages: retryMessages,
                recallCtx,
                emit,
              });
              finalText = retry.text;
            }
          }
        }

        // Persist the turn (skip persisting our synthetic kickoff as a user turn).
        const newTurns: ConversationTurn[] = [];
        if (parsed.message) {
          newTurns.push({ role: "user", content: parsed.message, created_at: new Date().toISOString() });
        }
        newTurns.push({
          role: "assistant",
          content: finalText,
          cited_refs: extractCitedRefs(finalText),
          ...(filtered ? { filtered: true } : {}),
          created_at: new Date().toISOString(),
        });
        const updatedLog = [...conversationLog, ...newTurns];
        getDb()
          .update(schema.sessions)
          .set({ conversation_log: updatedLog, updated_at: new Date().toISOString() })
          .where(eq(schema.sessions.id, sessionCookie))
          .run();

        emit({ type: "end", cited: extractCitedRefs(finalText), filtered });
      } catch (e) {
        emit({ type: "error", message: e instanceof Error ? e.message : "unknown" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-store",
    },
  });
}

interface TurnRunInput {
  client: Anthropic;
  system: ReturnType<typeof assembleSystemPrompt>["system"];
  messages: Anthropic.MessageParam[];
  recallCtx: Parameters<typeof runRecall>[1];
  emit: (obj: unknown) => void;
}
interface TurnRunOutput {
  text: string;
  assistantBlocks: Anthropic.ContentBlockParam[]; // for retry continuation
}

// Streamed tool-use loop. Emits {type:"delta",text} as text accumulates.
async function runTurn(inp: TurnRunInput): Promise<TurnRunOutput> {
  let convo: Anthropic.MessageParam[] = [...inp.messages];
  let collectedText = "";
  let lastBlocks: Anthropic.ContentBlockParam[] = [];

  for (let step = 0; step < 6; step++) {
    const stream = inp.client.messages.stream({
      model: MODELS.live,
      max_tokens: 1024,
      system: inp.system,
      tools: [recallTool],
      messages: convo,
      temperature: 0.4,
    });

    // Track per-block accumulation.
    const blocks: Anthropic.ContentBlockParam[] = [];
    let currentBlock: { type: "text"; text: string } | { type: "tool_use"; id: string; name: string; input_json: string } | null = null;

    for await (const event of stream) {
      if (event.type === "content_block_start") {
        if (event.content_block.type === "text") {
          currentBlock = { type: "text", text: "" };
        } else if (event.content_block.type === "tool_use") {
          currentBlock = { type: "tool_use", id: event.content_block.id, name: event.content_block.name, input_json: "" };
        }
      } else if (event.type === "content_block_delta") {
        if (currentBlock?.type === "text" && event.delta.type === "text_delta") {
          currentBlock.text += event.delta.text;
          collectedText += event.delta.text;
          inp.emit({ type: "delta", text: event.delta.text });
        } else if (currentBlock?.type === "tool_use" && event.delta.type === "input_json_delta") {
          currentBlock.input_json += event.delta.partial_json;
        }
      } else if (event.type === "content_block_stop") {
        if (currentBlock?.type === "text") {
          blocks.push({ type: "text", text: currentBlock.text });
        } else if (currentBlock?.type === "tool_use") {
          let parsedInput: unknown = {};
          try { parsedInput = JSON.parse(currentBlock.input_json || "{}"); } catch { /* leave empty */ }
          blocks.push({
            type: "tool_use",
            id: currentBlock.id,
            name: currentBlock.name,
            input: parsedInput as Record<string, unknown>,
          });
        }
        currentBlock = null;
      }
    }

    const finalMsg = await stream.finalMessage();
    lastBlocks = blocks;

    if (finalMsg.stop_reason !== "tool_use") {
      // Done — text-only reply.
      return { text: collectedText, assistantBlocks: blocks };
    }

    // Run recall(s) and feed results back.
    const toolResults: Anthropic.ToolResultBlockParam[] = [];
    for (const b of blocks) {
      if (b.type !== "tool_use") continue;
      if (b.name === "recall") {
        const q = (b.input as { query?: string }).query ?? "";
        const result = runRecall(q, inp.recallCtx);
        toolResults.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(result) });
      } else {
        toolResults.push({ type: "tool_result", tool_use_id: b.id, content: "unknown_tool", is_error: true });
      }
    }
    convo = [...convo, { role: "assistant", content: blocks }, { role: "user", content: toolResults }];
    // Loop continues — model will produce text after seeing recall results.
  }

  // Tool loop bailout — return whatever we have.
  return { text: collectedText, assistantBlocks: lastBlocks };
}

function extractCitedRefs(text: string): string[] {
  const re = /\[cite:([\w\-:.]+)\]/g;
  const out = new Set<string>();
  let m;
  while ((m = re.exec(text)) !== null) out.add(m[1]!);
  return [...out];
}
