import { asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { ensureSchema } from "@/db/bootstrap";
import { conversations, memories, messages, settings } from "@/db/schema";
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type Conversation,
  type Memory,
  type Message,
  type Mode,
} from "@/lib/types";
import { stripMarkdown, truncate, uid } from "@/lib/utils";

export type MessageRow = typeof messages.$inferSelect;
export type ConversationRow = typeof conversations.$inferSelect;

export function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    conversationId: row.conversationId,
    role: row.role,
    content: row.content,
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
    sources: Array.isArray(row.sources) ? row.sources : [],
    images: Array.isArray(row.images) ? row.images : [],
    reasoning: row.reasoning ?? null,
    model: row.model,
    mode: row.mode,
    feedback: row.feedback,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toConversation(row: ConversationRow): Conversation {
  return {
    id: row.id,
    title: row.title,
    model: row.model,
    mode: row.mode,
    pinned: row.pinned,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/* ----------------------------- settings ----------------------------- */

export async function getSettings(): Promise<AppSettings> {
  await ensureSchema();
  const rows = await db.select().from(settings);
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const str = (k: keyof AppSettings) => {
    const v = map.get(k);
    return typeof v === "string" ? v : "";
  };
  return {
    customInstructions: str("customInstructions"),
    cloudEnabled: map.has("cloudEnabled") ? map.get("cloudEnabled") === true : DEFAULT_SETTINGS.cloudEnabled,
    defaultModel: str("defaultModel"),
  };
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  await ensureSchema();
  for (const key of Object.keys(DEFAULT_SETTINGS) as Array<keyof AppSettings>) {
    const value = patch[key];
    if (value === undefined) continue;
    await db
      .insert(settings)
      .values({ key, value, updatedAt: new Date() })
      .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
  }
  return getSettings();
}

/* ----------------------------- memories ----------------------------- */

export async function listMemories(): Promise<Memory[]> {
  await ensureSchema();
  const rows = await db.select().from(memories).orderBy(desc(memories.createdAt)).limit(200);
  return rows.map((r) => ({ id: r.id, content: r.content, source: r.source, createdAt: r.createdAt.toISOString() }));
}

export async function addMemories(facts: string[], source = "auto"): Promise<void> {
  const clean = facts.map((f) => f.trim()).filter((f) => f.length >= 2 && f.length <= 300);
  if (!clean.length) return;
  await ensureSchema();
  const existing = await db.select({ content: memories.content }).from(memories);
  const have = new Set(existing.map((e) => e.content.toLowerCase()));
  const fresh = clean.filter((f) => !have.has(f.toLowerCase()));
  if (!fresh.length) return;
  await db.insert(memories).values(fresh.map((content) => ({ id: uid(), content, source })));
}

export async function deleteMemory(id: string): Promise<void> {
  await ensureSchema();
  await db.delete(memories).where(eq(memories.id, id));
}

export async function clearMemories(): Promise<void> {
  await ensureSchema();
  await db.delete(memories);
}

/* -------------------------- conversations --------------------------- */

export async function listConversations(q?: string): Promise<Conversation[]> {
  await ensureSchema();
  const term = q?.trim();
  if (!term) {
    const rows = await db
      .select()
      .from(conversations)
      .orderBy(desc(conversations.pinned), desc(conversations.updatedAt))
      .limit(200);
    return rows.map(toConversation);
  }

  const like = `%${term}%`;
  const rows = await db
    .select()
    .from(conversations)
    .where(
      or(
        ilike(conversations.title, like),
        sql`EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = ${conversations.id} AND m.content ILIKE ${like})`
      )
    )
    .orderBy(desc(conversations.pinned), desc(conversations.updatedAt))
    .limit(50);

  const snippets = new Map<string, string>();
  const ids = rows.map((r) => r.id);
  if (ids.length) {
    const list = sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `
    );
    const res = await db.execute(
      sql`SELECT DISTINCT ON (conversation_id) conversation_id, content
          FROM messages
          WHERE conversation_id IN (${list}) AND content ILIKE ${like}
          ORDER BY conversation_id, seq`
    );
    for (const r of res.rows as Array<{ conversation_id: string; content: string }>) {
      snippets.set(r.conversation_id, r.content);
    }
  }

  return rows.map((r) => {
    const c = toConversation(r);
    const raw = snippets.get(r.id);
    if (raw) {
      const plain = stripMarkdown(raw);
      const i = plain.toLowerCase().indexOf(term.toLowerCase());
      c.snippet = i > 40 ? "…" + plain.slice(i - 30, i + 110) + "…" : truncate(plain, 140);
    }
    return c;
  });
}

export async function loadMessages(conversationId: string): Promise<Message[]> {
  await ensureSchema();
  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(asc(messages.seq));
  return rows.map(toMessage);
}

export async function getConversation(id: string): Promise<{ conversation: Conversation; messages: Message[] } | null> {
  await ensureSchema();
  const [row] = await db.select().from(conversations).where(eq(conversations.id, id)).limit(1);
  if (!row) return null;
  return { conversation: toConversation(row), messages: await loadMessages(id) };
}

export async function createConversation(input: { title: string; model: string; mode: Mode }): Promise<Conversation> {
  await ensureSchema();
  const [row] = await db
    .insert(conversations)
    .values({ id: uid(), title: input.title, model: input.model, mode: input.mode })
    .returning();
  return toConversation(row);
}
