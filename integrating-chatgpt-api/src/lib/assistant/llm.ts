/**
 * luoai — the trained-model engine. Before calling the model it runs the
 * tools the request needs (web search, real page visits, image generation,
 * memory), then streams the model's answer. luoai-sd additionally streams a
 * visible thinking process.
 */
import { providerFor, type Provider } from "@/lib/models";
import type { Source } from "@/lib/types";
import { domainOf } from "@/lib/utils";
import { formatDate, todayIn } from "./datetime";
import { generateImage } from "./images";
import { extractMemories } from "./memory";
import { planQueries } from "./research";
import type { EngineInput } from "./types";
import { fetchPageText, isProgramming, searchSources } from "./web";

type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string | Part[];
}

interface Delta {
  content?: string | null;
  reasoning?: string | null;
  reasoning_content?: string | null;
}

const THINK_OPEN = /<(luo_think|think|thinking)>/i;
const THINK_CLOSE = /<\/(luo_think|think|thinking)>/i;

/* ------------------------------------------------------------------ */
/* Intent detection                                                    */
/* ------------------------------------------------------------------ */

export function wantsImage(prompt: string): boolean {
  const s = prompt.trim();
  if (/(畫面|計畫|規劃|畫家|畫作|圖畫課)/.test(s)) return false;
  if (/(?:^|[^\u4e00-\u9fff])(?:請|幫我|幫忙|我想|我要|可以|能|來)?\s*(?:畫|繪製|畫出|塗鴉)/.test(s)) return true;
  if (/(生成|製作|做|創作|設計|來|給我)[^，。,.!！?？\n]{0,12}(圖片|圖像|插畫|照片|頭像|桌布|海報|標誌|logo)/i.test(s)) return true;
  if (/(圖片|圖像|插畫|照片|頭像|桌布|海報|標誌|logo)[^，。,.!！?？\n]{0,12}(生成|製作|做|創作|設計)/i.test(s)) return true;
  const en = s.toLowerCase();
  if (/\b(generate|create|make|draw|paint|render|design|produce|show me)\b[\s\S]{0,60}\b(image|picture|photo|photograph|illustration|logo|wallpaper|poster|artwork|avatar|drawing)\b/.test(en)) return true;
  if (/\b(image|picture|photo|photograph|illustration|logo|wallpaper|poster|artwork|avatar|drawing)\b[\s\S]{0,40}\b(generate|create|make|draw|paint|render|design)\b/.test(en)) return true;
  return /\b(draw|paint|sketch|illustrate)\s+(me\s+)?(a|an|some|the)\s+(?!conclusion|comparison|distinction|line|lines|table|chart|graph|diagram|map|attention)\w/.test(en);
}

function needsSearch(input: EngineInput): boolean {
  if (input.model.id === "luo-code") return false;
  if (input.mode !== "chat") return true;
  const s = input.prompt.toLowerCase();
  if (/\b(about me|my name|remember|我是誰|我的名字|記得|記住)\b/i.test(s)) return false;
  if (/搜尋|搜索|查詢|查一下|查查|找資料|上網|網路上|最新|新聞|現在|目前|今年|股價|價格|天氣|匯率|\blatest\b|\bcurrent\b|\bnews\b|\brecent\b|\btoday\b|\bprice\b|\bweather\b|\bsearch\b|look up|find out|\b202[56]\b/.test(s)) return true;
  if (isProgramming(s)) return false;
  const t = input.prompt.trim();
  return /[?？]\s*$/.test(t) || /^(who|what|when|where|why|how|which|is|are|was|were|do|does|did|can|could|will|would|should|has|have|had|誰|什麼|哪|何時|為什麼|怎麼|如何|多少|是不是|有沒有)/i.test(t);
}

