/**
 * Open, keyless data sources for the built-in engine: Wikipedia, DuckDuckGo
 * Instant Answer, Stack Overflow, Hacker News, arXiv, Wikidata, Open-Meteo,
 * ExchangeRate-API and MyMemory. Every call is best-effort and cached.
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { Source } from "@/lib/types";
import { domainOf } from "@/lib/utils";
import { cleanQuery, splitSentences, stripHtml, terms } from "./text";

const UA = "TrailChat/1.0 (self-hosted chat assistant)";
const cache = new Map<string, { t: number; v: unknown }>();

async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return hit.v as T;
  const v = await fn();
  if (cache.size > 400) cache.clear();
  cache.set(key, { t: Date.now(), v });
  return v;
}

async function fetchOnce(url: string, timeoutMs: number, signal?: AbortSignal): Promise<Response> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const combined = signal ? AbortSignal.any([ctrl.signal, signal]) : ctrl.signal;
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA, Accept: "application/json, text/plain, */*" },
        signal: combined,
        cache: "no-store",
      });
      // Wikimedia rate-limits shared IPs; back off and retry a couple of times.
      if (res.status === 429 && attempt < 2) {
        const wait = Math.min((Number(res.headers.get("retry-after") ?? "1") || 1) * (attempt + 1), 3);
        await new Promise((r) => setTimeout(r, wait * 1000));
        continue;
      }
      return res;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("HTTP 429");
}

/**
 * Outgoing requests are spaced out (and serialized) so bursts of parallel
 * lookups don't trip Wikimedia's rate limiter on shared IPs.
 */
let queue: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;

function get(url: string, timeoutMs = 7000, signal?: AbortSignal): Promise<Response> {
  const run = queue.then(async () => {
    const wait = lastRequestAt + 250 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRequestAt = Date.now();
    return fetchOnce(url, timeoutMs, signal);
  });
  queue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

async function getJson<T>(url: string, timeoutMs = 7000, signal?: AbortSignal): Promise<T> {
  const r = await get(url, timeoutMs, signal);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as T;
}

async function getText(url: string, timeoutMs = 7000, signal?: AbortSignal): Promise<string> {
  const r = await get(url, timeoutMs, signal);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return await r.text();
}

/* ------------------------------------------------------------------ */
/* Visiting web pages (SSRF-safe) and general web search               */
/* ------------------------------------------------------------------ */

const BROWSER_UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

function isPrivateIp(ip: string): boolean {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
}

async function assertPublicUrl(url: URL): Promise<void> {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only http(s) pages can be visited");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new Error("That address isn't publicly reachable");
}

function decodeEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function htmlToText(html: string, maxChars: number): string {
  let s = html.replace(/<!--[\s\S]*?-->/g, " ");
  s = s.replace(/<(script|style|noscript|svg|iframe|template)[^>]*>[\s\S]*?<\/\1>/gi, " ");
  const main = /<(article|main)\b[^>]*>([\s\S]*?)<\/\1>/i.exec(s)?.[2];
  if (main && main.length > 800) s = main;
  s = s.replace(/<(nav|header|footer|aside|form)[^>]*>[\s\S]*?<\/\1>/gi, " ");
  s = s.replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/pre|\/blockquote)[^>]*>/gi, "\n");
  s = s.replace(/<li[^>]*>/gi, "\n• ");
  s = s.replace(/<h[1-6][^>]*>/gi, "\n### ");
  s = s.replace(/<[^>]+>/g, " ");
  s = decodeEntities(s).replace(/[ \t\f\v]+/g, " ").replace(/\n\s*\n\s*\n+/g, "\n\n").trim();
  return s.slice(0, maxChars);
}

export interface PageContent {
  url: string;
  title: string;
  text: string;
}

