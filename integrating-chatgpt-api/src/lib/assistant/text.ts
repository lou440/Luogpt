/** Text utilities used by the built-in engine. */

const STOP = new Set([
  "the", "a", "an", "of", "in", "on", "for", "to", "is", "are", "was", "were", "what", "who", "how", "why", "when",
  "where", "which", "does", "do", "did", "can", "about", "tell", "me", "explain", "with", "and", "or", "from", "by",
  "as", "at", "its", "it", "this", "that", "be", "been", "being", "has", "have", "had", "will", "would", "should",
  "could", "please", "give", "show", "you", "your", "i", "my", "we", "our", "they", "their", "there", "also", "more",
  "most", "some", "such", "than", "then", "into", "out", "up", "down", "over", "under", "between", "during",
]);

export function terms(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w));
}

export function stripHtml(s: string): string {
  return s
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

const ABBR = /\b(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|e\.g|i\.e|fig|no|vol|approx|inc|ltd|co|u\.s|u\.k)\.$/i;

export function splitSentences(text: string): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const parts = clean.split(/(?<=[.!?])\s+(?=[A-Z"“‘(\d])/);
  const out: string[] = [];
  for (const p of parts) {
    if (out.length && ABBR.test(out[out.length - 1])) out[out.length - 1] += " " + p;
    else out.push(p);
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

/** Extractive summary: picks the most informative sentences, in original order. */
export function summarize(text: string, count: number, query?: string): string[] {
  const sents = splitSentences(text).filter((s) => s.length >= 25);
  if (sents.length <= count) return sents;
  const qTerms = query ? terms(query) : [];
  const freq = new Map<string, number>();
  for (const s of sents) for (const w of terms(s)) freq.set(w, (freq.get(w) ?? 0) + 1);
  const scored = sents.map((s, i) => {
    const ws = terms(s);
    let score = 0;
    for (const w of ws) score += Math.min(freq.get(w) ?? 0, 6) / (1 + Math.log(ws.length + 1));
    score /= Math.sqrt(ws.length + 4);
    if (qTerms.length) {
      const hits = ws.filter((w) => qTerms.includes(w)).length;
      score += hits * 1.5;
      if (!hits) score -= 1;
    }
    if (i === 0) score += 2;
    else if (i < 3) score += 0.5;
    if (s.length > 350) score -= 1;
    return { s, i, score };
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .sort((a, b) => a.i - b.i)
    .map((c) => c.s);
}

export function words(text: string): string[] {
  return text.trim() ? text.trim().split(/\s+/) : [];
}

export function textStats(text: string): string {
  const w = words(text);
  const sentences = splitSentences(text).length || (text.trim() ? 1 : 0);
  const paragraphs = text.trim() ? text.trim().split(/\n\s*\n/).length : 0;
  const lines = text.split("\n").length;
  const chars = [...text].length;
  const noSpace = [...text.replace(/\s/g, "")].length;
  const reading = Math.max(1, Math.round(w.length / 225));
  return [
    `- **Words:** ${w.length.toLocaleString("en-US")}`,
    `- **Characters:** ${chars.toLocaleString("en-US")} (${noSpace.toLocaleString("en-US")} without spaces)`,
    `- **Sentences:** ${sentences.toLocaleString("en-US")}`,
    `- **Paragraphs:** ${paragraphs.toLocaleString("en-US")} · **Lines:** ${lines.toLocaleString("en-US")}`,
    `- **Reading time:** ~${reading} min`,
  ].join("\n");
}

export type TransformKind =
  | "upper"
  | "lower"
  | "title"
  | "reverse"
  | "sort"
  | "unique"
  | "trim"
  | "noEmpty"
  | "snake"
  | "camel"
  | "kebab"
  | "slug";

export function transform(kind: TransformKind, text: string): string {
  const lines = text.split("\n");
  switch (kind) {
    case "upper":
      return text.toUpperCase();
    case "lower":
      return text.toLowerCase();
    case "title":
      return text.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
    case "reverse":
      return [...text].reverse().join("");
    case "sort":
      return [...lines].sort((a, b) => a.localeCompare(b)).join("\n");
    case "unique": {
      const seen = new Set<string>();
      return lines.filter((l) => (seen.has(l) ? false : (seen.add(l), true))).join("\n");
    }
    case "trim":
      return lines.map((l) => l.trim()).join("\n");
    case "noEmpty":
      return lines.filter((l) => l.trim()).join("\n");
    case "snake":
      return text
        .trim()
        .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
        .replace(/[\s-]+/g, "_")
        .toLowerCase();
    case "camel":
      return text
        .trim()
        .toLowerCase()
        .replace(/[\s_-]+(.)/g, (_, c: string) => c.toUpperCase());
    case "kebab":
      return text
        .trim()
        .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
        .replace(/[\s_]+/g, "-")
        .toLowerCase();
    case "slug":
      return text
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
  }
}

export type ExtractKind = "emails" | "urls" | "numbers" | "hashtags" | "mentions";

const EXTRACT_RE: Record<ExtractKind, RegExp> = {
  emails: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  urls: /https?:\/\/[^\s<>"')\]]+/g,
  numbers: /-?\d[\d,]*(?:\.\d+)?/g,
  hashtags: /#[\p{L}\p{N}_]+/gu,
  mentions: /@[\p{L}\p{N}_]+/gu,
};

export function extractItems(kind: ExtractKind, text: string): string[] {
  const m = text.match(EXTRACT_RE[kind]) ?? [];
  return [...new Set(m.map((s) => s.replace(/[.,;:!?]+$/, "")))];
}

export function isPalindrome(text: string): boolean {
  const clean = text.toLowerCase().replace(/[^a-z0-9]/g, "");
  return clean.length > 0 && clean === [...clean].reverse().join("");
}

export function wordFrequency(text: string, top = 10): Array<[string, number]> {
  const freq = new Map<string, number>();
  for (const w of terms(text)) freq.set(w, (freq.get(w) ?? 0) + 1);
  return [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, top);
}

/** Removes conversational scaffolding so a question works as a search query. */
export function cleanQuery(q: string): string {
  const cleaned = q
    .replace(/```[\s\S]*?```/g, " ")
    .replace(
      /^(?:hey|hi|hello|ok|okay|so|please|can you|could you|would you|will you|i want to know|i need to know|i'd like to know|tell me about|tell me|explain to me|explain|describe|compare|contrast|what(?:'s| is| are)|who(?:'s| is| are)|where(?:'s| is)|when(?:'s| is| did| was| were)|why (?:is|are|do|does|did)|how (?:do|does|did|can|to)|search (?:the web )?for|search|find (?:me )?(?:information )?(?:about|on)|look up|research)\s+/i,
      ""
    )
    .replace(/[?!.]+\s*$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
  return cleaned || q.trim().slice(0, 220);
}

/** Pulls the text a text-processing request refers to (after a colon, in quotes, or in a code fence). */
export function subjectText(prompt: string): string | null {
  const fence = /```(?:\w+)?\n?([\s\S]*?)```/.exec(prompt);
  if (fence && fence[1].trim()) return fence[1].trim();
  const quoted = /"([^"]{20,})"|“([^”]{20,})”/.exec(prompt);
  if (quoted) return (quoted[1] || quoted[2]).trim();
  const colon = /(?:following|this|text|passage|paragraph|content|string|sentence|words?|lines?)\s*:\s*([\s\S]+)$/i.exec(prompt);
  if (colon && colon[1].trim()) return colon[1].trim();
  const after = /:\s*([\s\S]{12,})$/.exec(prompt);
  if (after) return after[1].trim();
  return null;
}