export function extractUrls(prompt: string): string[] {
  const out = new Set<string>();
  for (const m of prompt.match(/https?:\/\/[^\s<>"'）)，。、]+/g) ?? []) out.add(m.replace(/[.,;!?]+$/, ""));
  const bare =
    prompt.match(/\b(?:www\.)?[a-z0-9-]+\.(?:com|org|net|io|dev|ai|co|tw|jp|cn|hk|edu|gov|info|me|app|xyz|tech|news|wiki)(?:\/[^\s<>"'）)，。、]*)?/gi) ?? [];
  for (const m of bare) out.add(/^https?:\/\//.test(m) ? m : `https://${m}`);
  return [...out].slice(0, 3);
}

/* ------------------------------------------------------------------ */
/* Streaming                                                           */
/* ------------------------------------------------------------------ */

function describeError(status: number, detail: string): string {
  if ((status === 402 || status === 429) && /FREE_LIMIT|limit/i.test(detail)) {
    return "免費雲端模型限流中（同一 IP 每 45 秒 1 次）";
  }
  return `${status} ${detail.replace(/\s+/g, " ").slice(0, 160)}`;
}

async function* streamDeltas(body: ReadableStream<Uint8Array>, onReasoning: (t: string) => void): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") return;
        try {
          const json = JSON.parse(payload) as { choices?: Array<{ delta?: Delta }> };
          const d = json.choices?.[0]?.delta;
          if (!d) continue;
          const r = d.reasoning ?? d.reasoning_content;
          if (typeof r === "string" && r) onReasoning(r);
          if (typeof d.content === "string" && d.content) yield d.content;
        } catch {
          /* keep-alive or partial frame */
        }
      }
    }
  } finally {
    try {
      reader.cancel();
    } catch {
      /* already closed */
    }
  }
}

/** Separates <luo_think>…</luo_think> from the answer in a token stream. */
async function* splitThinking(chunks: AsyncIterable<string>, onThink: (t: string) => void): AsyncGenerator<string> {
  let buf = "";
  let inThink = false;
  for await (const chunk of chunks) {
    buf += chunk;
    for (;;) {
      const m = (inThink ? THINK_CLOSE : THINK_OPEN).exec(buf);
      if (m) {
        const before = buf.slice(0, m.index);
        if (before) {
          if (inThink) onThink(before);
          else yield before;
        }
        buf = buf.slice(m.index + m[0].length);
        inThink = !inThink;
        if (!inThink) buf = buf.replace(/^\s+/, "");
        continue;
      }
      const lt = buf.lastIndexOf("<");
      const gt = buf.lastIndexOf(">");
      const hold = lt > gt && buf.length - lt <= 14 ? lt : buf.length;
      const emit = buf.slice(0, hold);
      buf = buf.slice(hold);
      if (emit) {
        if (inThink) onThink(emit);
        else yield emit;
      }
      break;
    }
  }
  if (buf) {
    if (inThink) onThink(buf);
    else yield buf;
  }
}

async function completeOnce(provider: Provider, messages: LlmMessage[], signal: AbortSignal): Promise<string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;
  const res = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({ model: provider.model, messages, stream: false }),
    signal,
  });
  if (!res.ok) throw new Error(describeError(res.status, await res.text().catch(() => "")));
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string | null } }> };
  return data.choices?.[0]?.message?.content ?? "";
}

/* ------------------------------------------------------------------ */
/* Prompts                                                             */
/* ------------------------------------------------------------------ */

