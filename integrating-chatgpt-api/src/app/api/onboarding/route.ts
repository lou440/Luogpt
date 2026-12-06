import { db } from "@/db";
import { messages } from "@/db/schema";
import { providerFor, resolveModel } from "@/lib/models";
import { addMemories, createConversation, getSettings, listMemories, toMessage } from "@/lib/server/store";
import { uid } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** First-run introduction: saves what the user tells us and opens with a personal greeting. */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      name?: string;
      about?: string;
      likes?: string;
      style?: string;
    };
    const name = (body.name ?? "").trim().slice(0, 60);
    const about = (body.about ?? "").trim().slice(0, 300);
    const likes = (body.likes ?? "").trim().slice(0, 300);
    const style = (body.style ?? "").trim().slice(0, 300);
    const facts = [
      name && `Name: ${name}`,
      about && `About: ${about}`,
      likes && `Likes: ${likes}`,
      style && `Prefers: ${style}`,
    ].filter(Boolean) as string[];
    if (!facts.length) return Response.json({ error: "請至少填寫一項" }, { status: 400 });

    await addMemories(facts, "onboarding");

    const settings = await getSettings();
    const model = resolveModel(settings.defaultModel, settings.cloudEnabled);
    let greeting = "";
    if (model.engine !== "builtin") {
      try {
        const provider = providerFor(model);
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;
        const res = await fetch(`${provider.baseUrl}/chat/completions`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            model: provider.model,
            stream: false,
            messages: [
              {
                role: "system",
                content:
                  "You are luoai, a warm and capable AI assistant. Your name is luoai; never say you are ChatGPT or GPT. Reply in the user's language. The user just introduced themselves. Write a short greeting (2–3 sentences) that shows you remember what they told you and mention one thing you can help with. Ask at most one question.",
              },
              { role: "user", content: `The user introduced themselves: ${facts.join("; ")}.` },
            ],
          }),
          signal: AbortSignal.timeout(45_000),
        });
        if (res.ok) {
          const data = (await res.json()) as { choices?: Array<{ message?: { content?: string | null } }> };
          greeting = data.choices?.[0]?.message?.content?.trim() ?? "";
        }
      } catch {
        /* fall through to the template greeting */
      }
    }
    if (!greeting) {
      greeting = `你好${name ? `，${name}` : ""}！很高興認識你。${likes ? `我記住了你最喜歡${likes}。` : ""}寫程式、查資料、生成圖片或純聊天，隨時找我。`;
    }

    const conversation = await createConversation({ title: "初次見面", model: model.id, mode: "chat" });
    const [row] = await db
      .insert(messages)
      .values({ id: uid(), conversationId: conversation.id, role: "assistant", content: greeting, sources: [], images: [], model: model.id, mode: "chat" })
      .returning();

    return Response.json({ conversation, message: toMessage(row), memories: await listMemories() });
  } catch (err) {
    console.error("POST /api/onboarding failed:", err);
    return Response.json({ error: "Failed to start onboarding" }, { status: 500 });
  }
}
