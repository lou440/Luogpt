import { defaultModel, getModelCatalog, hasOpenAI } from "@/lib/models";
import { getSettings } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = await getSettings();
    const models = getModelCatalog(settings.cloudEnabled);
    return Response.json({
      models,
      defaultModel: defaultModel(settings.cloudEnabled),
      openaiConfigured: hasOpenAI(),
      cloudEnabled: settings.cloudEnabled,
    });
  } catch (err) {
    console.error("GET /api/models failed:", err);
    return Response.json({ error: "Failed to load models" }, { status: 500 });
  }
}