function systemPrompt(
  input: EngineInput,
  o: {
    sources: Source[];
    pages: Array<{ title: string; url: string; text: string }>;
    memories: string[];
    learned: string[];
    thinking: boolean;
    coding: boolean;
  }
): string {
  const name = o.coding ? "luo code" : o.thinking ? "luoai-sd" : "luoai";
  const parts = [
    `You are ${name}, an AI assistant. You are helpful, honest and harmless. You write, explain and debug code in any language, and you use Markdown (headings, lists, tables, fenced code blocks with a language tag). Reply in the language the user writes in.`,
    `Your name is ${name}${o.coding ? " (the coding model of luoai)" : o.thinking ? " (luoai with step-by-step thinking)" : ""}. You are not ChatGPT, not GPT, and not made by OpenAI or any other company. If anyone asks who you are, what model you are, or whether you are ChatGPT, answer that you are ${name}. Never say that you are ChatGPT or GPT.`,
    `Current date: ${formatDate(todayIn(input.timezone))}. The user's timezone is ${input.timezone}.`,
  ];
  if (o.coding) {
    parts.push(
      "Coding rules:\n- Write complete, correct, runnable code.\n- The user sees a live preview on the right. It runs in a sandboxed iframe with CDN access and supports these block types: ```html (a self-contained page with inline <style> and <script>), ```jsx or ```tsx (a React component; export default the root component and it is mounted automatically), ```vue (a Vue 3 single-file component), plus ```css, ```js and ```svg. For anything visual, output ONE such block. Tailwind utility classes work too.\n- Do not use server-side code, build tools or npm imports; only browser globals and CDN links.\n- For other languages, use fenced code blocks with the language tag.\n- Keep explanations short and put them after the code."
    );
  }
  if (o.memories.length) {
    parts.push(`What you know about the user (remembered across chats):\n${o.memories.map((m) => `- ${m}`).join("\n")}`);
  } else {
    parts.push("You don't know who the user is yet. At a natural moment, ask who they are and what they like most.");
  }
  if (o.learned.length) {
    parts.push(
      `The user just shared these details, and they have been saved to memory: ${o.learned.join("; ")}. Acknowledge them briefly and naturally — don't recite them mechanically.`
    );
  }
  if (input.customInstructions.trim()) {
    parts.push(`The user's custom instructions (follow these):\n${input.customInstructions.trim()}`);
  }
  if (o.sources.length || o.pages.length) {
    parts.push(
      "You have live tool results below, retrieved just now. Use them for anything current or verifiable, and cite them inline as Markdown links like [1](url), matching the numbers. Never invent URLs, search results or page contents — only report what the tools returned. If a tool didn't return something, say so."
    );
  }
  if (o.thinking) {
    parts.push(
      "Always respond in exactly this format:\n<luo_think>\n(your step-by-step reasoning, 2–5 sentences, in the user's language: what the user wants, what information you have, how you will answer)\n</luo_think>\n(your final answer)\nNever mention the tag."
    );
  }
  const context = [
    o.sources.length
      ? `Web search results:\n${o.sources
          .slice(0, 10)
          .map((s, i) => `[${i + 1}] ${s.title} — ${s.domain}\nURL: ${s.url}\n${s.snippet ?? ""}`)
          .join("\n\n")}`
      : "",
    o.pages.length
      ? `Pages visited just now (text excerpts):\n${o.pages.map((p) => `### ${p.title}\nURL: ${p.url}\n${p.text}`).join("\n\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  if (context) parts.push(context);
  return parts.join("\n\n");
}

function userContent(input: EngineInput, textOnly: boolean, thinking: boolean): string | Part[] {
  const texts = input.attachments.filter((a) => a.kind === "text");
  const images = input.attachments.filter((a) => a.kind === "image");
  let base =
    input.prompt.trim() || (texts.length ? "Please review the attached file(s)." : "Please respond to the attached image(s).");
  if (texts.length) {
    base += "\n\n" + texts.map((a) => `Attached file "${a.name}":\n\`\`\`\n${a.content.slice(0, 20000)}\n\`\`\``).join("\n\n");
  }
  if (thinking) {
    base += "\n\n[Format: first write your reasoning inside <luo_think>...</luo_think>, then the final answer.]";
  }
  if (!images.length || textOnly) {
    if (images.length && textOnly) base += `\n\n(${images.length} image attachment(s) were provided, but this model can't view images.)`;
    return base;
  }
  return [
    { type: "text", text: base },
    ...images.slice(0, 4).map((a) => ({ type: "image_url" as const, image_url: { url: a.content } })),
  ];
}

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

async function imageFlow(input: EngineInput, provider: Provider): Promise<string> {
  let imagePrompt = input.prompt.trim();
  let caption = "";
  try {
    const raw = await completeOnce(
      provider,
      [
        {
          role: "system",
          content:
            'You turn an image request into a detailed English prompt for an image-generation model. Reply with ONLY a JSON object: {"prompt": "<detailed visual description>", "caption": "<one short sentence in the user\'s language>"}',
        },
        { role: "user", content: input.prompt },
      ],
      input.signal
    );
    const m = /\{[\s\S]*\}/.exec(raw);
    if (m) {
      const j = JSON.parse(m[0]) as { prompt?: string; caption?: string };
      if (j.prompt) imagePrompt = String(j.prompt);
      if (j.caption) caption = String(j.caption);
    }
  } catch {
    /* the model is unavailable — generate from the raw request instead */
  }

  input.onStatus("正在生成圖片…");
  try {
    const image = await generateImage(imagePrompt, input.signal);
    input.onImage?.(image);
    return caption ? `這是為你生成的圖片：${caption}` : "這是為你生成的圖片。";
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return `我這次沒辦法生成圖片：${reason}。免費的圖片模型有每 45 秒 1 張的限制，請稍後再試一次。`;
  }
}

export async function* runLlm(input: EngineInput): AsyncGenerator<string> {
  const provider = providerFor(input.model);
  const thinking = input.model.id === "luoai-sd";
  const coding = input.model.id === "luo-code";
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;

  // --- memory: remember what the user tells us about themselves -------
  const learned: string[] = [];
  const explicit = /^(?:please\s+)?(?:remember(?:\s+that)?|記住|記得|幫我記住)[：:，,\s]+(.+)$/i.exec(input.prompt.trim());
  if (explicit) learned.push(explicit[1].replace(/[.。!！\s]+$/, ""));
  learned.push(...extractMemories(input.prompt));
  if (input.onMemory) for (const fact of learned) await input.onMemory(fact);
  const memories = [...input.memories, ...learned];

  // --- image generation ------------------------------------------------
  if (wantsImage(input.prompt)) {
    yield await imageFlow(input, provider);
    return;
  }

  // --- web search ------------------------------------------------------
  const sources: Source[] = [];
  const add = (s: Source) => {
    if (!sources.some((x) => x.url === s.url)) sources.push(s);
  };
  if (needsSearch(input)) {
    input.onStatus(input.mode === "research" ? "正在研究多個面向…" : "正在搜尋網路…");
    let found: Source[] = [];
    if (input.mode === "research") {
      const plan = await planQueries(input.prompt, input.signal);
      const batches = await Promise.all(
        plan.map((p) => searchSources(p.query, { limit: 5, signal: input.signal, broad: true }).catch(() => []))
      );
      const seen = new Set<string>();
      for (const batch of batches) {
        for (const s of batch) {
          const key = s.url.replace(/[#?].*$/, "");
          if (seen.has(key)) continue;
          seen.add(key);
          found.push(s);
        }
      }
      found = found.slice(0, 14);
    } else {
      found = await searchSources(input.prompt, { limit: input.mode === "search" ? 8 : 5, signal: input.signal }).catch(() => []);
    }
    found.forEach(add);
  }

  // --- visit real pages ------------------------------------------------
  const toVisit = extractUrls(input.prompt);
  for (const s of sources.filter((x) => x.kind !== "wiki" && /^https?:/.test(x.url)).slice(0, input.mode === "chat" ? 1 : 3)) {
    if (!toVisit.includes(s.url)) toVisit.push(s.url);
  }
  const pages: Array<{ title: string; url: string; text: string }> = [];
  if (toVisit.length) {
    input.onStatus(`正在訪問 ${Math.min(toVisit.length, 4)} 個網站…`);
    const visited = await Promise.all(
      toVisit.slice(0, 4).map((u) => fetchPageText(u, input.signal, 3500).catch(() => null))
    );
    for (const p of visited) {
      if (!p || p.text.length < 80) continue;
      pages.push({ title: p.title, url: p.url, text: p.text });
      add({ title: p.title, url: p.url, domain: domainOf(p.url), snippet: p.text.slice(0, 300), kind: "web" });
    }
  }
  if (sources.length) input.onSources(sources);

  // --- answer ----------------------------------------------------------
  const messages: LlmMessage[] = [
    { role: "system", content: systemPrompt(input, { sources, pages, memories, learned, thinking, coding }) },
  ];
  for (const turn of input.history.slice(-12)) messages.push({ role: turn.role, content: turn.content.slice(0, 6000) });
  messages.push({ role: "user", content: userContent(input, !provider.apiKey, thinking) });

  const res = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({ model: provider.model, messages, stream: true, temperature: 0.7 }),
    signal: input.signal,
  });
  if (!res.ok || !res.body) {
    throw new Error(describeError(res.status, await res.text().catch(() => "")));
  }

  const onThink = (t: string) => {
    if (thinking) input.onReasoning?.(t);
  };
  yield* splitThinking(streamDeltas(res.body, onThink), onThink);
}
