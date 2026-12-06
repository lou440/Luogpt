/**
 * The built-in ("Trail") engine: a private, deterministic assistant with
 * tools, memory, templates and source-grounded answers from open APIs.
 */
import type { Source } from "@/lib/types";
import { stripMarkdown } from "@/lib/utils";
import { tryMath } from "./calculator";
import { debugError, detectLanguage, explainCode, findSnippet, GENERIC_TRIAGE, scaffold } from "./code";
import { tryConvert } from "./convert";
import { tryDateTime } from "./datetime";
import { extractMemories, nameFromMemories } from "./memory";
import { comparePair, pickEntity, researchBuiltin } from "./research";
import { streamText } from "./stream";
import {
  cleanQuery,
  extractItems,
  isPalindrome,
  splitSentences,
  subjectText,
  summarize,
  terms,
  textStats,
  transform,
  wordFrequency,
  type ExtractKind,
  type TransformKind,
} from "./text";
import type { EngineInput } from "./types";
import {
  factFromWikipedia,
  getWeather,
  isOnline,
  languageCode,
  searchSources,
  translate,
  tryCurrency,
  tryFact,
  wikipediaSearchRich,
  wikipediaSummary,
} from "./web";
import { detectWriting, topicOf, write } from "./writing";

interface Reply {
  text: string;
  sources?: Source[];
}

