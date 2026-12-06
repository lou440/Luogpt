import { desc } from "drizzle-orm";
import { db } from "@/db";
import { ensureSchema } from "@/db/bootstrap";
import { conversations } from "@/db/schema";
import { listMemories, loadMessages, toConversation } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureSchema();
    const rows = await db.select().from(conversations).orderBy(desc(conversations.updatedAt));
    const data = await Promise.all(
      rows.map(async (r) => ({ ...toConversation(r), messages: await loadMessages(r.id) }))
    );
    const payload = { exportedAt: new Date().toISOString(), conversations: data, memories: await listMemories() };
    return new Response(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="luoai-export-${new Date().toISOString().slice(0, 10)}.json"`,
      },
    });
  } catch (err) {
    console.error("GET /api/export failed:", err);
    return Response.json({ error: "Failed to export data" }, { status: 500 });
  }
}