/** Fetches a public web page and returns its readable text. */
export async function fetchPageText(rawUrl: string, signal?: AbortSignal, maxChars = 8000): Promise<PageContent> {
  let url = new URL(rawUrl);
  for (let hop = 0; hop < 4; hop++) {
    await assertPublicUrl(url);
    const timeout = AbortSignal.timeout(15_000);
    const res = await fetch(url, {
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "manual",
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      url = new URL(location, url);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = res.headers.get("content-type") ?? "";
    if (/image|video|audio|zip|pdf|octet-stream/i.test(type)) throw new Error("That URL isn't an HTML or text page");
    const raw = (await res.text()).slice(0, 1_500_000);
    const title = decodeEntities(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(raw)?.[1]?.replace(/<[^>]+>/g, " ") ?? "")
      .replace(/\s+/g, " ")
      .trim();
    return { url: url.toString(), title: title || url.hostname, text: htmlToText(raw, maxChars) };
  }
  throw new Error("Too many redirects");
}

/** General web search via the Brave Search API (set BRAVE_SEARCH_API_KEY). */
export function braveSearch(query: string, count = 6, signal?: AbortSignal): Promise<Source[]> {
  const key = process.env.BRAVE_SEARCH_API_KEY;
  if (!key) return Promise.resolve([]);
  return cached(`brave:${query}:${count}`, 600_000, async () => {
    const timeout = AbortSignal.timeout(8000);
    const res = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${count}`, {
      headers: { "X-Subscription-Token": key, Accept: "application/json" },
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    });
    if (!res.ok) throw new Error(`Brave search returned ${res.status}`);
    const data = (await res.json()) as {
      web?: { results?: Array<{ title?: string; url?: string; description?: string; page_age?: string }> };
    };
    return (data.web?.results ?? [])
      .filter((r) => r.url && r.title)
      .map((r) => ({
        title: stripHtml(r.title!),
        url: r.url!,
        domain: domainOf(r.url!),
        snippet: stripHtml(r.description ?? ""),
        date: r.page_age?.slice(0, 10),
        kind: "web" as const,
      }));
  });
}

interface GhResponse {
  items?: Array<{ full_name?: string; html_url?: string; description?: string; stargazers_count?: number; language?: string }>;
}

export function githubSearch(query: string, limit = 3, signal?: AbortSignal): Promise<Source[]> {
  return cached(`gh:${query}:${limit}`, 600_000, async () => {
    const timeout = AbortSignal.timeout(8000);
    const res = await fetch(`https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&per_page=${limit}`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": UA },
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    });
    if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
    const data = (await res.json()) as GhResponse;
    return (data.items ?? [])
      .filter((r) => r.full_name && r.html_url)
      .map((r) => ({
        title: r.full_name!,
        url: r.html_url!,
        domain: "github.com",
        snippet: [r.description, r.language, r.stargazers_count ? `★ ${r.stargazers_count.toLocaleString("en-US")}` : null]
          .filter(Boolean)
          .join(" · "),
        kind: "code" as const,
      }));
  });
}

/* ------------------------------------------------------------------ */
/* Wikipedia                                                           */
/* ------------------------------------------------------------------ */

interface WikiSearchResponse {
  query?: { search?: Array<{ title: string; snippet?: string }> };
}
interface WikiSummaryResponse {
  title: string;
  extract?: string;
  description?: string;
  content_urls?: { desktop?: { page?: string } };
}
interface WikiExtractResponse {
  query?: { pages?: Record<string, { title?: string; extract?: string }> };
}

/** Chinese queries are searched on zh.wikipedia.org, everything else on en.wikipedia.org. */
const wikiHost = (text: string) => (/[\u3400-\u9fff]/.test(text) ? "zh.wikipedia.org" : "en.wikipedia.org");

export const wikiUrl = (title: string, host = wikiHost(title)) =>
  `https://${host}/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;

export function wikipediaSearch(query: string, limit = 5, signal?: AbortSignal): Promise<Source[]> {
  const host = wikiHost(query);
  const url = `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=${limit}&format=json&utf8=1`;
  return cached(`wiki:${host}:${query}:${limit}`, 600_000, async () => {
    const data = await getJson<WikiSearchResponse>(url, 7000, signal);
    return (data.query?.search ?? []).map((it) => ({
      title: it.title,
      url: wikiUrl(it.title, host),
      domain: host,
      snippet: stripHtml(it.snippet ?? ""),
      kind: "wiki" as const,
    }));
  });
}

interface WikiRichPage {
  index?: number;
  title: string;
  extract?: string;
  description?: string;
}
interface WikiRichResponse {
  query?: { pages?: Record<string, WikiRichPage> };
}

export interface WikiHit extends Source {
  extract: string;
  description?: string;
}

/** Search that also returns each article's intro — one request instead of search + summary. */
export function wikipediaSearchRich(query: string, limit = 5, signal?: AbortSignal): Promise<WikiHit[]> {
  const host = wikiHost(query);
  const url = `https://${host}/w/api.php?action=query&format=json&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=${limit}&prop=extracts|description&exintro=1&explaintext=1&exsentences=6&exlimit=max`;
  return cached(`wikirich:${host}:${query}:${limit}`, 600_000, async () => {
    const data = await getJson<WikiRichResponse>(url, 8000, signal);
    const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
    return pages
      .filter((p) => p.title)
      .map((p) => ({
        title: p.title,
        url: wikiUrl(p.title, host),
        domain: host,
        snippet: (p.extract ?? "").slice(0, 600),
        extract: p.extract ?? "",
        description: p.description,
        kind: "wiki" as const,
      }));
  });
}

export interface WikiSummary {
  title: string;
  extract: string;
  description?: string;
  url: string;
}

export function wikipediaSummary(title: string, signal?: AbortSignal): Promise<WikiSummary | null> {
  const host = wikiHost(title);
  const url = `https://${host}/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}?redirect=true`;
  return cached(`wikisum:${title}`, 600_000, async () => {
    const r = await get(url, 7000, signal);
    if (!r.ok) return null;
    const data = (await r.json()) as WikiSummaryResponse;
    if (!data.extract) return null;
    return {
      title: data.title,
      extract: data.extract,
      description: data.description,
      url: data.content_urls?.desktop?.page ?? wikiUrl(title),
    };
  });
}

export function wikipediaExtract(title: string, chars = 3000, signal?: AbortSignal): Promise<string> {
  const host = wikiHost(title);
  const url = `https://${host}/w/api.php?action=query&prop=extracts&explaintext=1&exchars=${chars}&redirects=1&titles=${encodeURIComponent(title)}&format=json`;
  return cached(`wikix:${host}:${title}:${chars}`, 600_000, async () => {
    const data = await getJson<WikiExtractResponse>(url, 8000, signal);
    const pages = Object.values(data.query?.pages ?? {});
    return pages[0]?.extract ?? "";
  });
}

/* ------------------------------------------------------------------ */
/* DuckDuckGo Instant Answer                                           */
/* ------------------------------------------------------------------ */

interface DdgTopic {
  Text?: string;
  FirstURL?: string;
  Topics?: DdgTopic[];
}
interface DdgResponse {
  AbstractText?: string;
  AbstractURL?: string;
  AbstractSource?: string;
  Answer?: string;
  RelatedTopics?: DdgTopic[];
  Results?: DdgTopic[];
}

export interface DdgResult {
  abstract?: { text: string; url: string; source: string };
  answer?: string;
  related: Source[];
}

export function ddgInstant(query: string, signal?: AbortSignal): Promise<DdgResult> {
  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
  return cached(`ddg:${query}`, 600_000, async () => {
    const data = await getJson<DdgResponse>(url, 6000, signal);
    const related: Source[] = [];
    const push = (t: DdgTopic) => {
      if (t.Text && t.FirstURL && related.length < 6) {
        related.push({ title: t.Text.split(" - ")[0].slice(0, 120), url: t.FirstURL, domain: domainOf(t.FirstURL), snippet: t.Text, kind: "web" });
      }
      for (const sub of t.Topics ?? []) push(sub);
    };
    for (const t of [...(data.Results ?? []), ...(data.RelatedTopics ?? [])]) push(t);
    return {
      abstract:
        data.AbstractText && data.AbstractURL
          ? { text: data.AbstractText, url: data.AbstractURL, source: data.AbstractSource || domainOf(data.AbstractURL) }
          : undefined,
      answer: data.Answer || undefined,
      related,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Stack Overflow, Hacker News, arXiv                                  */
/* ------------------------------------------------------------------ */

interface StackResponse {
  items?: Array<{ title: string; link: string; tags?: string[]; score?: number; answer_count?: number }>;
}

export function stackSearch(query: string, limit = 4, signal?: AbortSignal): Promise<Source[]> {
  const url = `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${encodeURIComponent(query)}&site=stackoverflow&pagesize=${limit}`;
  return cached(`so:${query}:${limit}`, 600_000, async () => {
    const data = await getJson<StackResponse>(url, 7000, signal);
    return (data.items ?? []).map((it) => ({
      title: stripHtml(it.title),
      url: it.link,
      domain: "stackoverflow.com",
      snippet: `${it.answer_count ?? 0} answers · ${it.score ?? 0} votes${it.tags?.length ? ` · tagged ${it.tags.slice(0, 4).join(", ")}` : ""}`,
      kind: "code" as const,
    }));
  });
}

interface HnResponse {
  hits?: Array<{ title?: string; url?: string; objectID: string; points?: number; num_comments?: number; created_at?: string }>;
}

export function hnSearch(query: string, limit = 4, signal?: AbortSignal): Promise<Source[]> {
  const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=${limit}`;
  return cached(`hn:${query}:${limit}`, 600_000, async () => {
    const data = await getJson<HnResponse>(url, 7000, signal);
    return (data.hits ?? [])
      .filter((h) => h.title)
      .map((h) => {
        const url = h.url || `https://news.ycombinator.com/item?id=${h.objectID}`;
        return {
          title: h.title!,
          url,
          domain: domainOf(url),
          snippet: `${h.points ?? 0} points · ${h.num_comments ?? 0} comments on Hacker News`,
          date: h.created_at?.slice(0, 10),
          kind: "discussion" as const,
        };
      });
  });
}

export function arxivSearch(query: string, limit = 3, signal?: AbortSignal): Promise<Source[]> {
  const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(`"${query}"`)}&start=0&max_results=${limit}`;
  return cached(`arxiv:${query}:${limit}`, 600_000, async () => {
    const xml = await getText(url, 8000, signal);
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
    return entries.slice(0, limit).map((e) => {
      const pick = (tag: string) => stripHtml(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(e)?.[1] ?? "");
      return {
        title: pick("title"),
        url: pick("id"),
        domain: "arxiv.org",
        snippet: pick("summary").slice(0, 700),
        date: pick("published").slice(0, 10),
        kind: "paper" as const,
      };
    });
  });
}

/* ------------------------------------------------------------------ */
/* Wikidata facts                                                      */
/* ------------------------------------------------------------------ */

type PropKey =
  | "capital"
  | "population"
  | "currency"
  | "language"
  | "area"
  | "founder"
  | "ceo"
  | "author"
  | "born"
  | "founded"
  | "country"
  | "headquarters"
  | "headOfState"
  | "headOfGovernment"
  | "inventor"
  | "creator"
  | "developer";

const PROPS: Record<PropKey, string> = {
  capital: "P36",
  population: "P1082",
  currency: "P38",
  language: "P37",
  area: "P2046",
  founder: "P112",
  ceo: "P169",
  author: "P50",
  born: "P569",
  founded: "P571",
  country: "P17",
  headquarters: "P159",
  headOfState: "P35",
  headOfGovernment: "P6",
  inventor: "P61",
  creator: "P170",
  developer: "P178",
};

interface WdSearch {
  search?: Array<{ id: string; label?: string }>;
}
interface WdClaim {
  rank?: string;
  mainsnak?: { datavalue?: { type: string; value: unknown } };
  qualifiers?: Record<string, Array<{ datavalue?: { value?: unknown } }>>;
}
interface WdClaims {
  claims?: Record<string, WdClaim[]>;
}
interface WdEntities {
  entities?: Record<string, { labels?: Record<string, { value: string }> }>;
}

function formatWdTime(v: { time?: string; precision?: number }): string {
  const t = v.time ?? "";
  const m = /\+?(\d{1,4})-(\d{2})-(\d{2})/.exec(t);
  if (!m) return t;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (v.precision !== undefined && v.precision <= 9) return String(y);
  if (v.precision !== undefined && v.precision === 10) {
    return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", year: "numeric", month: "long" }).format(new Date(Date.UTC(y, mo - 1, 1)));
  }
  if (mo === 0 || d === 0) return String(y);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" }).format(new Date(Date.UTC(y, mo - 1, d)));
}

async function wikidataValues(subject: string, props: PropKey[], signal?: AbortSignal): Promise<{ values: string[]; label: string } | null> {
  const search = await cached(`wdsearch:${subject}`, 3_600_000, () =>
    getJson<WdSearch>(
      `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(subject)}&language=en&limit=1&format=json`,
      6000,
      signal
    )
  );
  const entity = search.search?.[0];
  if (!entity) return null;

  // Prefer current, preferred-rank claims (e.g. the present-day capital, not historical ones).
  let list: Array<{ type: string; value: unknown }> = [];
  for (const prop of props) {
    const claims = await cached(`wdclaims:${entity.id}:${prop}`, 3_600_000, () =>
      getJson<WdClaims>(
        `https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${entity.id}&property=${PROPS[prop]}&format=json`,
        6000,
        signal
      )
    );
    const scored = (claims.claims?.[PROPS[prop]] ?? [])
      .map((c) => {
        const time = (p: string) => {
          const v = c.qualifiers?.[p]?.[0]?.datavalue?.value as { time?: string } | undefined;
          const t = v?.time ? Date.parse(v.time.replace(/^\+/, "")) : NaN;
          return Number.isFinite(t) ? t : 0;
        };
        const rank = c.rank === "preferred" ? 1000 : c.rank === "deprecated" ? -1000 : 0;
        const ended = c.qualifiers?.P582?.length ? -500 : 0;
        return { c, score: rank + ended + Math.min(time("P580") / 1e11, 400) };
      })
      .filter((x) => x.c.mainsnak?.datavalue && x.c.rank !== "deprecated")
      .sort((a, b) => b.score - a.score);
    const current = scored.filter((x) => x.score > -500);
    const chosen = current.length ? current : scored;
    list = chosen.map((x) => x.c.mainsnak!.datavalue!);
    if (list.length) break;
  }
  if (!list.length) return null;

  const entityIds = list.filter((d) => d.type === "wikibase-entityid").map((d) => (d.value as { id: string }).id);
  const labels = new Map<string, string>();
  if (entityIds.length) {
    const idList = entityIds.slice(0, 6).join("|");
    const ents = await cached(`wdlabels:${idList}`, 3_600_000, () =>
      getJson<WdEntities>(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${idList}&props=labels&languages=en&format=json`,
        6000,
        signal
      )
    );
    for (const [id, e] of Object.entries(ents.entities ?? {})) labels.set(id, e.labels?.en?.value ?? id);
  }

  const values: string[] = [];
  for (const d of list.slice(0, 2)) {
    if (d.type === "wikibase-entityid") {
      values.push(labels.get((d.value as { id: string }).id) ?? "");
    } else if (d.type === "quantity") {
      const q = d.value as { amount: string; unit?: string };
      const amount = Math.abs(parseFloat(q.amount));
      if (!Number.isFinite(amount)) continue;
      if (props.includes("area") && (q.unit ?? "").endsWith("Q11573")) {
        values.push(
          amount >= 1e6
            ? `${(amount / 1e6).toLocaleString("en-US", { maximumFractionDigits: 1 })} km² (${(amount / 2_589_988).toLocaleString("en-US", { maximumFractionDigits: 1 })} sq mi)`
            : `${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })} m²`
        );
      } else {
        values.push(amount.toLocaleString("en-US", { maximumFractionDigits: 0 }));
      }
    } else if (d.type === "time") {
      values.push(formatWdTime(d.value as { time?: string; precision?: number }));
    } else if (d.type === "monolingualtext" || d.type === "string") {
      values.push(String((d.value as { text?: string }).text ?? d.value));
    }
  }
  const clean = [...new Set(values.filter(Boolean))];
  if (!clean.length) return null;
  return { values: clean, label: entity.label ?? subject };
}

