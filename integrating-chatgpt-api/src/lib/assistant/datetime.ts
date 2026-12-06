/** Date and time helpers for the built-in engine. */

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};
const WEEKDAYS: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
};
const MONTH_RE = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec";
const DAY_RE = "sunday|monday|tuesday|wednesday|thursday|friday|saturday";

function utc(y: number, m: number, d: number): Date {
  return new Date(Date.UTC(y, m, d));
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 86_400_000);
}

export function todayIn(tz: string): Date {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    return utc(get("year"), get("month") - 1, get("day"));
  } catch {
    const n = new Date();
    return utc(n.getFullYear(), n.getMonth(), n.getDate());
  }
}

export function formatDate(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(d);
}

function formatShort(d: Date): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" }).format(d);
}

function thanksgiving(year: number): Date {
  const first = utc(year, 10, 1);
  const offset = (4 - first.getUTCDay() + 7) % 7;
  return addDays(first, offset + 21);
}

const HOLIDAYS: Array<{ re: RegExp; date: (year: number) => Date; name: string }> = [
  { re: /christmas eve/, name: "Christmas Eve", date: (y) => utc(y, 11, 24) },
  { re: /christmas/, name: "Christmas Day", date: (y) => utc(y, 11, 25) },
  { re: /new year'?s? eve/, name: "New Year's Eve", date: (y) => utc(y, 11, 31) },
  { re: /new year/, name: "New Year's Day", date: (y) => utc(y, 0, 1) },
  { re: /halloween/, name: "Halloween", date: (y) => utc(y, 9, 31) },
  { re: /valentine/, name: "Valentine's Day", date: (y) => utc(y, 1, 14) },
  { re: /independence day|july 4th|4th of july/, name: "Independence Day", date: (y) => utc(y, 6, 4) },
  { re: /thanksgiving/, name: "Thanksgiving", date: (y) => thanksgiving(y) },
  { re: /end of the year/, name: "the end of the year", date: (y) => utc(y, 11, 31) },
];

function valid(d: Date, month: number, day: number): boolean {
  return d.getUTCMonth() === month && d.getUTCDate() === day;
}

function withYear(day: number, month: number, year: number | null, today: Date, prefer: "future" | "past"): Date | null {
  const y = year ?? today.getUTCFullYear();
  let d = utc(y, month, day);
  if (!valid(d, month, day)) return null;
  if (year === null) {
    if (prefer === "future" && d < today) d = utc(y + 1, month, day);
    else if (prefer === "past" && d > today) d = utc(y - 1, month, day);
  }
  return d;
}

export function parseDate(text: string, today: Date, prefer: "future" | "past" = "future"): Date | null {
  const s = text
    .toLowerCase()
    .replace(/[.,]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^(the|on)\s+/, "")
    .trim();
  if (!s) return null;
  if (/\btoday\b/.test(s)) return today;
  if (/\btomorrow\b/.test(s)) return addDays(today, 1);
  if (/\byesterday\b/.test(s)) return addDays(today, -1);

  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
  if (m) return withYear(+m[3], +m[2] - 1, +m[1], today, prefer);
  m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (m) return withYear(+m[2], +m[1] - 1, +m[3], today, prefer);

  if (/end of (the|this) month/.test(s)) return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0));
  const holiday = HOLIDAYS.find((h) => h.re.test(s));
  if (holiday) {
    const y = today.getUTCFullYear();
    let d = holiday.date(y);
    if (prefer === "future" && d < today) d = holiday.date(y + 1);
    return d;
  }

  m = new RegExp(`^(${MONTH_RE})[a-z]*\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+(\\d{4}))?$`).exec(s);
  if (m) return withYear(+m[2], MONTHS[m[1]], m[3] ? +m[3] : null, today, prefer);
  m = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_RE})[a-z]*(?:\\s+(\\d{4}))?$`).exec(s);
  if (m) return withYear(+m[1], MONTHS[m[2]], m[3] ? +m[3] : null, today, prefer);

  m = new RegExp(`^(next|this|last|coming)?\\s*(${DAY_RE})$`).exec(s);
  if (m) {
    const target = WEEKDAYS[m[2]];
    const cur = today.getUTCDay();
    let diff = (target - cur + 7) % 7;
    if (m[1] === "last") diff = diff === 0 ? -7 : diff - 7;
    else if (diff === 0 && m[1] !== "this") diff = 7;
    return addDays(today, diff);
  }
  return null;
}

function describeSpan(days: number): string {
  const abs = Math.abs(days);
  const weeks = Math.floor(abs / 7);
  const rem = abs % 7;
  if (abs < 14) return `**${abs} day${abs === 1 ? "" : "s"}**`;
  if (abs < 60) return `**${abs} days** (about ${weeks} weeks${rem ? ` and ${rem} day${rem === 1 ? "" : "s"}` : ""})`;
  const months = (abs / 30.44).toFixed(1);
  const years = (abs / 365.25).toFixed(1);
  return `**${abs.toLocaleString("en-US")} days** (about ${months} months, or ${years} years)`;
}

export function tryDateTime(input: string, tz: string): string | null {
  const s = input.trim();
  const lower = s.toLowerCase();
  const today = todayIn(tz);
  const now = new Date();

  if (/\b(what(?:'s| is)? the (?:current )?time|current time|what time is it|time (?:is it|now))\b/.test(lower)) {
    let time: string;
    try {
      time = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      }).format(now);
    } catch {
      time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(now);
    }
    return `It's **${time}** — ${formatDate(today)}.`;
  }

  if (/\b(what(?:'s| is)? today'?s date|what(?:'s| is)? the date(?: today)?|what day is (?:it|today)|today'?s date)\b/.test(lower)) {
    return `Today is **${formatDate(today)}**.`;
  }

  let m = /how many (days?|weeks?|months?|years?) (?:are there )?between\s+(.+?)\s+and\s+(.+?)\s*\??$/i.exec(s);
  if (m) {
    const a = parseDate(m[2], today, "past");
    const b = parseDate(m[3], today, "past");
    if (a && b) {
      const days = Math.round(Math.abs(b.getTime() - a.getTime()) / 86_400_000);
      return `There are ${describeSpan(days)} between ${formatShort(a)} and ${formatShort(b)}.`;
    }
  }

  m = /how many (days?|weeks?|months?|years?) (?:until|till|to|before|since|from now until)\s+(.+?)\s*\??$/i.exec(s);
  if (m) {
    const past = /since/i.test(s);
    const target = parseDate(m[2], today, past ? "past" : "future");
    if (target) {
      const days = Math.round((target.getTime() - today.getTime()) / 86_400_000);
      if (days === 0) return `**${formatShort(target)}** is today.`;
      if (days > 0) return `There are ${describeSpan(days)} until ${formatShort(target)}.`;
      return `${formatShort(target)} was ${describeSpan(days)} ago.`;
    }
  }

  m = /(?:what(?:'s| is)? (?:the )?date\s+)?(\d+)\s+(days?|weeks?|months?|years?)\s+(from now|from today|ahead|later)\s*\??$/i.exec(s);
  if (m) {
    const n = +m[1];
    const unit = m[2].toLowerCase().replace(/s$/, "");
    const d =
      unit === "day" ? addDays(today, n)
      : unit === "week" ? addDays(today, n * 7)
      : unit === "month" ? new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + n, today.getUTCDate()))
      : new Date(Date.UTC(today.getUTCFullYear() + n, today.getUTCMonth(), today.getUTCDate()));
    return `${n} ${unit}${n === 1 ? "" : "s"} from now is **${formatDate(d)}**.`;
  }

  m = /(\d+)\s+(days?|weeks?|months?|years?)\s+ago\s*\??$/i.exec(s);
  if (m && /what|when|which|date|day/i.test(s)) {
    const n = +m[1];
    const unit = m[2].toLowerCase().replace(/s$/, "");
    const d =
      unit === "day" ? addDays(today, -n)
      : unit === "week" ? addDays(today, -n * 7)
      : unit === "month" ? new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - n, today.getUTCDate()))
      : new Date(Date.UTC(today.getUTCFullYear() - n, today.getUTCMonth(), today.getUTCDate()));
    return `${n} ${unit}${n === 1 ? "" : "s"} ago was **${formatDate(d)}**.`;
  }

  m = /(?:what|which) day(?: of the week)? (?:was|is|were)\s+(.+?)\s*\??$/i.exec(s);
  if (m) {
    const d = parseDate(m[1], today, "past");
    if (d) return `${formatShort(d)} was a **${new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(d)}**.`;
  }

  m = /how old (?:am i|is (?:he|she|someone|a person)|would (?:i|someone) be).*?(?:born(?: on)?|birthday(?: is)?|if (?:i was|they were) born(?: on)?)\s+(.+?)\s*\??$/i.exec(s);
  if (m) {
    const d = parseDate(m[1], today, "past");
    if (d) {
      let years = today.getUTCFullYear() - d.getUTCFullYear();
      const beforeBirthday =
        today.getUTCMonth() < d.getUTCMonth() ||
        (today.getUTCMonth() === d.getUTCMonth() && today.getUTCDate() < d.getUTCDate());
      if (beforeBirthday) years--;
      if (years < 0) return `That date is in the future — ${formatShort(d)}.`;
      return `Someone born on ${formatShort(d)} is **${years} years old**.`;
    }
  }

  return null;
}
