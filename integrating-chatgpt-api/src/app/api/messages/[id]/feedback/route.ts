import { eq } from "drizzle-orm";
import { db } from "@/db";
import { ensureSchema } from "@/db/bootstrap";
import { messages } from "@/db/schema";
import { toMessage } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    await ensureSchema();
    const body = (await req.json().catch(() => ({}))) as { value?: unknown };
    const value = body.value === 1 || body.value === -1 ? body.value : null;
    const [row] = await db.update(messages).set({ feedback: value }).where(eq(messages.id, id)).returning();
    if (!row) return Response.json({ error: "Message not found" }, { status: 404 });
    return Response.json({ message: toMessage(row) });
  } catch (err) {
    console.error("POST /api/messages/[id]/feedback failed:", err);
    return Response.json({ error: "Failed to save feedback" }, { status: 500 });
  }
}
