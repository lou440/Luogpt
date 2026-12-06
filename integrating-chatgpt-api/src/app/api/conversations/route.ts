import { db } from "@/db";
import { ensureSchema } from "@/db/bootstrap";
import { conversations } from "@/db/schema";
import { listConversations } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams.get("q") ?? undefined;
    return Response.json({ conversations: await listConversations(q) });
  } catch (err) {
    console.error("GET /api/conversations failed:", err);
    return Response.json({ error: "Failed to load conversations" }, { status: 500 });
  }
}

/** Deletes every saved conversation (messages cascade). */
export async function DELETE() {
  try {
    await ensureSchema();
    await db.delete(conversations);
    return Response.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/conversations failed:", err);
    return Response.json({ error: "Failed to delete conversations" }, { status: 500 });
  }
}