const FACT_TEXT: Record<PropKey, (subject: string, value: string) => string> = {
  capital: (s, v) => `The capital of ${s} is **${v}**.`,
  population: (s, v) => `${s} has a population of about **${v}**.`,
  currency: (s, v) => `The currency of ${s} is the **${v}**.`,
  language: (s, v) => `The official language of ${s} is **${v}**.`,
  area: (s, v) => `${s} covers an area of about **${v}**.`,
  founder: (s, v) => `${s} was founded by **${v}**.`,
  ceo: (s, v) => `The CEO of ${s} is **${v}**.`,
  author: (s, v) => `**${s}** was written by **${v}**.`,
  born: (s, v) => `${s} was born on **${v}**.`,
  founded: (s, v) => `${s} was founded in **${v}**.`,
  country: (s, v) => `${s} is in **${v}**.`,
  headquarters: (s, v) => `${s} is headquartered in **${v}**.`,
  headOfState: (s, v) => `The head of state of ${s} is **${v}**.`,
  headOfGovernment: (s, v) => `The head of government of ${s} is **${v}**.`,
  inventor: (s, v) => `**${s}** was invented by **${v}**.`,
  creator: (s, v) => `**${s}** was created by **${v}**.`,
  developer: (s, v) => `**${s}** was developed by **${v}**.`,
};

