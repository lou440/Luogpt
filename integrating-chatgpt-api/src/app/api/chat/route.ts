import { and, desc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { ensureSchema } from "@/db/bootstrap";
import { conversations, messages } from "@/db/schema";
import { runBuiltin } from "@/lib/assistant/engine";
import { runLlm } from "@/lib/assistant/llm";
import type { EngineInput } from "@/lib/assistant/types";
import { resolveModel } from "@/lib/models";
import {
  addMemories,
  clearMemories,
  createConversation,
  getSettings,
  listMemories,
  loadMessages,
  toConversation,
  toMessage,
} from "@/lib/server/store";
import type { Attachment, ChatTurn, Conversation, ImageInfo, Message, Mode, ModelInfo, Source } from "@/lib/types";
import { titleFromMessage, uid } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ChatRequest {
  conversationId?: string | null;
  message?: string;
  attachments?: Attachment[];
  model?: string;
  mode?: string;
  temporary?: boolean;
  regenerate?: boolean;
  editMessageId?: string | null;
  history?: ChatTurn[];
  timezone?: string;
}

type Send = (event: string, data: unknown) => void;

const MAX_TEXT = 60_000;
const MAX_IMAGE = 3 * 1024 * 1024;

function sanitizeAttachments(list: unknown): Attachment[] {
  if (!Array.isArray(list)) return [];
  const out: Attachment[] = [];
  for (const raw of list.slice(0, 5)) {
    if (!raw || typeof raw !== "object") continue;
    const a = raw as Partial<Attachment>;
    const kind = a.kind === "image" ? "image" : "text";
    const content = typeof a.content === "string" ? a.content : "";
    if (!content) continue;
    const limit = kind === "image" ? MAX_IMAGE : MAX_TEXT;
    out.push({
      id: typeof a.id === "string" && a.id ? a.id.slice(0, 64) : uid(),
      name: (typeof a.name === "string" ? a.name : "attachment").slice(0, 200),
      type: typeof a.type === "string" ? a.type.slice(0, 120) : "application/octet-stream",
      size: typeof a.size === "number" ? a.size : content.length,
      kind,
      content: content.slice(0, limit),
      truncated: content.length > limit || a.truncated === true,
    });
  }
  return out;
}

/** Runs the selected engine, falling back to the built-in one if a remote model fails. */
async function* runEngine(model: ModelInfo, input: EngineInput): AsyncGenerator<string> {
  if (model.engine === "builtin") {
    yield* runBuiltin(input);
    return;
  }
  let produced = 0;
  const label = model.engine === "cloud" ? "cloud" : "API";
  try {
    for await (const delta of runLlm(input)) {
      produced += delta.length;
      yield delta;
    }
    if (produced > 0) return;
    throw new Error("the model returned an empty response");
  } catch (err) {
    if (input.signal.aborted) return;
    const reason = (err instanceof Error ? err.message : String(err)).replace(/\s+/g, " ").slice(0, 140);
    if (produced > 0) {
      yield `\n\n_(The response was cut off: ${reason}.)_`;
      return;
    }
    input.onStatus("Model unavailable — using the built-in engine");
    yield `> _⚠️ ${label === "cloud" ? "luoai（免費雲端模型）" : "luoai（API 模型）"}暫時無法使用：${reason}。這則回覆改由內建離線引擎 **luoai-local** 產生。在伺服器設定 \`OPENAI_API_KEY\` 可改用不限額度的模型。_\n\n`;
    yield* runBuiltin(input);
  }
}

async function run(body: ChatRequest, signal: AbortSignal, send: Send): Promise<void> {
  await ensureSchema();
  const settings = await getSettings();
  const model = resolveModel(body.model, settings.cloudEnabled);
  const mode: Mode = body.mode === "search" || body.mode === "research" ? body.mode : "chat";
  const temporary = body.temporary === true;
  const text = typeof body.message === "string" ? body.message.trim().slice(0, 32000) : "";
  const attachments = sanitizeAttachments(body.attachments);
  const regenerate = body.regenerate === true;
  const editId = typeof body.editMessageId === "string" && body.editMessageId ? body.editMessageId : null;

  if (!text && !attachments.length && !regenerate && !editId) throw new Error("Please enter a message.");

  const abort = new AbortController();
  const onAbort = () => abort.abort();
  signal.addEventListener("abort", onAbort);

  try {
    let conversationId: string | null = null;
    let conv: Conversation | null = null;
    let history: ChatTurn[] = [];
    let prompt = text;
    let userAttachments = attachments;
    let userMessage: Message | null = null;

    if (!temporary) {
      if (typeof body.conversationId === "string" && body.conversationId) {
        const [row] = await db.select().from(conversations).where(eq(conversations.id, body.conversationId)).limit(1);
        if (!row) throw new Error("That conversation no longer exists.");
        conv = toConversation(row);
      }

      if (editId) {
        if (!conv) throw new Error("A message can only be edited in a saved conversation.");
        const [target] = await db.select().from(messages).where(eq(messages.id, editId)).limit(1);
        if (!target || target.conversationId !== conv.id || target.role !== "user") throw new Error("That message can't be edited.");
        await db.update(messages).set({ content: text, attachments }).where(eq(messages.id, target.id));
        await db.delete(messages).where(and(eq(messages.conversationId, conv.id), gt(messages.seq, target.seq)));
      } else if (regenerate) {
        if (!conv) throw new Error("Nothing to regenerate yet.");
        const [lastUser] = await db
          .select()
          .from(messages)
          .where(and(eq(messages.conversationId, conv.id), eq(messages.role, "user")))
          .orderBy(desc(messages.seq))
          .limit(1);
        if (!lastUser) throw new Error("Nothing to regenerate yet.");
        await db.delete(messages).where(and(eq(messages.conversationId, conv.id), gt(messages.seq, lastUser.seq)));
      } else {
        if (!conv) {
          conv = await createConversation({
            title: titleFromMessage(text || attachments[0]?.name || "New chat"),
            model: model.id,
            mode,
          });
        }
        await db.insert(messages).values({ id: uid(), conversationId: conv.id, role: "user", content: text, attachments });
      }

      conversationId = conv.id;
      const all = await loadMessages(conv.id);
      const lastUserIdx = all.findLastIndex((m) => m.role === "user");
      if (lastUserIdx < 0) throw new Error("There is no message to respond to.");
      prompt = all[lastUserIdx].content;
      userAttachments = all[lastUserIdx].attachments;
      userMessage = all[lastUserIdx];
      history = all.slice(0, lastUserIdx).map((m) => ({ role: m.role, content: m.content, attachments: m.attachments }));
    } else {
      history = Array.isArray(body.history)
        ? body.history
            .filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string")
            .slice(-24)
            .map((t) => ({ role: t.role, content: t.content.slice(0, 32000) }))
        : [];
    }

    const assistantId = uid();
    send("meta", { conversationId, temporary, userMessage, assistantMessageId: assistantId, model: model.id, mode });

    let sources: Source[] = [];
    let reasoning = "";
    const images: ImageInfo[] = [];
    let content = "";
    let failure: string | null = null;

    const input: EngineInput = {
      prompt,
      attachments: userAttachments,
      history,
      mode,
      model,
      memories: (await listMemories()).map((m) => m.content),
      customInstructions: settings.customInstructions,
      timezone: typeof body.timezone === "string" && body.timezone ? body.timezone.slice(0, 64) : "UTC",
      temporary,
      signal: abort.signal,
      onStatus: (t) => send("status", { text: t }),
      onSources: (s) => {
        sources = s;
        send("sources", { sources: s });
      },
      onReasoning: (t) => {
        reasoning += t;
        send("reasoning", { text: t });
      },
      onImage: (image) => {
        images.push(image);
        send("image", { image });
      },
      onMemory: temporary ? undefined : (fact) => addMemories([fact], "auto"),
      onForget: temporary ? undefined : () => clearMemories(),
    };

    try {
      for await (const delta of runEngine(model, input)) {
        if (abort.signal.aborted) break;
        content += delta;
        send("delta", { text: delta });
      }
    } catch (err) {
      if (!abort.signal.aborted) failure = err instanceof Error ? err.message : "Something went wrong.";
    }

    if (failure && !content.trim()) content = `⚠️ ${failure}`;

    let saved: Message | null = null;
    if (!temporary && conversationId && content.trim()) {
      const [row] = await db
        .insert(messages)
        .values({
          id: assistantId,
          conversationId,
          role: "assistant",
          content,
          sources,
          images,
          reasoning: reasoning || null,
          model: model.id,
          mode,
        })
        .returning();
      saved = toMessage(row);
      const now = new Date();
      await db.update(conversations).set({ updatedAt: now, model: model.id, mode }).where(eq(conversations.id, conversationId));
      conv = { ...conv!, updatedAt: now.toISOString(), model: model.id, mode };
    }

    if (failure) send("error", { message: failure });
    send("done", {
      message:
        saved ?? {
          id: assistantId,
          role: "assistant",
          content,
          sources,
          images,
          reasoning: reasoning || null,
          attachments: [],
          model: model.id,
          mode,
          createdAt: new Date().toISOString(),
        },
      conversation: conv,
      stopped: abort.signal.aborted,
    });
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

export async function POST(req: Request) {
  let body: ChatRequest;
  try {
    body = (await req.json()) as ChatRequest;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send: Send = (event, data) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true;
        }
      };
      try {
        await run(body, req.signal, send);
      } catch (err) {
        send("error", { message: err instanceof Error ? err.message : "Something went wrong." });
      } finally {
        closed = true;
        try {
          controller.close();
        } catch {
          /* client already gone */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
