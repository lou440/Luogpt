import { eq } from "drizzle-orm";
import { db } from "@/db";
import { ensureSchema } from "@/db/bootstrap";
import { conversations } from "@/db/schema";
import { getConversation, toConversation } from "@/lib/server/store";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  try {
    const found = await getConversation(id);
    if (!found) return Response.json({ error: "Conversation not found" }, { status: 404 });
    return Response.json(found);
  } catch (err) {
    console.error("GET /api/conversations/[id] failed:", err);
    return Response.json({ error: "Failed to load conversation" }, { status: 500 });
  }
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  try {
    await ensureSchema();
    const body = (await req.json().catch(() => ({}))) as { title?: unknown; pinned?: unknown };
    const patch: Partial<typeof conversations.$inferInsert> = { updatedAt: new Date() };
    if (typeof body.title === "string" && body.title.trim()) patch.title = body.title.trim().slice(0, 120);
    if (typeof body.pinned === "boolean") patch.pinned = body.pinned;
    const [row] = await db.update(conversations).set(patch).where(eq(conversations.id, id)).returning();
    if (!row) return Response.json({ error: "Conversation not found" }, { status: 404 });
    return Response.json({ conversation: toConversation(row) });
  } catch (err) {
    console.error("PATCH /api/conversations/[id] failed:", err);
    return Response.json({ error: "Failed to update conversation" }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  try {
    await ensureSchema();
    const rows = await db.delete(conversations).where(eq(conversations.id, id)).returning({ id: conversations.id });
    if (!rows.length) return Response.json({ error: "Conversation not found" }, { status: 404 });
    return Response.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/conversations/[id] failed:", err);
    return Response.json({ error: "Failed to delete conversation" }, { status: 500 });
  }
}
