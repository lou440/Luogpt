import { getSettings, updateSettings } from "@/lib/server/store";
import type { AppSettings } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ settings: await getSettings() });
  } catch (err) {
    console.error("GET /api/settings failed:", err);
    return Response.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as Partial<AppSettings>;
    const patch: Partial<AppSettings> = {};
    if (typeof body.customInstructions === "string") patch.customInstructions = body.customInstructions.slice(0, 4000);
    if (typeof body.cloudEnabled === "boolean") patch.cloudEnabled = body.cloudEnabled;
    if (typeof body.defaultModel === "string") patch.defaultModel = body.defaultModel.slice(0, 120);
    return Response.json({ settings: await updateSettings(patch) });
  } catch (err) {
    console.error("PUT /api/settings failed:", err);
    return Response.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
