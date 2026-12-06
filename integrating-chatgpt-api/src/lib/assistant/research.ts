/** Deep research for the built-in engine: plan → search → read → synthesize. */
import type { Source } from "@/lib/types";
import { streamText } from "./stream";
import { cleanQuery, splitSentences, terms } from "./text";
import type { EngineInput } from "./types";
import { readSource, searchSources, wikipediaSearchRich } from "./web";

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export interface ResearchStep {
  label: string;
  query: string;
  /** When set, only sentences from sources about this entity are used for the section. */
  entity?: string;
}

export function cleanEntity(x: string): string {
  return x
    .replace(/^(?:the|a|an)\s+/i, "")
    .replace(/^(?:what(?:'s| is| are)|who(?:'s| is)|explain|compare|tell me about|describe)\s+/i, "")
    .replace(/[?.!]+$/, "")
    .trim();
}

export function comparePair(s: string): [string, string] | null {
  const patterns = [
    /\bdifference(?:s)? between\s+(.+?)\s+and\s+(.+?)\s*\??$/i,
    /\bcompare\s+(.+?)\s+(?:and|with|to)\s+(.+?)\s*\??$/i,
    /\b(.+?)\s+(?:vs\.?|versus)\s+(.+?)\s*\??$/i,
  ];
  for (const re of patterns) {
    const m = re.exec(s);
    if (!m) continue;
    const a = cleanEntity(m[1]);
    const b = cleanEntity(m[2]);
    if (a && b && a.length < 60 && b.length < 60) return [a, b];
  }
  return null;
}

/** Picks the article that best matches a name ("python" → "Python (programming language)"). */
export function pickEntity(hits: Array<{ title: string }>, name: string): string | null {
  const n = name.toLowerCase();
  const paren = hits.find((h) => h.title.toLowerCase().startsWith(`${n} (`) && !/disambiguation/i.test(h.title));
  const exact = hits.find((h) => h.title.toLowerCase() === n);
  const suffix = hits.find((h) => {
    const t = h.title;
    return t.length > name.length && t.toLowerCase().startsWith(`${n} `) && /^[A-Z]/.test(t.slice(name.length).trimStart());
  });
  const contains = hits.find((h) => h.title.toLowerCase().includes(n));
  const pick = n.includes(" ") ? exact ?? paren ?? suffix : paren ?? exact ?? suffix;
  return pick?.title ?? contains?.title ?? null;
}

/** Maps an ambiguous name to its main article title using a single Wikipedia request. */
export async function resolveEntity(name: string, signal?: AbortSignal): Promise<string> {
  if (!name || name.split(/\s+/).length > 4) return name;
  try {
    return pickEntity(await wikipediaSearchRich(name, 6, signal), name) ?? name;
  } catch {
    return name;
  }
}

export async function planQueries(question: string, signal?: AbortSignal): Promise<ResearchStep[]> {
  const topic = cleanQuery(question);
  const pair = comparePair(question);
  if (pair) {
    const [a, b] = await Promise.all([resolveEntity(pair[0], signal), resolveEntity(pair[1], signal)]);
    return [
      { label: `${cap(a)} — overview`, query: a, entity: a },
      { label: `${cap(b)} — overview`, query: b, entity: b },
      { label: "Key differences", query: `${a} ${b} comparison`, entity: "comparison" },
      { label: `${cap(a)} — strengths and use cases`, query: `${a} advantages use cases`, entity: a },
      { label: `${cap(b)} — strengths and use cases`, query: `${b} advantages use cases`, entity: b },
    ];
  }
  const entity = await resolveEntity(topic, signal);
  return [
    { label: "Overview", query: entity, entity },
    { label: "How it works", query: `${entity} how it works`, entity },
    { label: "Applications and examples", query: `${entity} applications examples`, entity },
    { label: "Challenges and limitations", query: `${entity} challenges limitations`, entity },
    { label: "History and background", query: `${entity} history`, entity },
    { label: "Recent developments", query: `${entity} latest` },
  ];
}

interface Doc {
  s: Source;
  text: string;
}

const JUNK =
  /\b(may refer to|disambiguation|wiktionary|this article|for other uses|redirected from|retrieved from|points ·|comments on hacker news)\b|==/i;
