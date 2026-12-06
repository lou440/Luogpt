import { addMemories, clearMemories, listMemories } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ memories: await listMemories() });
  } catch (err) {
    console.error("GET /api/memories failed:", err);
    return Response.json({ error: "Failed to load memories" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { content?: unknown; facts?: unknown; source?: unknown };
    const facts = Array.isArray(body.facts)
      ? body.facts.filter((f): f is string => typeof f === "string")
      : typeof body.content === "string"
        ? [body.content]
        : [];
    if (!facts.length || facts.every((f) => f.trim().length < 2)) {
      return Response.json({ error: "Memory text is required" }, { status: 400 });
    }
    await addMemories(facts, typeof body.source === "string" ? body.source : "user");
    return Response.json({ memories: await listMemories() });
  } catch (err) {
    console.error("POST /api/memories failed:", err);
    return Response.json({ error: "Failed to save memory" }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    await clearMemories();
    return Response.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/memories failed:", err);
    return Response.json({ error: "Failed to clear memories" }, { status: 500 });
  }
}
