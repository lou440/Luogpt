/** Real image generation: OpenAI Images when an API key is set, otherwise the keyless Pollinations image model. */
import type { ImageInfo } from "@/lib/types";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function toDataUrl(res: Response): Promise<string> {
  const type = (res.headers.get("content-type") ?? "image/jpeg").split(";")[0];
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 4 * 1024 * 1024) throw new Error("The generated image is too large to store");
  return `data:${type};base64,${buf.toString("base64")}`;
}

async function openaiImage(prompt: string, signal: AbortSignal): Promise<ImageInfo | null> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  for (const model of [process.env.OPENAI_IMAGE_MODEL || "gpt-image-1", "dall-e-3"]) {
    try {
      const res = await fetch(`${base}/images/generations`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, prompt, n: 1, size: "1024x1024" }),
        signal: AbortSignal.any([AbortSignal.timeout(120_000), signal]),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
      const first = data.data?.[0];
      if (first?.b64_json) return { url: `data:image/png;base64,${first.b64_json}`, prompt, model };
      if (first?.url) {
        const img = await fetch(first.url, { signal: AbortSignal.any([AbortSignal.timeout(60_000), signal]) });
        if (img.ok) return { url: await toDataUrl(img), prompt, model };
      }
    } catch {
      /* try the next model */
    }
  }
  return null;
}

async function pollinationsImage(prompt: string, signal: AbortSignal): Promise<ImageInfo> {
  const seed = Math.floor(Math.random() * 1e9);
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt.slice(0, 900))}?width=1024&height=1024&seed=${seed}&nologo=true`;
  let lastError = "image service unavailable";
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { signal: AbortSignal.any([AbortSignal.timeout(120_000), signal]) });
    if (res.ok && (res.headers.get("content-type") ?? "").startsWith("image/")) {
      return { url: await toDataUrl(res), prompt, model: "pollinations/flux" };
    }
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    lastError = body?.error?.message ?? `HTTP ${res.status}`;
    if (![402, 429, 503].includes(res.status) || attempt === 2) break;
    const wait = Number(/(\d+)\s*s/.exec(lastError)?.[1] ?? 12) || 12;
    await sleep(Math.min(wait, 25) * 1000);
  }
  throw new Error(lastError);
}

/** Generates an image with a real diffusion model and returns it as a data URL. */
export async function generateImage(prompt: string, signal: AbortSignal): Promise<ImageInfo> {
  const viaOpenAI = await openaiImage(prompt, signal);
  if (viaOpenAI) return viaOpenAI;
  return pollinationsImage(prompt, signal);
}