export interface Fact {
  sentence: string;
  subject: string;
  url: string;
  /** True when the sentence came from a Wikipedia article rather than Wikidata. */
  fromWikipedia?: boolean;
}

export interface FactQuery {
  props: PropKey[];
  subject: string;
}

/** Recognises simple factual questions ("capital of X", "who invented Y"). */
export function parseFactQuery(prompt: string): FactQuery | null {
  const s = prompt.trim();
  let props: PropKey[] = [];
  let subject = "";
  let m: RegExpExecArray | null;

  if ((m = /^(?:what(?:'s| is| are)?\s+)?(?:the\s+)?(capital|population|currency|official language|language|area|founder|ceo|chief executive|headquarters|head of state|president|prime minister|author|writer)\s+of\s+(.+?)\s*\??$/i.exec(s))) {
    const k = m[1].toLowerCase();
    props = [
      k === "language" || k === "official language" ? "language"
      : k === "chief executive" ? "ceo"
      : k === "president" || k === "head of state" ? "headOfState"
      : k === "prime minister" || k === "head of government" ? "headOfGovernment"
      : k === "writer" ? "author"
      : (k as PropKey),
    ];
    subject = m[2];
  } else if ((m = /^who\s+(founded|created|started|wrote|authored|invented|discovered|designed|developed|built)\s+(.+?)\s*\??$/i.exec(s))) {
    const verb = m[1].toLowerCase();
    props =
      /wrote|authored/.test(verb) ? ["author"]
      : verb === "founded" || verb === "started" ? ["founder"]
      : verb === "invented" || verb === "discovered" ? ["inventor"]
      : verb === "created" ? ["creator", "founder", "inventor"]
      : ["developer", "inventor", "creator"];
    subject = m[2];
  } else if ((m = /^who\s+is\s+the\s+(ceo|chief executive|president|prime minister|founder|head of state)\s+of\s+(.+?)\s*\??$/i.exec(s))) {
    const k = m[1].toLowerCase();
    props = [k === "chief executive" ? "ceo" : k === "president" || k === "head of state" ? "headOfState" : k === "prime minister" ? "headOfGovernment" : (k as PropKey)];
    subject = m[2];
  } else if ((m = /^when\s+was\s+(.+?)\s+(born|founded|established|created|started)\s*\??$/i.exec(s))) {
    props = [m[2].toLowerCase() === "born" ? "born" : "founded"];
    subject = m[1];
  } else if ((m = /^(?:what(?:'s| is)?\s+)?(?:the\s+)?(population|area|currency)\s+(?:of|in)\s+(.+?)\s*\??$/i.exec(s))) {
    props = [m[1].toLowerCase() as PropKey];
    subject = m[2];
  } else if ((m = /^what\s+country\s+is\s+(.+?)\s+(?:in|located in)\s*\??$/i.exec(s))) {
    props = ["country"];
    subject = m[1];
  } else if ((m = /^how\s+(?:big|large)\s+is\s+(.+?)\s*\??$/i.exec(s))) {
    props = ["area"];
    subject = m[1];
  }
  if (!props.length || !subject) return null;

  const cleaned = subject
    .replace(/^(?:the\s+)?(?:city|country|state|province|company)\s+of\s+/i, "")
    .replace(/^the\s+/i, "")
    .replace(/\s+(?:the\s+)?(?:company|city|country|organization|organisation)\s*$/i, "")
    .replace(/[?.!]+$/, "")
    .trim();
  if (!cleaned || cleaned.split(/\s+/).length > 5) return null;
  return { props, subject: cleaned };
}

export async function tryFact(prompt: string, signal?: AbortSignal): Promise<Fact | null> {
  const q = parseFactQuery(prompt);
  if (!q) return null;
  try {
    const result = await wikidataValues(q.subject, q.props, signal);
    if (!result) return null;
    const joined = result.values.length > 1 ? `${result.values.slice(0, -1).join(", ")} and ${result.values[result.values.length - 1]}` : result.values[0];
    const label = result.label.charAt(0).toUpperCase() + result.label.slice(1);
    return { sentence: FACT_TEXT[q.props[0]](label, joined), subject: result.label, url: wikiUrl(result.label) };
  } catch {
    return null;
  }
}

const FACT_SEARCH: Record<PropKey, { phrase: string; root: string }> = {
  capital: { phrase: "capital", root: "capital" },
  population: { phrase: "population", root: "population" },
  currency: { phrase: "currency", root: "currenc" },
  language: { phrase: "language", root: "language" },
  area: { phrase: "area", root: "area|size" },
  founder: { phrase: "founder", root: "found" },
  ceo: { phrase: "CEO", root: "CEO|chief executive" },
  author: { phrase: "author", root: "writ|author" },
  born: { phrase: "birth", root: "born" },
  founded: { phrase: "founding", root: "found|establish" },
  country: { phrase: "country", root: "country" },
  headquarters: { phrase: "headquarters", root: "headquarter" },
  headOfState: { phrase: "president", root: "president|head of state" },
  headOfGovernment: { phrase: "prime minister", root: "prime minister|head of government" },
  inventor: { phrase: "invention", root: "invent" },
  creator: { phrase: "creator", root: "creat" },
  developer: { phrase: "developer", root: "develop" },
};

/** Fallback when Wikidata is unavailable: use a dedicated article ("Capital of Japan") and its lead sentence. */
export async function factFromWikipedia(prompt: string, signal?: AbortSignal): Promise<Fact | null> {
  const q = parseFactQuery(prompt);
  if (!q) return null;
  const { phrase, root } = FACT_SEARCH[q.props[0]];
  try {
    const hits = await wikipediaSearch(`${phrase} of ${q.subject}`, 4, signal);
    const first = q.subject.split(/\s+/)[0].toLowerCase();
    const hit =
      hits.find((h) => h.title.toLowerCase().includes(phrase.toLowerCase()) && h.title.toLowerCase().includes(first)) ?? hits[0];
    if (!hit) return null;
    const sum = await wikipediaSummary(hit.title, signal);
    if (!sum) return null;
    const re = new RegExp(`\\b(?:${root})`, "i");
    const sent = splitSentences(sum.extract).find((x) => x.length <= 280 && re.test(x));
    if (!sent) return null;
    return { sentence: sent, subject: sum.title, url: sum.url, fromWikipedia: true };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Weather, currency, translation                                      */
/* ------------------------------------------------------------------ */

const WMO: Record<number, string> = {
  0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast", 45: "foggy", 48: "foggy with rime",
  51: "light drizzle", 53: "drizzle", 55: "dense drizzle", 56: "freezing drizzle", 57: "freezing drizzle",
  61: "light rain", 63: "rain", 65: "heavy rain", 66: "freezing rain", 67: "freezing rain",
  71: "light snow", 73: "snow", 75: "heavy snow", 77: "snow grains",
  80: "light rain showers", 81: "rain showers", 82: "heavy rain showers", 85: "snow showers", 86: "heavy snow showers",
  95: "thunderstorm", 96: "thunderstorm with hail", 99: "thunderstorm with hail",
};

const f = (c: number) => Math.round((c * 9) / 5 + 32);

interface GeoResponse {
  results?: Array<{ name: string; latitude: number; longitude: number; country?: string; admin1?: string }>;
}
interface ForecastResponse {
  current?: {
    temperature_2m: number;
    apparent_temperature: number;
    relative_humidity_2m: number;
    weather_code: number;
    wind_speed_10m: number;
    precipitation: number;
  };
  daily?: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: number[];
  };
}

export async function getWeather(location: string, signal?: AbortSignal): Promise<{ text: string; source: Source } | null> {
  const geo = await getJson<GeoResponse>(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1&language=en&format=json`,
    6000,
    signal
  );
  const g = geo.results?.[0];
  if (!g) return null;
  const fc = await getJson<ForecastResponse>(
    `https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=5`,
    7000,
    signal
  );
  if (!fc.current || !fc.daily) return null;
  const place = [g.name, g.admin1 && g.admin1 !== g.name ? g.admin1 : null, g.country].filter(Boolean).join(", ");
  const c = fc.current;
  const rows = fc.daily.time.map((t, i) => {
    const day = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).format(new Date(`${t}T00:00:00Z`));
    return `| ${day} | ${WMO[fc.daily!.weather_code[i]] ?? "—"} | ${Math.round(fc.daily!.temperature_2m_max[i])}° / ${Math.round(fc.daily!.temperature_2m_min[i])}°C | ${fc.daily!.precipitation_probability_max[i] ?? 0}% |`;
  });
  const text = [
    `Right now in **${place}** it's **${Math.round(c.temperature_2m)}°C (${f(c.temperature_2m)}°F)** and ${WMO[c.weather_code] ?? "—"}, feeling like ${Math.round(c.apparent_temperature)}°C. Humidity is ${c.relative_humidity_2m}% and wind is ${Math.round(c.wind_speed_10m)} km/h.`,
    "",
    "| Day | Conditions | High / Low | Rain chance |",
    "| --- | --- | --- | --- |",
    ...rows,
  ].join("\n");
  return {
    text,
    source: { title: `Weather forecast for ${place} — Open-Meteo`, url: "https://open-meteo.com/", domain: "open-meteo.com", kind: "web" },
  };
}

const CURRENCIES: Record<string, string> = {
  usd: "USD", dollar: "USD", dollars: "USD", eur: "EUR", euro: "EUR", euros: "EUR", gbp: "GBP", pound: "GBP", pounds: "GBP",
  jpy: "JPY", yen: "JPY", cad: "CAD", aud: "AUD", chf: "CHF", franc: "CHF", francs: "CHF", cny: "CNY", yuan: "CNY", rmb: "CNY",
  inr: "INR", rupee: "INR", rupees: "INR", brl: "BRL", real: "BRL", reais: "BRL", mxn: "MXN", peso: "MXN", pesos: "MXN",
  krw: "KRW", won: "KRW", sek: "SEK", nok: "NOK", dkk: "DKK", nzd: "NZD", zar: "ZAR", rand: "ZAR", try: "TRY", lira: "TRY",
  rub: "RUB", ruble: "RUB", rubles: "RUB", hkd: "HKD", sgd: "SGD", pln: "PLN", zloty: "PLN", thb: "THB", baht: "THB",
  idr: "IDR", php: "PHP", vnd: "VND", ngn: "NGN", ars: "ARS", clp: "CLP", cop: "COP", ils: "ILS", shekel: "ILS",
  aed: "AED", dirham: "AED", sar: "SAR", riyal: "SAR", egp: "EGP", pkr: "PKR", bdt: "BDT", lkr: "LKR", uah: "UAH",
  czk: "CZK", huf: "HUF", ron: "RON", bgn: "BGN", hrk: "HRK", isk: "ISK", twd: "TWD", myr: "MYR", ringgit: "MYR",
  kwd: "KWD", qar: "QAR", npr: "NPR", kes: "KES", ghs: "GHS", mad: "MAD", dzd: "DZD", iqd: "IQD", jod: "JOD", omr: "OMR",
};
const SYMBOLS: Record<string, string> = { $: "USD", "€": "EUR", "£": "GBP", "¥": "JPY", "₹": "INR", "₩": "KRW", "₽": "RUB", "₺": "TRY" };

interface RatesResponse {
  rates?: Record<string, number>;
  time_last_update_utc?: string;
}

async function getRates(signal?: AbortSignal): Promise<{ rates: Record<string, number>; updated?: string }> {
  return cached("fx:usd", 3_600_000, async () => {
    const data = await getJson<RatesResponse>("https://open.er-api.com/v6/latest/USD", 7000, signal);
    if (!data.rates) throw new Error("No rates");
    return { rates: data.rates, updated: data.time_last_update_utc };
  });
}

function resolveCurrency(token: string, rates: Record<string, number>): string | null {
  const t = token.trim();
  if (SYMBOLS[t]) return SYMBOLS[t];
  const lower = t.toLowerCase();
  if (CURRENCIES[lower]) return CURRENCIES[lower];
  const upper = t.toUpperCase();
  return upper.length === 3 && rates[upper] ? upper : null;
}

export async function tryCurrency(input: string, signal?: AbortSignal): Promise<{ text: string; source: Source } | null> {
  const m =
    /(?:convert\s+)?([$€£¥₹₩₽₺]?\s*-?\d[\d,]*(?:\.\d+)?)\s*([a-zA-Z$€£¥₹₩₽₺]{1,20})\s*(?:to|in|into|as|=|->|→)\s*([a-zA-Z$€£¥₹₩₽₺]{1,20})\s*\??$/i.exec(
      input.trim()
    ) ?? /how much is\s+([$€£¥₹₩₽₺]?\s*-?\d[\d,]*(?:\.\d+)?)\s*([a-zA-Z]{3,20})\s+in\s+([a-zA-Z]{3,20})\s*\??$/i.exec(input.trim());
  if (!m) return null;
  const value = parseFloat(m[1].replace(/[^\d.-]/g, ""));
  if (!Number.isFinite(value)) return null;
  const { rates, updated } = await getRates(signal);
  const from = resolveCurrency(m[2], rates);
  const to = resolveCurrency(m[3], rates);
  if (!from || !to) return null;
  const result = (value / rates[from]) * rates[to];
  const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 2 : 4 });
  return {
    text: `${fmt(value)} ${from} = **${fmt(result)} ${to}**\n\n_Rates from ExchangeRate-API${updated ? `, updated ${new Date(updated).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}._`,
    source: { title: "ExchangeRate-API — open exchange rates", url: "https://www.exchangerate-api.com", domain: "exchangerate-api.com", kind: "web" },
  };
}

const LANGUAGES: Record<string, string> = {
  spanish: "es", french: "fr", german: "de", italian: "it", portuguese: "pt", russian: "ru", japanese: "ja", korean: "ko",
  chinese: "zh", mandarin: "zh", arabic: "ar", hindi: "hi", dutch: "nl", polish: "pl", turkish: "tr", swedish: "sv",
  norwegian: "no", danish: "da", finnish: "fi", greek: "el", hebrew: "he", thai: "th", vietnamese: "vi", indonesian: "id",
  czech: "cs", romanian: "ro", hungarian: "hu", ukrainian: "uk", catalan: "ca", latin: "la", swahili: "sw", persian: "fa",
  farsi: "fa", urdu: "ur", bengali: "bn", tamil: "ta", telugu: "te", malay: "ms", filipino: "tl", tagalog: "tl", english: "en",
};

export function languageCode(name: string): string | null {
  const n = name.toLowerCase().trim();
  if (LANGUAGES[n]) return LANGUAGES[n];
  return /^[a-z]{2}$/.test(n) ? n : null;
}

interface MyMemoryResponse {
  responseStatus?: number;
  responseData?: { translatedText?: string };
  quotaFinished?: boolean;
}

export async function translate(text: string, target: string, signal?: AbortSignal): Promise<string | null> {
  const chunks: string[] = [];
  let rest = text.trim();
  while (rest.length > 450) {
    const cut = Math.max(rest.lastIndexOf(". ", 450), rest.lastIndexOf("\n", 450), rest.lastIndexOf(" ", 450));
    const at = cut > 100 ? cut + 1 : 450;
    chunks.push(rest.slice(0, at));
    rest = rest.slice(at);
  }
  if (rest) chunks.push(rest);
  const out: string[] = [];
  for (const chunk of chunks.slice(0, 6)) {
    const data = await getJson<MyMemoryResponse>(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=autodetect|${encodeURIComponent(target)}`,
      9000,
      signal
    );
    const t = data.responseData?.translatedText;
    if (!t || data.quotaFinished || /MYMEMORY WARNING/i.test(t)) return out.length ? out.join(" ") : null;
    out.push(t);
  }
  return out.join(" ");
}

/* ------------------------------------------------------------------ */
/* Combined search                                                     */
/* ------------------------------------------------------------------ */

export function isProgramming(q: string): boolean {
  return /\b(code|coding|program|programming|function|method|class|variable|error|exception|bug|debug|compile|compiler|runtime|api|endpoint|regex|sql|query|database|python|javascript|typescript|java|kotlin|swift|golang|rust|ruby|php|react|angular|vue|svelte|nextjs|next\.js|node|nodejs|express|django|flask|fastapi|spring|docker|kubernetes|git|github|npm|yarn|pnpm|css|html|dom|array|list|dict|hashmap|loop|recursion|algorithm|unit test|jest|pytest|linux|bash|shell|terminal|command|stack trace|segfault|null pointer|undefined|typeerror|syntaxerror|module|import|package|dependency|framework|library|server|frontend|backend|devops|script)\b/i.test(
    q
  );
}

export function isResearchy(q: string): boolean {
  return /\b(research|paper|papers|study|studies|arxiv|journal|theorem|quantum|machine learning|deep learning|neural network|llm|transformer|dataset|benchmark|experiment|hypothesis|climate|physics|chemistry|biology|neuroscience|economics|peer[- ]reviewed)\b/i.test(
    q
  );
}

export function isNewsy(q: string): boolean {
  return /\b(news|latest|recent|today|this week|this year|update|updates|announced|announcement|release|released|launch|launched|election|stock|market|headline|headlines|breaking)\b/i.test(q);
}

export interface SearchOptions {
  limit?: number;
  signal?: AbortSignal;
  broad?: boolean;
}

/** Searches the open sources in parallel and returns a ranked, de-duplicated list. */
export async function searchSources(query: string, opts: SearchOptions = {}): Promise<Source[]> {
  const q = cleanQuery(query);
  if (!q) return [];
  const { signal, limit = 8, broad = false } = opts;
  const tasks: Array<Promise<Source[]>> = [
    wikipediaSearchRich(q, broad ? 5 : 4, signal),
    ddgInstant(q, signal).then((d) => [
      ...(d.abstract
        ? [{ title: q, url: d.abstract.url, domain: domainOf(d.abstract.url) || d.abstract.source, snippet: d.abstract.text, kind: "web" as const }]
        : []),
      ...d.related,
    ]),
  ];
  if (process.env.BRAVE_SEARCH_API_KEY) tasks.push(braveSearch(q, 6, signal));
  if (isProgramming(q)) {
    tasks.push(stackSearch(q, 4, signal));
    tasks.push(githubSearch(q, 3, signal));
  }
  if (isNewsy(q) || /\b(tech|startup|ai|software|open source|programming)\b/i.test(q)) tasks.push(hnSearch(q, 4, signal));
  if (isResearchy(q)) tasks.push(arxivSearch(q, 3, signal));

  const settled = await Promise.allSettled(tasks);
  const qTerms = terms(q);
  const seen = new Set<string>();
  const all: Array<{ s: Source; score: number; i: number }> = [];
  let i = 0;
  for (const r of settled) {
    if (r.status !== "fulfilled") continue;
    for (const s of r.value) {
      const key = s.url.replace(/[#?].*$/, "");
      if (seen.has(key)) continue;
      seen.add(key);
      const titleHits = terms(s.title).filter((w) => qTerms.includes(w)).length;
      const snippetHits = s.snippet ? terms(s.snippet).filter((w) => qTerms.includes(w)).length : 0;
      const score = titleHits * 2 + Math.min(snippetHits, 6) * 0.5 + (s.kind === "wiki" ? 1.5 : 0) + (s.snippet ? 0.5 : 0);
      all.push({ s, score, i: i++ });
    }
  }
  return all
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.s);
}

/** Fetches longer text for a source when one is available. */
export async function readSource(source: Source, signal?: AbortSignal): Promise<string> {
  if (source.kind === "wiki") {
    try {
      const text = await wikipediaExtract(source.title, 3500, signal);
      if (text && text.length > (source.snippet?.length ?? 0)) return text;
    } catch {
      /* fall through to the snippet */
    }
  }
  return source.snippet ?? "";
}

export async function isOnline(signal?: AbortSignal): Promise<boolean> {
  try {
    return await cached("online", 30_000, async () => {
      const r = await get("https://zh.wikipedia.org/w/api.php?action=query&meta=siteinfo&format=json", 4000, signal);
      return r.ok;
    });
  } catch {
    return false;
  }
}