const PROSE = /\b(is|are|was|were|has|have|had|can|may|the|of|in|to|for|and|or|with|that|which|as|by|from|at|on|its|it)\b/i;
const GOOD_START = /^[A-Z0-9"“‘]/;

function makePicker(docs: Doc[]) {
  const pool: Array<{ text: string; s: Source }> = [];
  for (const d of docs) {
    for (const sent of splitSentences(d.text)) {
      if (sent.length < 60 || sent.length > 420) continue;
      if (!GOOD_START.test(sent) || JUNK.test(sent) || !PROSE.test(sent) || sent.includes(" – ")) continue;
      pool.push({ text: sent, s: d.s });
    }
  }
  const used = new Set<string>();

  const pick = (query: string, n: number, entity?: string, exact = false) => {
    const qTerms = new Set(terms(query));
    const lower = entity?.toLowerCase();
    const scoped = lower
      ? pool.filter((p) => (exact ? p.s.title.toLowerCase() === lower : p.s.title.toLowerCase().includes(lower)))
      : pool;
    const candidates = scoped.length ? scoped : pool;
    const scored = candidates
      .filter((p) => !used.has(p.text))
      .map((p, i) => ({
        p,
        i,
        score: terms(p.text).filter((w) => qTerms.has(w)).length + (p.s.kind === "wiki" ? 0.5 : 0) + (i === 0 ? 0.5 : 0),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.i - b.i)
      .slice(0, n);
    const out = scored.map((x) => x.p);
    for (const p of out) used.add(p.text);
    return out;
  };

  const mark = (text: string) => used.add(text);
  return { pick, mark };
}

function composeReport(question: string, plan: ResearchStep[], docs: Doc[], sources: Source[]): string {
  const idx = new Map(sources.map((s, i) => [s.url, i + 1]));
  const cite = (s: Source) => ` [${idx.get(s.url) ?? "?"}](${s.url})`;
  const topic = cleanQuery(question);
  const { pick, mark } = makePicker(docs);
  const mainDoc = (entity?: string) =>
    entity ? docs.find((d) => d.s.title.toLowerCase() === entity.toLowerCase()) : undefined;
  const isCompare = plan.length === 5 && !!plan[0].entity && !!plan[1].entity;
  const title = isCompare ? `${plan[0].entity} vs ${plan[1].entity}` : cap(topic);

  const out: string[] = [`# Research report: ${title}`, ""];

  if (isCompare) {
    const a = plan[0].entity!;
    const b = plan[1].entity!;
    const da = mainDoc(a);
    const db = mainDoc(b);
    if (da && db) {
      const cell = (t: string) => t.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
      const first = (d: Doc) => {
        const s = splitSentences(d.text)[0] ?? "";
        mark(s);
        return cell(s).slice(0, 260);
      };
      const name = "([A-Z][\\w.'-]+(?:\\s+(?:van|von|de|del|da|di|la|le)\\s+[A-Z][\\w.'-]+|\\s+[A-Z][\\w.'-]+){0,3})";
      const creator = (d: Doc) => {
        const by = new RegExp(`\\b(?:[Cc]reated|[Dd]eveloped|[Dd]esigned|[Ww]ritten|[Aa]uthored|[Ss]tarted|[Ii]nvented)\\s+by\\s+${name}`).exec(d.text);
        const did = new RegExp(`${name}\\s+(?:began working on|created|designed|developed|started|wrote|authored|invented)\\b`).exec(d.text);
        const pick = by && did ? (by.index <= did.index ? by : did) : by ?? did;
        return cell(pick?.[1] ?? "—");
      };
      // Only report a release year when the article states it explicitly ("first released in 1991").
      const year = (d: Doc) => /first released\s+(?:in|on)\s+\w*\s*(19\d{2}|20\d{2})/i.exec(d.text)?.[1] ?? "";
      const ya = year(da);
      const yb = year(db);
      out.push(
        `| | ${a} | ${b} |`,
        "| --- | --- | --- |",
        `| **What it is** | ${first(da)}${cite(da.s)} | ${first(db)}${cite(db.s)} |`,
        `| **Created by** | ${creator(da)} | ${creator(db)} |`,
        ...(ya && yb ? [`| **First released** | ${ya} | ${yb} |`] : []),
        ""
      );
    }
  }

  const exec = isCompare
    ? [...pick(plan[0].entity!, 2, plan[0].entity, true), ...pick(plan[1].entity!, 2, plan[1].entity, true)]
    : pick(topic, 4, plan[0].entity, true);
  const key = pick(topic, 5);

  out.push("## Executive summary");
  out.push(
    exec.length
      ? exec.map((p) => p.text + cite(p.s)).join(" ")
      : "The sources I could read didn't contain a usable summary — see the sections below."
  );
  out.push("", "## Key findings");
  if (key.length) out.push(...key.map((p) => `- ${p.text}${cite(p.s)}`));
  else out.push("- No additional findings could be extracted.");
  out.push("");

  for (const step of plan) {
    const picks = pick(step.query, 3, step.entity);
    if (!picks.length) continue;
    out.push(`## ${step.label}`, picks.map((p) => p.text + cite(p.s)).join(" "), "");
  }

  const domains = [...new Set(sources.map((s) => s.domain))].slice(0, 6).join(", ");
  out.push(
    "## Notes",
    `Compiled by the built-in engine from ${sources.length} open sources (${domains}). This is an extractive synthesis — follow the citations to verify anything critical.`
  );
  return out.join("\n");
}

export async function* researchBuiltin(input: EngineInput): AsyncGenerator<string> {
  const { signal, onStatus, onSources } = input;
  const question = input.prompt.trim();

  onStatus("Planning research");
  const plan = await planQueries(question, signal);
  if (signal.aborted) return;

  onStatus(`Searching ${plan.length} angles`);
  const batches = await Promise.all(
    plan.map((p) => searchSources(p.query, { limit: 5, signal, broad: true }).catch(() => []))
  );
  const seen = new Set<string>();
  const all: Source[] = [];
  for (const batch of batches) {
    for (const s of batch) {
      const key = s.url.replace(/[#?].*$/, "");
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(s);
    }
  }
  // Make sure each plan entity's main article is included before trimming.
  const sources = all
    .sort((x, y) => {
      const main = (s: Source) => plan.some((p) => p.entity && p.entity.toLowerCase() === s.title.toLowerCase());
      return Number(main(y)) - Number(main(x));
    })
    .slice(0, 14);
  if (signal.aborted) return;
  onSources(sources);

  if (!sources.length) {
    yield* streamText(
      "I couldn't reach any sources for this topic. Check the server's internet connection, or try different wording.",
      10,
      signal
    );
    return;
  }

  onStatus(`Reading ${Math.min(sources.length, 8)} sources`);
  const docs: Doc[] = await Promise.all(
    sources.slice(0, 8).map(async (s) => ({ s, text: await readSource(s, signal).catch(() => s.snippet ?? "") }))
  );
  if (signal.aborted) return;

  onStatus("Writing the report");
  yield* streamText(composeReport(question, plan, docs, sources), 10, signal);
}
