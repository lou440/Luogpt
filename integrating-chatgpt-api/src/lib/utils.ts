import type { Conversation } from "./types";

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function uid(): string {
  return globalThis.crypto.randomUUID();
}

export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max).trimEnd() + "…";
}

export function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " [code] ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^[#>\-*+\s]+/gm, " ")
    .replace(/[*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Derive a short conversation title from the first user message. */
export function titleFromMessage(text: string): string {
  let t = stripMarkdown(text)
    .replace(
      /^(hey|hi|hello|ok|okay|so|well|um|please|can you|could you|would you|will you|help me( to)?|i want to|i need to|i'd like to|tell me about|tell me|explain to me|explain)\s+/i,
      ""
    )
    .replace(/\s+/g, " ")
    .trim();
  if (!t) t = stripMarkdown(text) || "New chat";
  t = t.charAt(0).toUpperCase() + t.slice(1);
  if (t.length > 48) {
    const cut = t.slice(0, 48);
    const sp = cut.lastIndexOf(" ");
    t = (sp > 20 ? cut.slice(0, sp) : cut).replace(/[.,;:!?\-–—]+$/, "") + "…";
  }
  return t;
}

export function formatRelative(iso: string): string {
  const d = new Date(iso);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (!Number.isFinite(diff)) return "";
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export interface ConversationGroup {
  label: string;
  items: Conversation[];
}

export function groupConversations(list: Conversation[]): ConversationGroup[] {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = 86_400_000;
  const buckets: ConversationGroup[] = [
    { label: "Pinned", items: [] },
    { label: "Today", items: [] },
    { label: "Yesterday", items: [] },
    { label: "Previous 7 days", items: [] },
    { label: "Previous 30 days", items: [] },
    { label: "Older", items: [] },
  ];
  for (const c of list) {
    const t = new Date(c.updatedAt).getTime();
    if (c.pinned) buckets[0].items.push(c);
    else if (t >= startOfToday) buckets[1].items.push(c);
    else if (t >= startOfToday - day) buckets[2].items.push(c);
    else if (t >= startOfToday - 7 * day) buckets[3].items.push(c);
    else if (t >= startOfToday - 30 * day) buckets[4].items.push(c);
    else buckets[5].items.push(c);
  }
  return buckets.filter((b) => b.items.length > 0);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
