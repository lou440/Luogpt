import { deleteMemory } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    await deleteMemory(id);
    return Response.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/memories/[id] failed:", err);
    return Response.json({ error: "Failed to delete memory" }, { status: 500 });
  }
}