interface Ctx extends EngineInput {
  lower: string;
  lastUser: string | null;
  lastAssistant: string | null;
  attachedText: string;
  subject: string | null;
  name: string | null;
  autoSearch: boolean;
  concise: boolean;
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export async function* runBuiltin(input: EngineInput): AsyncGenerator<string> {
  if (input.mode === "research") {
    yield* researchBuiltin(input);
    return;
  }
  const ctx = buildContext(input);
  let reply = await route(ctx);
  if (reply.sources?.length) input.onSources(reply.sources);

  // Honour a "respond in <language>" custom instruction.
  const lang = /\b(?:respond|answer|reply|write|speak)\s+(?:always\s+|only\s+)?in\s+([A-Za-z]+)\b/i.exec(input.customInstructions);
  const code = lang ? languageCode(lang[1]) : null;
  if (code && code !== "en" && reply.text) {
    const translated = await translate(reply.text.slice(0, 2000), code, input.signal).catch(() => null);
    if (translated) reply = { ...reply, text: translated };
  }
  yield* streamText(reply.text, input.model.id === "luoai-local-mini" ? 6 : 12, input.signal);
}

function buildContext(input: EngineInput): Ctx {
  const lastUser = [...input.history].reverse().find((t) => t.role === "user")?.content ?? null;
  const lastAssistant = [...input.history].reverse().find((t) => t.role === "assistant")?.content ?? null;
  const attachedText = input.attachments
    .filter((a) => a.kind === "text")
    .map((a) => `--- ${a.name} ---\n${a.content}`)
    .join("\n\n");
  return {
    ...input,
    lower: input.prompt.toLowerCase().trim(),
    lastUser,
    lastAssistant,
    attachedText,
    subject: subjectText(input.prompt),
    name: nameFromMemories(input.memories),
    autoSearch: true,
    concise: input.model.id === "luoai-local-mini",
  };
}

async function route(ctx: Ctx): Promise<Reply> {
  const learned: string[] = [];
  if (ctx.onMemory) {
    for (const fact of extractMemories(ctx.prompt)) {
      await ctx.onMemory(fact);
      learned.push(fact);
    }
  }

  const common: Array<(c: Ctx) => Reply | null | Promise<Reply | null>> = [memory, attachments, meta, followups];
  const steps: Array<(c: Ctx) => Reply | null | Promise<Reply | null>> =
    ctx.mode === "search" ? [factual, ...common] : [...common, tools, writing, code, textOps, factual];

  for (const step of steps) {
    if (ctx.signal.aborted) return { text: "" };
    const r = await step(ctx);
    if (r) return r;
  }
  return fallback(ctx, learned);
}

/* ------------------------------------------------------------------ */
/* Memory                                                              */
/* ------------------------------------------------------------------ */

async function memory(ctx: Ctx): Promise<Reply | null> {
  const s = ctx.prompt.trim();
  let m: RegExpExecArray | null;
  if ((m = /^(?:please\s+)?remember(?:\s+that)?[:,]?\s+(.+)$/i.exec(s))) {
    const fact = m[1].replace(/[.!?\s]+$/, "").trim();
    if (fact.length < 2) return null;
    if (ctx.onMemory) await ctx.onMemory(fact);
    return {
      text: `Got it — I'll remember that: **${fact}**${ctx.temporary ? "\n\n_This is a temporary chat, so it won't be saved._" : ""}`,
    };
  }
  if (/^(?:please\s+)?forget\s+(?:everything|all of it|all memories|about me|me)\s*[.!]?$/i.test(s)) {
    if (ctx.onForget) await ctx.onForget();
    return { text: "Done — I've cleared everything I remembered about you." };
  }
  if (/^(?:please\s+)?forget\s+(?:that\s+)?.+/i.test(s)) {
    return { text: "I can only clear all memories at once. Say “Forget everything”, or remove individual memories in **Settings → Memory**." };
  }
  if (/\b(what do you (?:remember|know) about me|do you remember (?:me|my name)|what(?:'s| is) my name|who am i|what did i tell you)\b/i.test(s)) {
    if (!ctx.memories.length) {
      return {
        text: "I don't have anything saved about you yet. Say something like “Remember that I prefer concise answers” or “My name is …” and I'll keep it in mind.",
      };
    }
    if (/\bmy name\b|\bwho am i\b/i.test(s) && ctx.name) return { text: `Your name is **${ctx.name}**.` };
    return {
      text: `Here's what I remember about you:\n\n${ctx.memories.map((x) => `- ${x}`).join("\n")}\n\nYou can remove any of these in **Settings → Memory**.`,
    };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Attachments                                                         */
/* ------------------------------------------------------------------ */

async function attachments(ctx: Ctx): Promise<Reply | null> {
  if (!ctx.attachments.length) return null;
  const texts = ctx.attachments.filter((a) => a.kind === "text");
  const images = ctx.attachments.filter((a) => a.kind === "image");
  if (!texts.length) {
    return {
      text: `I can see you've attached ${images.map((i) => `**${i.name}**`).join(", ")}, but the built-in engine can't analyze images. Switch to **luoai** in the model menu and it can describe them.`,
    };
  }
  const wants =
    !ctx.prompt.trim() ||
    /\b(summar|describe|explain|analy[sz]|what(?:'s| is) (?:in|this|inside)|read|review|tl;?dr|key points|main points|overview|tell me about (?:this|the) (?:file|document|text))\b/i.test(ctx.prompt);
  if (!wants) return null;

  const out = texts.map((a) => {
    const summary = summarize(a.content, 5, ctx.prompt).join(" ");
    const preview = a.content.slice(0, 500).replace(/\n{3,}/g, "\n\n");
    return [
      `### ${a.name}`,
      `_${textStats(a.content).split("\n")[0].replace("- **Words:** ", "")} · ${a.content.split("\n").length} lines${a.truncated ? " · truncated" : ""}_`,
      "",
      summary || "_No prose to summarize — the file looks like structured data or code._",
      "",
      "**Preview**",
      "```",
      preview + (a.content.length > 500 ? "\n…" : ""),
      "```",
    ].join("\n");
  });
  return { text: out.join("\n\n---\n\n") };
}

/* ------------------------------------------------------------------ */
/* Small talk                                                         */
/* ------------------------------------------------------------------ */

const JOKES = [
  "Why do programmers prefer dark mode? Because light attracts bugs.",
  "A SQL query walks into a bar, approaches two tables and asks: “Can I join you?”",
  "There are only 10 kinds of people in the world: those who understand binary, and those who don't.",
  "I told my computer I needed a break. It said: “No problem — I'll go to sleep.”",
  "Why did the developer go broke? Because they used up all their cache.",
];

const identity = (model: string) =>
  `I'm **${model}**, the built-in offline engine: tools (math, conversions, dates, text analysis, code snippets) plus lookups from open sources — but there is no AI model behind it.

For real AI answers, switch to **luoai** or **luoai-sd** in the model menu.`;

const CAPABILITIES = `Here's what I can do on the built-in engine:

- **Answer questions** from open sources — switch to **Search** or **Deep research** for cited answers and reports.
- **Compute things** — math, percentages, unit and currency conversion, dates and time zones, weather.
- **Work with text** — summarize, count, clean up, extract emails/links, translate.
- **Help with code** — snippets for common tasks, code explanations, and fixes for common error messages.
- **Draft** — emails, letters, outlines, poems, brainstorms, posts.
- **Remember** — say “remember that …” and I'll keep it in mind for future chats.

For full AI answers, switch to **luoai** or **luoai-sd** in the model menu.`;

function meta(ctx: Ctx): Reply | null {
  const s = ctx.lower.replace(/[!.,\s]+$/g, "").trim();
  const name = ctx.name ? `, ${ctx.name}` : "";
  if (/^(hi|hello|hey|good (morning|afternoon|evening)|howdy|yo|hiya|greetings)( there)?$/.test(s)) {
    return { text: `Hello${name}! What can I help you with today?` };
  }
  if (/^(thanks?|thank you|thx|ty|cheers|appreciate it|awesome thanks|much appreciated)( so much| a lot| again)?$/.test(s)) {
    return { text: `You're welcome${name}! Let me know if there's anything else.` };
  }
  if (/^(how are you|how's it going|how are things|how is it going)$/.test(s)) {
    return { text: `Doing well, thanks for asking${name}. Ready to help — what's on your mind?` };
  }
  if (/\b(who are you|what are you|what(?:'s| is) your name|are you (chatgpt|gpt|an ai|a bot|a robot)|what model are you|which model)\b/.test(s)) {
    return { text: identity(ctx.model.name) };
  }
  if (/\b(what can you do|how can you help|what are you (good|able) (at|to)|what features|what do you do)\b/.test(s)) {
    return { text: CAPABILITIES };
  }
  if (/\b(tell (?:me )?a joke|make me laugh|say something funny|another joke)\b/.test(s)) {
    return { text: JOKES[ctx.prompt.length % JOKES.length] };
  }
  if (/^(ok|okay|cool|nice|got it|i see|alright|sure|k|great|perfect)$/.test(s)) {
    return { text: "Got it. What would you like to do next?" };
  }
  if (/^(bye|goodbye|see you|see ya|good night|cya)$/.test(s)) {
    return { text: `Goodbye${name}! I'll be here whenever you need me.` };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Follow-ups on the previous answer                                   */
/* ------------------------------------------------------------------ */

async function moreDetail(ctx: Ctx): Promise<Reply> {
  const query = ctx.lastUser ?? ctx.prompt;
  ctx.onStatus("Looking for more detail");
  const sources = await searchSources(query, { limit: 6, signal: ctx.signal }).catch(() => []);
  if (!sources.length) {
    return { text: "I couldn't find more detail in the open sources. Try **Search** or **Deep research** mode, or ask about a specific part." };
  }
  const used = new Set(splitSentences(stripMarkdown(ctx.lastAssistant ?? "")));
  const fresh: Array<{ t: string; s: Source }> = [];
  for (const s of sources) {
    if (!s.snippet) continue;
    for (const sent of splitSentences(s.snippet)) {
      if (sent.length > 50 && !used.has(sent) && !fresh.some((f) => f.t === sent)) fresh.push({ t: sent, s });
    }
  }
  const picked = fresh.slice(0, 5);
  if (!picked.length) {
    return { text: "The sources I can reach don't add much beyond what I've already shared. Try **Deep research** for a fuller report." };
  }
  return {
    text: `**More detail**\n\n${picked.map((p, i) => `${p.t} [${i + 1}](${p.s.url})`).join("\n\n")}`,
    sources: picked.map((p) => p.s),
  };
}

/** Previous answer with a leading bold/heading label removed, as plain text. */
function answerBody(text: string): string {
  const stripped = text.replace(/^\s*(?:\*\*[^*\n]{1,60}\*\*|#{1,6}\s+[^\n]{1,60})\s*\n+/, "");
  return stripMarkdown(stripped);
}

async function followups(ctx: Ctx): Promise<Reply | null> {
  const s = ctx.lower.replace(/[.!?]+$/, "").trim();
  if (s.length > 70 || !ctx.lastAssistant) return null;
  const prev = answerBody(ctx.lastAssistant);

  let m = /^(?:translate(?: (?:it|that|this|the (?:above|text|answer)))?(?: (?:in)?to)?|in)\s+([a-z]+)$/i.exec(s);
  if (m && languageCode(m[1]) && m[1] !== "english") {
    ctx.onStatus(`Translating to ${cap(m[1])}`);
    const out = await translate(prev.slice(0, 1800), languageCode(m[1])!, ctx.signal).catch(() => null);
    if (!out) return { text: "I couldn't reach the translation service. Try again in a moment, or switch to a generative model for translation." };
    return { text: `**Translation (${cap(m[1])})**\n\n${out}` };
  }
  if (/^(?:make (?:it|that|this) )?(?:shorter|brief|more concise|condense(?: it| that| this)?|summar[iy]ze(?: it| that| this)?|tl;?dr|tldr|key points|main points|short version)$/.test(s)) {
    const pts = summarize(prev, 3);
    return { text: `**Shorter version**\n\n${pts.map((p) => `- ${p}`).join("\n")}` };
  }
  if (/^(?:as |in |make (?:it|that) )?(?:bullet points|bullets|a list|list form)$/.test(s)) {
    return { text: summarize(prev, 6).map((p) => `- ${p}`).join("\n") };
  }
  if (/^(?:simplify(?: it| that| this)?|explain (?:it|that|this)? ?(?:more )?simply|eli5|explain like i(?:'m| am) (?:five|5|a child|a kid)|in simple terms|plain english)$/.test(s)) {
    const sents = splitSentences(prev).filter((x) => x.length > 20);
    const simple = [...sents].sort((a, b) => a.length - b.length).slice(0, 3);
    return { text: `**In plain terms**\n\n${simple.join(" ")}\n\nThe short version: ${sents[0] ?? ""}` };
  }
  if (/^(?:more detail|more details|elaborate|expand(?: on (?:it|that|this))?|go deeper|tell me more|explain more|can you elaborate|why)\b/.test(s)) {
    return moreDetail(ctx);
  }
  if (/^(?:repeat|say (?:that|it) again|again|what did you (?:just )?say)$/.test(s)) return { text: prev };
  if (/^(?:continue|go on|keep going|and then|next)$/.test(s)) {
    return { text: "I don't have anything queued up to continue. Tell me which part to expand on, or ask a follow-up question and I'll pick up from there." };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Deterministic tools                                                 */
/* ------------------------------------------------------------------ */

const CURRENCY_HINT =
  /[$€£¥₹₩₽₺]|\b(usd|eur|gbp|jpy|cad|aud|chf|cny|inr|brl|mxn|krw|sek|nok|dkk|nzd|zar|try|rub|hkd|sgd|pln|thb|idr|php|vnd|ngn|ars|clp|cop|ils|aed|sar|egp|pkr|bdt|lkr|uah|czk|huf|ron|bgn|hrk|isk|twd|myr|kwd|qar|npr|kes|ghs|mad|dzd|iqd|jod|omr|dollars?|euros?|pounds?|yen|yuan|rupees?|francs?|pesos?|reais|won|lira|rubles?|rand|ringgit|baht|zloty|shekels?|dirham|riyal)\b/i;

async function tools(ctx: Ctx): Promise<Reply | null> {
  const math = tryMath(ctx.prompt);
  if (math) return { text: math };

  const conv = tryConvert(ctx.prompt);
  if (conv) return { text: conv };

  const lower = ctx.lower;
  if (/\b(weather|temperature|forecast|raining|snowing|how (?:hot|cold|warm) is it)\b/.test(lower)) {
    const m =
      /\b(?:in|for|at)\s+([A-Za-z][A-Za-z\s,'.-]{1,50}?)\s*(?:today|tomorrow|right now|now|this week)?\s*\??$/i.exec(ctx.prompt) ??
      /\b(?:weather|temperature|forecast)\s+([A-Za-z][A-Za-z\s,'.-]{1,50}?)\s*\??$/i.exec(ctx.prompt);
    if (m) {
      const place = m[1].trim();
      ctx.onStatus(`Checking the weather in ${place}`);
      const w = await getWeather(place, ctx.signal).catch(() => null);
      if (w) return { text: w.text, sources: [w.source] };
      return { text: `I couldn't find a place called “${place}”. Try a city name, for example “weather in Tokyo”.` };
    }
  }

  if (CURRENCY_HINT.test(lower) && /\b(convert|exchange|how much|in|to|into)\b/.test(lower)) {
    const c = await tryCurrency(ctx.prompt, ctx.signal).catch(() => null);
    if (c) return { text: c.text, sources: [c.source] };
  }

  const dt = tryDateTime(ctx.prompt, ctx.timezone);
  if (dt) return { text: dt };
  return null;
}

/* ------------------------------------------------------------------ */
/* Text operations                                                     */
/* ------------------------------------------------------------------ */

function textOps(ctx: Ctx): Reply | null {
  const s = ctx.lower;
  const target = ctx.subject ?? (ctx.attachedText || ctx.lastUser);
  const hasText = !!target && target.trim().length > 0;

  if (/\b(word count|count (?:the )?words|how many words|character count|count (?:the )?characters|how many characters|how many lines|count (?:the )?lines|how many sentences|count (?:the )?sentences)\b/.test(s)) {
    if (!hasText) return { text: "Send me the text — paste it after a colon, or attach a file — and I'll count it." };
    return { text: `**Text stats**\n\n${textStats(target)}` };
  }

  const transforms: Array<[RegExp, TransformKind, string]> = [
    [/\b(upper ?case|capital letters|all caps)\b/, "upper", "uppercase"],
    [/\b(lower ?case|small letters)\b/, "lower", "lowercase"],
    [/\b(title case|capitalize (?:each|every) word)\b/, "title", "title case"],
    [/\b(reverse|backwards)\b/, "reverse", "reversed"],
    [/\b(sort (?:these|the|these lines|the lines|alphabetically)|alphabetical)\b/, "sort", "sorted"],
    [/\b(remove duplicates|dedupe|de-duplicate|unique lines|distinct lines)\b/, "unique", "duplicates removed"],
    [/\b(trim (?:whitespace|spaces)|remove (?:extra )?spaces)\b/, "trim", "trimmed"],
    [/\b(remove empty lines|delete empty lines|blank lines)\b/, "noEmpty", "empty lines removed"],
    [/\bsnake ?case\b/, "snake", "snake_case"],
    [/\bcamel ?case\b/, "camel", "camelCase"],
    [/\bkebab ?case\b/, "kebab", "kebab-case"],
    [/\b(slug|url[- ]friendly)\b/, "slug", "slug"],
  ];
  for (const [re, kind, label] of transforms) {
    if (!re.test(s)) continue;
    if (!hasText) return { text: `Paste the text you'd like converted to ${label} — after a colon works well.` };
    const out = transform(kind, target);
    return { text: `**${cap(label)}**\n\n${out.length > 3000 ? out.slice(0, 3000) + "\n…" : out}` };
  }

  if (/\b(extract|find all|list all|pull out)\b/.test(s)) {
    const extracts: Array<[RegExp, ExtractKind, string]> = [
      [/\be-?mails?\b/, "emails", "Email addresses"],
      [/\b(urls?|links?|websites?)\b/, "urls", "URLs"],
      [/\bnumbers?\b/, "numbers", "Numbers"],
      [/\bhashtags?\b/, "hashtags", "Hashtags"],
      [/\b(mentions?|usernames?)\b/, "mentions", "Mentions"],
    ];
    for (const [re, kind, label] of extracts) {
      if (!re.test(s)) continue;
      if (!hasText) return { text: `Paste the text and I'll pull out the ${label.toLowerCase()}.` };
      const items = extractItems(kind, target);
      return {
        text: items.length ? `**${label} (${items.length})**\n\n${items.slice(0, 200).map((i) => `- \`${i}\``).join("\n")}` : `I didn't find any ${label.toLowerCase()} in that text.`,
      };
    }
  }

  if (/\bpalindrome\b/.test(s) && hasText) {
    const yes = isPalindrome(target);
    return { text: yes ? `Yes — “${target.slice(0, 80)}” reads the same backwards (ignoring case and punctuation).` : `No — “${target.slice(0, 80)}” isn't a palindrome.` };
  }

  if (/\b(word frequency|most common words?|frequent words?|word cloud)\b/.test(s) && hasText) {
    const freq = wordFrequency(target, 12);
    if (!freq.length) return { text: "I couldn't find any words to count in that text." };
    return { text: `**Most common words**\n\n| Word | Count |\n| --- | --- |\n${freq.map(([w, n]) => `| ${w} | ${n} |`).join("\n")}` };
  }

  if (ctx.subject && /\b(summar[iy]ze|tl;?dr|key points|main points|condense|shorten)\b/.test(s)) {
    const n = /\bone\b/.test(s) ? 1 : /\btwo\b/.test(s) ? 2 : /\bthree\b/.test(s) ? 3 : /\bfive\b/.test(s) ? 5 : 4;
    const points = summarize(ctx.subject, n, ctx.prompt);
    if (points.length) return { text: `**Summary**\n\n${points.map((p) => `- ${p}`).join("\n")}` };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Code                                                                */
/* ------------------------------------------------------------------ */

function looksLikeCode(text: string): boolean {
  return (
    text.split("\n").length >= 2 &&
    /[;{}()=<>]|^\s*(def|function|const|let|var|class|import|SELECT|FROM|#include|public|fn|func)\b/m.test(text)
  );
}

function code(ctx: Ctx): Reply | null {
  const s = ctx.lower;
  const fenced = /```(?:\w+)?\n?([\s\S]*?)```/.exec(ctx.prompt)?.[1]?.trim();
  const codeText = fenced ?? (ctx.subject && looksLikeCode(ctx.subject) ? ctx.subject : null) ?? (ctx.attachedText && looksLikeCode(ctx.attachedText) ? ctx.attachedText : null);
  const isGenerate = /\b(write|create|generate|make|build|implement|show me|give me)\b/.test(s);
  const lang = detectLanguage(ctx.prompt);
  const codeish =
    lang !== null ||
    /\b(code|function|script|program|snippet|query|regex|component|class|method|algorithm|sql|api|bash|command|git|docker|div|css|html|bug|debug)\b/.test(s);
  const errorish =
    /\b\w*errors?\b|\bexception\b|\btraceback\b|stack trace|\bfailed\b|\bfailing\b|doesn't work|does not work|not working|\bbroken\b|\bbug\b|\bcrash\w*\b|undefined is not|cannot find|can't\b/.test(s);

  if (codeText && /\b(explain|describe|walk me through|what does (?:this|the following)|understand|analy[sz]e|review|read)\b/.test(s)) {
    return { text: explainCode(codeText) };
  }

  if (errorish && !isGenerate) {
    const d = debugError(ctx.prompt);
    if (d) return { text: d.body + (codeText ? `\n\n---\n\n${explainCode(codeText)}` : "") };
    if (/\b\w*errors?\b|\bexception\b|\btraceback\b|stack trace|\bdebug\b|\bfix\b/.test(s)) {
      return { text: GENERIC_TRIAGE + (codeText ? `\n\n---\n\n${explainCode(codeText)}` : "") };
    }
  }

  if (codeish && (isGenerate || /\b(code|function|script|program|snippet|query|regex|component|class|method|algorithm)\b/.test(s))) {
    const snip = findSnippet(ctx.prompt);
    if (snip) {
      return {
        text: `Here's a ${snip.lang} example for **${snip.title}**:\n\n\`\`\`${snip.lang}\n${snip.code}\n\`\`\`${snip.note ? `\n\n${snip.note}` : ""}`,
      };
    }
    if (isGenerate && lang) {
      return {
        text: `I don't have a ready-made ${lang} snippet for that exact task. Here's the shape I'd start from:\n\n\`\`\`${lang}\n${scaffold(lang)}\n\`\`\`\n\nThe built-in engine has a limited snippet library. For a complete, tailored implementation, switch to **luoai** in the model menu.`,
      };
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Writing                                                             */
/* ------------------------------------------------------------------ */

async function writing(ctx: Ctx): Promise<Reply | null> {
  const kind = detectWriting(ctx.prompt);
  if (!kind) return null;
  let evidence: string[] = [];
  let sources: Source[] | undefined;
  if ((kind === "essay" || kind === "blog" || kind === "brainstorm") && ctx.autoSearch) {
    ctx.onStatus("Looking up background");
    sources = await searchSources(topicOf(ctx.prompt), { limit: 5, signal: ctx.signal }).catch(() => []);
    evidence = sources
      .map((s) => s.snippet)
      .filter((x): x is string => !!x && x.length > 50)
      .map((x) => summarize(x, 1)[0] ?? x)
      .slice(0, 5);
  }
  return { text: write(kind, ctx.prompt, { name: ctx.name, evidence }), sources };
}

/* ------------------------------------------------------------------ */
/* Source-grounded answers                                             */
/* ------------------------------------------------------------------ */

const FACTUAL_START =
  /^(who|what|when|where|why|how|which|is|are|was|were|do|does|did|can|could|will|would|should|has|have|had|if)\b|^(誰|什麼|哪|何時|為什麼|怎麼|如何|多少|是不是|有沒有|請問)/i;
const FACTUAL_HINT =
  /\b(tell me about|explain|describe|define|meaning of|history of|overview of|summary of|compare|difference between|differences between|vs\.?|versus|pros and cons|advantages|disadvantages|benefits|drawbacks|examples of|uses of|types of|list of|latest|news about|capital of|population of|who is|who was|what is|when did|where is|why (?:is|do|does|did)|how (?:do|does|did|can|to|much|many))\b|首都|人口|面積|創辦|發明|歷史|意思|定義|比較|差別|差異|優點|缺點|好處|壞處|最新|新聞|介紹|說明/i;

function looksFactual(s: string): boolean {
  const t = s.trim();
  return /[?？]\s*$/.test(t) || FACTUAL_START.test(t) || FACTUAL_HINT.test(t);
}

async function compareAnswer(ctx: Ctx, a: string, b: string): Promise<Reply | null> {
  ctx.onStatus(`Comparing ${a} and ${b}`);
  const [sa, sb] = await Promise.all([
    wikipediaSummary(a, ctx.signal).catch(() => null),
    wikipediaSummary(b, ctx.signal).catch(() => null),
  ]);
  if (!sa || !sb) return null;
  const cell = (t: string) => t.replace(/\|/g, "\\|");
  const one = (t: string) => cell(summarize(t, 2).join(" "));
  const sources: Source[] = [
    { title: sa.title, url: sa.url, domain: "en.wikipedia.org", kind: "wiki" },
    { title: sb.title, url: sb.url, domain: "en.wikipedia.org", kind: "wiki" },
  ];
  const text = [
    `Here's a side-by-side of **${sa.title}** and **${sb.title}**:`,
    "",
    `| | ${sa.title} | ${sb.title} |`,
    "| --- | --- | --- |",
    `| **In short** | ${one(sa.extract)} [1](${sa.url}) | ${one(sb.extract)} [2](${sb.url}) |`,
    `| **Type** | ${cell(sa.description ?? "—")} | ${cell(sb.description ?? "—")} |`,
    "",
    "Want me to compare them on a specific dimension — performance, learning curve, use cases, or ecosystem?",
  ].join("\n");
  return { text, sources };
}

async function factual(ctx: Ctx): Promise<Reply | null> {
  const s = ctx.prompt.trim();
  if (!ctx.autoSearch) return null;
  if (ctx.mode !== "search" && !looksFactual(s)) return null;

  ctx.onStatus(ctx.mode === "search" ? "Searching the web" : "Looking it up");

  const pair = comparePair(s);
  if (pair) {
    const r = await compareAnswer(ctx, pair[0], pair[1]);
    if (r) return r;
  }

  let fact = await tryFact(s, ctx.signal).catch(() => null);
  if (!fact) fact = await factFromWikipedia(s, ctx.signal).catch(() => null);
  const found = await searchSources(s, { limit: ctx.mode === "search" ? 8 : 5, signal: ctx.signal }).catch(() => []);
  const sources: Source[] = [];
  const add = (x: Source) => {
    if (!sources.some((y) => y.url === x.url)) sources.push(x);
  };
  if (fact) add({ title: fact.subject, url: fact.url, domain: "en.wikipedia.org", kind: "wiki" });
  found.forEach(add);
  if (!sources.length) return null;

  const cite = (i: number) => (i >= 0 ? ` [${i + 1}](${sources[i].url})` : "");

  // Resolve the question's subject to its main article ("photosynthesis" → "Photosynthesis")
  // with one Wikipedia request that also returns the article intro.
  const topic = cleanQuery(s);
  const rich = topic.split(/\s+/).length <= 4 ? await wikipediaSearchRich(topic, 6, ctx.signal).catch(() => []) : [];
  const entity = rich.length ? pickEntity(rich, topic) : null;
  const entityHit = entity ? rich.find((r) => r.title === entity) : undefined;
  if (entityHit && !sources.some((x) => x.url === entityHit.url)) {
    sources.unshift({ title: entityHit.title, url: entityHit.url, domain: entityHit.domain, snippet: entityHit.snippet, kind: "wiki" });
  }
  const wiki = entityHit ? sources.find((x) => x.url === entityHit.url) : sources.find((x) => x.kind === "wiki");
  const docIdx = wiki ? sources.indexOf(wiki) : -1;
  const useDoc = !fact || fact.fromWikipedia === true || (!!wiki && wiki.title.toLowerCase() === fact.subject.toLowerCase());
  let doc = "";
  if (wiki && useDoc) doc = entityHit?.extract || wiki.snippet || "";
  if (!doc && !fact) doc = sources.find((x) => x.kind === "wiki" && x.snippet)?.snippet ?? sources[0]?.snippet ?? "";

  const parts: string[] = [];
  if (fact) parts.push(`${fact.sentence}${cite(sources.findIndex((x) => x.url === fact.url))}`);
  const sents = summarize(doc, fact ? (ctx.concise ? 1 : 2) : ctx.concise ? 2 : 4, s).filter((x) => !fact || !fact.sentence.includes(x));
  if (sents.length) parts.push(`${sents.join(" ")}${cite(docIdx)}`);

  if (!ctx.concise && parts.join(" ").length < 420) {
    const extra = sources.filter((x, i) => i !== docIdx && x.snippet && x.snippet.length > 70 && x.kind !== "wiki").slice(0, 2);
    for (const x of extra) {
      const t = summarize(x.snippet!, 1, s)[0];
      if (t && !parts.join(" ").includes(t)) parts.push(`${t}${cite(sources.indexOf(x))}`);
    }
  }

  if (!parts.length) {
    parts.push(
      `I found sources on **${cleanQuery(s)}**, but none gave a direct answer. The closest matches are below — try **Deep research** for a fuller report.`
    );
  }
  return { text: parts.join("\n\n"), sources };
}

/* ------------------------------------------------------------------ */
/* Fallback                                                            */
/* ------------------------------------------------------------------ */

const HELP = `I'm not sure how best to help with that. I'm running on the built-in engine, so I do best with:

- **Questions** — who / what / when / why / how (I'll look it up in open sources)
- **Quick tools** — math, unit and currency conversion, dates, weather, word counts, text cleanup
- **Code** — snippets, explanations, and common error messages
- **Writing** — emails, letters, outlines, poems, brainstorming

Try rephrasing, or switch to **Search** / **Deep research** for source-backed answers. For full AI answers, switch to **luoai** in the model menu.`;

async function fallback(ctx: Ctx, learned: string[] = []): Promise<Reply> {
  if (learned.length) {
    const name = learned.find((f) => f.startsWith("Name:"))?.slice(5).trim();
    return {
      text: `${name ? `Nice to meet you, ${name}! ` : "Got it — "}I'll remember:\n\n${learned.map((f) => `- ${f}`).join("\n")}\n\nWhat would you like to work on?`,
    };
  }
  const q = cleanQuery(ctx.prompt);
  if (ctx.autoSearch && (terms(q).length >= 2 || /[\u3400-\u9fff]{2,}/.test(q))) {
    ctx.onStatus("Searching the web");
    const sources = await searchSources(ctx.prompt, { limit: 6, signal: ctx.signal }).catch(() => []);
    if (sources.length) {
      const top = sources[0];
      const doc =
        top.kind === "wiki"
          ? (await wikipediaSummary(top.title, ctx.signal).catch(() => null))?.extract ?? top.snippet ?? ""
          : top.snippet ?? "";
      const sents = summarize(doc, 3, ctx.prompt);
      if (sents.length) {
        const second = sources.find((x) => x !== top && x.snippet && x.snippet.length > 70);
        const secondText = second ? summarize(second.snippet!, 1, ctx.prompt)[0] ?? "" : "";
        const showSecond = !!second && !!secondText && !sents.join(" ").includes(secondText);
        const text = [
          `Here's what I found on **${q}**:`,
          "",
          `${sents.join(" ")} [1](${top.url})`,
          ...(showSecond ? ["", `${secondText} [2](${second!.url})`] : []),
        ].join("\n");
        return { text, sources: second ? [top, second] : [top] };
      }
    }
  }
  if (!(await isOnline(ctx.signal))) {
    return {
      text: "I couldn't reach the web sources just now — the lookup service may be rate-limiting this server. Try again in a few seconds, or ask me something the built-in tools can handle (math, conversions, dates, text, code, writing).",
    };
  }
  return { text: HELP };
}
