/** Template-based writing help for the built-in engine. */
import { cleanQuery } from "./text";

export type WriteKind =
  | "email"
  | "letter"
  | "cover"
  | "resume"
  | "essay"
  | "blog"
  | "poem"
  | "haiku"
  | "brainstorm"
  | "social"
  | "product"
  | "bio"
  | "agenda"
  | "speech"
  | "story"
  | "apology"
  | "thankyou"
  | "press"
  | "memo";

const DETECT: Array<[WriteKind, RegExp]> = [
  ["cover", /\bcover letter\b/i],
  ["email", /\be-?mail\b/i],
  ["resume", /\b(resume|cv)\b/i],
  ["haiku", /\bhaiku\b/i],
  ["poem", /\b(poem|poetry|verse|rhyme|sonnet|limerick)\b/i],
  ["essay", /\bessay\b/i],
  ["blog", /\b(blog|article)\b/i],
  ["brainstorm", /\b(brainstorm|ideas|suggestions|names? for)\b/i],
  ["social", /\b(tweet|linkedin|instagram|social media|thread|post about)\b/i],
  ["product", /\b(product description|landing page|tagline|slogan|copy for)\b/i],
  ["bio", /\b(bio|about me|personal profile)\b/i],
  ["agenda", /\b(agenda|meeting notes)\b/i],
  ["speech", /\b(speech|toast)\b/i],
  ["story", /\b(story|tale)\b/i],
  ["press", /\bpress release\b/i],
  ["memo", /\bmemo\b/i],
  ["thankyou", /\bthank[- ]?you (note|letter|message|card)\b/i],
  ["apology", /\bapolog(?:y|ize|ise)\b/i],
  ["letter", /\bletter\b/i],
];

const VERB = /\b(write|draft|compose|create|make|generate|give me|prepare|help me (?:write|draft)|i need|can you|could you)\b/i;

const CODEY = /\b(python|javascript|typescript|java|c\+\+|golang|rust|ruby|php|sql|bash|shell|react|node|function|script|code|program|api|regex|query|class|method)\b/i;
const PROSE = /\b(letter|essay|poem|story|speech|toast|blog|cover|resume|memo|agenda|haiku|bio)\b/i;

export function detectWriting(prompt: string): WriteKind | null {
  if (!VERB.test(prompt)) return null;
  if (CODEY.test(prompt) && !PROSE.test(prompt)) return null;
  for (const [kind, re] of DETECT) if (re.test(prompt)) return kind;
  return null;
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const trimEnd = (s: string) => s.replace(/[.,;:!?\s]+$/, "");
const sentence = (s: string) => {
  const t = trimEnd(s);
  return t ? cap(t) + (/[.!?]$/.test(t) ? "" : ".") : "";
};
const today = () => new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

export function topicOf(prompt: string): string {
  const m = /\b(?:about|on|regarding|covering|explaining|describing)\s+(.+?)\s*(?:[.?!]|$)/i.exec(prompt);
  const t = (m ? m[1] : cleanQuery(prompt))
    .replace(/^(?:write|draft|compose|create|make|generate|give me|prepare)\s+(?:me\s+)?(?:a|an|the|some)?\s*/i, "")
    .replace(/^(?:short|brief|long|formal|casual|friendly|professional|polite|funny|simple|persuasive|creative|good)\s+/i, "")
    .replace(/^(?:essay|blog post|blog article|article|poem|haiku|speech|toast|story|short story|memo|agenda|bio|linkedin post|tweet|thread|product description|press release)\s*(?:about|on|for)?\s*/i, "")
    .replace(/\s+(?:essay|blog post|article|poem|story|speech|post)$/i, "")
    .trim();
  return t || "your topic";
}

type Intent =
  | "request"
  | "about"
  | "invite"
  | "followup"
  | "thanks"
  | "apology"
  | "application"
  | "confirm"
  | "cancel"
  | "schedule"
  | "general";

interface Parsed {
  intent: Intent;
  prep: string;
  purpose: string;
  recipient: string;
  detail: string;
  mention: string;
  casual: boolean;
}

function parseMessage(prompt: string): Parsed {
  const lower = prompt.toLowerCase();
  const out: Parsed = {
    intent: "general",
    prep: "",
    purpose: "",
    recipient: "there",
    detail: "",
    mention: "",
    casual: /\b(casual|friendly|informal|relaxed|fun|quick)\b/.test(lower),
  };
  const rm =
    /\b(?:to|for)\s+((?:my|the|our)\s+)?([a-z][a-z.' -]{0,30}?)(?=\s+(?:asking|requesting|to\s|about|regarding|saying|and|that|inviting|thanking|following|applying|confirming|cancelling|canceling|letting|with|because|mentioning)\b|[.,;!?]|$)/i.exec(
      prompt
    );
  if (rm && !/^(a|an|the|some|this|that|it|them|him|her|us|me)\b/i.test(rm[2]) && rm[2].split(/\s+/).length <= 3) {
    out.recipient = rm[2].trim();
  }
  const tail = "(?=\\s+(?:because|since|and (?:mention|say)|saying|mentioning|as i|so that)\\b|[.?!]|$)";
  const patterns: Array<[Intent, RegExp, "prep" | "plain"]> = [
    ["apology", new RegExp(`\\bapolog(?:ize|ise|izing|ising|y)\\s+(?:for|about)\\s+(.+?)${tail}`, "i"), "plain"],
    ["thanks", new RegExp(`\\bthank(?:ing)?\\s+(?:(?:you|them|him|her|everyone|my\\s+\\w+|the\\s+\\w+)\\s+)?for\\s+(.+?)${tail}`, "i"), "plain"],
    ["followup", new RegExp(`\\bfollow(?:ing)? up\\s+(?:on|about|with)\\s+(.+?)${tail}`, "i"), "plain"],
    ["request", new RegExp(`\\b(?:asking|ask)\\s+(for|to|about|if)\\s+(.+?)${tail}`, "i"), "prep"],
    ["request", new RegExp(`\\b(?:request(?:ing)?|to request)\\s+(.+?)${tail}`, "i"), "plain"],
    ["application", new RegExp(`\\bapply(?:ing)?\\s+for\\s+(.+?)${tail}`, "i"), "plain"],
    ["invite", new RegExp(`\\b(?:invite|inviting)\\s+(?:them|him|her|you|everyone)?\\s*to\\s+(.+?)${tail}`, "i"), "plain"],
    ["confirm", new RegExp(`\\bconfirm(?:ing)?\\s+(.+?)${tail}`, "i"), "plain"],
    ["cancel", new RegExp(`\\bcancel(?:l)?ing\\s+(.+?)${tail}`, "i"), "plain"],
    ["schedule", new RegExp(`\\b(?:schedule|scheduling|set up|arrange)\\s+(.+?)${tail}`, "i"), "plain"],
    ["about", new RegExp(`\\b(?:about|regarding|concerning)\\s+(.+?)${tail}`, "i"), "plain"],
  ];
  for (const [intent, re, mode] of patterns) {
    const m = re.exec(prompt);
    if (!m) continue;
    out.intent = intent;
    if (mode === "prep") {
      out.prep = m[1].toLowerCase();
      out.purpose = trimEnd(m[2]);
    } else {
      out.purpose = trimEnd(m[1]);
      if (intent === "request") out.prep = "for";
    }
    break;
  }
  out.detail = sentence(/\b(?:because|since|as)\s+(.+?)(?=[.?!]|$)/i.exec(prompt)?.[1] ?? "");
  out.mention = sentence(
    /\b(?:and\s+)?(?:mention(?:ing)?|say(?:ing)?|note(?:ing)?|includ(?:e|ing)|add(?:ing)?)\s+(?:that\s+)?(.+?)(?=[.?!]|$)/i.exec(prompt)?.[1] ?? ""
  );
  return out;
}

function mainLine(p: Parsed): string {
  const { intent, prep, purpose } = p;
  if (!purpose && intent === "general") return "I'm writing to get in touch.";
  switch (intent) {
    case "request":
      return `I'm writing to ask ${prep} ${purpose}.`;
    case "about":
      return `I'm writing about ${purpose}.`;
    case "invite":
      return `I'd like to invite you to ${purpose}.`;
    case "followup":
      return `I'm following up on ${purpose}.`;
    case "thanks":
      return `Thank you so much for ${purpose}.`;
    case "apology":
      return `I want to apologize for ${purpose}.`;
    case "application":
      return `I'm writing to apply for ${purpose}.`;
    case "confirm":
      return `I'm writing to confirm ${purpose}.`;
    case "cancel":
      return `I'm writing to cancel ${purpose}.`;
    case "schedule":
      return `I'd like to schedule ${purpose}.`;
    default:
      return `I'm writing regarding ${purpose}.`;
  }
}

function subjectLine(p: Parsed): string {
  const { intent, prep, purpose } = p;
  if (!purpose) return "Quick note";
  switch (intent) {
    case "request":
      return prep === "if" ? `Question: ${purpose}` : `Request ${prep === "to" ? "to" : prep === "about" ? "about" : "for"} ${purpose}`;
    case "invite":
      return `Invitation: ${purpose}`;
    case "followup":
      return `Follow-up: ${purpose}`;
    case "thanks":
      return `Thank you for ${purpose}`;
    case "apology":
      return `Apology for ${purpose}`;
    case "application":
      return `Application for ${purpose}`;
    case "confirm":
      return `Confirmation: ${purpose}`;
    case "cancel":
      return `Cancellation: ${purpose}`;
    case "schedule":
      return `Scheduling ${purpose}`;
    default:
      return cap(purpose);
  }
}

function closingLine(p: Parsed): string {
  switch (p.intent) {
    case "request":
      return "Please let me know if this is possible, and if you need anything else from me.";
    case "thanks":
      return "Thanks again — I really appreciate it.";
    case "apology":
      return "I'm sorry for the inconvenience, and I appreciate your understanding.";
    case "followup":
      return "Could you let me know the current status when you have a moment?";
    case "invite":
      return "Please let me know if you can make it.";
    case "application":
      return "I've attached my resume for your consideration. Thank you for your time.";
    case "confirm":
    case "cancel":
    case "schedule":
      return "Please let me know if that works for you.";
    default:
      return "Please let me know if you have any questions.";
  }
}

function email(prompt: string, name: string | null): string {
  const p = parseMessage(prompt);
  const greeting = p.recipient === "there" ? (p.casual ? "Hi there," : "Hello,") : `${p.casual ? "Hi" : "Dear"} ${cap(p.recipient)},`;
  const body = [
    `**Subject:** ${subjectLine(p)}`,
    "",
    greeting,
    "",
    p.casual ? "Hope you're doing well!" : "I hope you are doing well.",
    "",
    mainLine(p),
    ...(p.detail ? [p.detail] : []),
    ...(p.mention ? [p.mention] : []),
    "",
    closingLine(p),
    "",
    p.casual ? "Thanks," : "Best regards,",
    name ?? "[Your name]",
    "",
    `_Tone: ${p.casual ? "casual" : "formal"}. Tell me the recipient's name or any details to add and I'll tighten it up._`,
  ];
  return body.join("\n");
}

function letter(prompt: string, name: string | null): string {
  const p = parseMessage(prompt);
  const who = p.recipient === "there" ? "[Recipient name]" : cap(p.recipient);
  return [
    name ?? "[Your name]",
    "[Your address]",
    "[City, State, ZIP]",
    "[Email] · [Phone]",
    "",
    today(),
    "",
    who,
    "[Title]",
    "[Organization]",
    "[Address]",
    "",
    `Dear ${who},`,
    "",
    `**Re: ${subjectLine(p)}**`,
    "",
    mainLine(p),
    ...(p.detail ? ["", p.detail] : []),
    ...(p.mention ? [p.mention] : []),
    "",
    closingLine(p),
    "",
    "Sincerely,",
    name ?? "[Your name]",
  ].join("\n");
}

function cover(prompt: string, name: string | null): string {
  const m = /\b(?:for|as)\s+(?:a|an|the)?\s*([\w\s/-]{2,50}?)\s+(?:position|role|job)?\s*(?:at|with)\s+([\w\s&.,'-]{2,50}?)(?=[.,;!?]|$)/i.exec(prompt);
  const companyOnly = /\b(?:for|at)\s+([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,4})/.exec(prompt);
  const role = m?.[1]?.trim() ?? "[role]";
  const company = m?.[2]?.trim() ?? companyOnly?.[1]?.trim() ?? "[company]";
  return [
    "Dear Hiring Manager,",
    "",
    `I'm excited to apply for the **${role}** position at **${company}**. [One sentence on your current role and years of experience.]`,
    "",
    "**What I'd bring**",
    "- **[Skill area]** — [accomplishment with a number, e.g. “cut build times 40% by migrating to …”]",
    "- **[Skill area]** — [accomplishment with a number]",
    "- **[Skill area]** — [accomplishment with a number]",
    "",
    `**Why ${company}**`,
    `[One or two sentences on what draws you to their product or mission, and how your experience lines up.]`,
    "",
    "I'd welcome the chance to discuss how I can help. Thank you for your time and consideration.",
    "",
    "Sincerely,",
    name ?? "[Your name]",
    "",
    "_Replace the bracketed parts with real numbers and specifics — that's what makes a cover letter land._",
  ].join("\n");
}

function resume(prompt: string): string {
  const topic = cap(topicOf(prompt));
  return [
    `Here are resume bullet points for **${topic}**, in the “accomplished X, measured by Y, by doing Z” format:`,
    "",
    "- Reduced **[metric]** by **[X%]** by [specific action you took].",
    "- Built **[thing]** that [outcome], cutting [process] from [before] to [after].",
    "- Led a team of **[N]** to deliver [project] [ahead of schedule / under budget].",
    "- Automated [manual process], saving **[N] hours** per [week/month].",
    "- Improved [quality metric] from [before] to [after] by introducing [practice].",
    "- Mentored **[N]** teammates, raising [metric] across the team.",
    "",
    "**Tips:** start each bullet with a strong verb, quantify the result, and keep it to one or two lines.",
  ].join("\n");
}

function essay(prompt: string, evidence: string[]): string {
  const topic = topicOf(prompt);
  const t = cap(topic);
  const points = evidence.length
    ? evidence.slice(0, 4).map((e) => `- ${e}`)
    : [`- The main claim or definition of ${topic}`, "- The strongest evidence or examples", "- Practical implications", "- Limits and open questions"];
  const opening = evidence[0]
    ? `${evidence[0]} This essay examines ${topic} — what it is, why it matters, and where it falls short.`
    : `${t} looks simple until you start pulling the thread. This essay argues that [your main claim], and shows why it matters.`;
  return [
    `## Essay outline: ${t}`,
    "",
    "### 1. Introduction",
    `- **Hook:** open with a striking fact, question or anecdote about ${topic}.`,
    `- **Context:** ${evidence[0] ?? `briefly define ${topic} and why it matters now.`}`,
    "- **Thesis:** state your main argument in one sentence.",
    "",
    "### 2. Background",
    `- How ${topic} came about, and the key terms a reader needs.`,
    "",
    "### 3. Main arguments",
    ...points,
    "",
    "### 4. Counter-arguments",
    "- The strongest objection, and your response to it.",
    "- Cases where the claim doesn't hold.",
    "",
    "### 5. Conclusion",
    "- Restate the thesis in a fresh way, then answer the “so what?”.",
    "",
    `**Draft opening:** ${opening}`,
  ].join("\n");
}

function blog(prompt: string, evidence: string[]): string {
  const topic = topicOf(prompt);
  const t = cap(topic);
  return [
    `## Blog post: ${t}`,
    "",
    "**Title ideas**",
    `1. ${t}: What Nobody Tells You`,
    `2. A Practical Guide to ${t}`,
    `3. ${t} in 5 Minutes`,
    "",
    "**Outline**",
    "1. **Intro (≈100 words)** — the problem the reader has, in their words.",
    `2. **The basics** — what ${topic} is and isn't.`,
    "3. **The method** — three concrete steps, with examples.",
    "4. **Evidence / examples**",
    ...(evidence.length ? evidence.slice(0, 4).map((e) => `   - ${e}`) : ["   - A worked example", "   - A before/after comparison"]),
    "5. **Common mistakes** — what trips people up.",
    "6. **Conclusion + CTA** — the one thing to do next.",
  ].join("\n");
}

const ADJ = ["quiet", "golden", "gentle", "wild", "silver", "tender", "endless", "bright", "soft", "restless"];
const NOUN = ["morning", "river", "shadow", "ember", "ocean", "garden", "window", "mountain", "city", "meadow"];
const IMAGE = [
  "the light that spills across the floor",
  "a river finding its way home",
  "the hush before the rain arrives",
  "the wind that learns each leaf by name",
  "a lantern steady in the dark",
  "the stars that keep their quiet watch",
  "the road that bends but never breaks",
  "the song the water sings to stone",
];
const VERBS = ["waits", "remembers", "wanders", "rises", "glows", "dances", "listens", "blooms"];
const CLOSE = [
  "and I am learning to begin again",
  "and time folds gently into place",
  "and still the best is yet to come",
  "and every mile is worth the way",
  "and nothing here is ever lost",
  "and I will carry it a while",
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function poem(prompt: string): string {
  const topic = topicOf(prompt);
  const t = cap(topic);
  const h = hash(topic.toLowerCase());
  const pick = <T,>(arr: T[], n: number) => arr[(h + n * 7) % arr.length];
  return [
    `${t}, ${pick(ADJ, 1)} and ${pick(ADJ, 2)},`,
    `${pick(IMAGE, 3)},`,
    `you ${pick(VERBS, 4)} where the ${pick(NOUN, 5)} meets the ${pick(NOUN, 6)},`,
    `${pick(CLOSE, 7)}.`,
    "",
    `_A short verse on “${topic}” — tell me a mood or a line to build on and I'll reshape it._`,
  ].join("\n");
}

function syllables(text: string): number {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .reduce((sum, raw) => {
      const w = raw.toLowerCase().replace(/[^a-z]/g, "");
      if (!w) return sum;
      if (w.length <= 3) return sum + 1;
      const trimmed = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
      return sum + ((trimmed.match(/[aeiouy]{1,2}/g) ?? []).length || 1);
    }, 0);
}

function haiku(prompt: string): string {
  const topic = topicOf(prompt);
  const t = cap(topic);
  const h = hash(topic.toLowerCase());
  const firsts = [`${pickWord(ADJ, h)} ${topic}`, `the ${pickWord(NOUN, h)} of ${topic}`, `${topic}, ${pickWord(ADJ, h + 3)}`];
  const seconds = [`${pickWord(IMAGE, h + 1)}`, `where ${pickWord(IMAGE, h + 4)}`, `and ${pickWord(IMAGE, h + 2)}`];
  const thirds = ["and I breathe", "and it is enough", "and time stands still", "and I begin", "and so it goes"];
  const best = (cands: string[], target: number) =>
    cands.map((c) => ({ c, d: Math.abs(syllables(c) - target) })).sort((a, b) => a.d - b.d)[0].c;
  return [best(firsts, 5), best(seconds, 7), best(thirds, 5), "", `_An approximate 5-7-5 haiku on “${topic}”._`].join("\n");
}

function pickWord(arr: string[], n: number): string {
  return arr[n % arr.length];
}

function brainstorm(prompt: string, evidence: string[]): string {
  const topic = topicOf(prompt);
  const t = cap(topic);
  const angles: Array<[string, string]> = [
    [`${t} for beginners`, "a step-by-step starter guide that assumes zero background"],
    [`${t} on a budget`, "the cheapest way to get 80% of the result"],
    [`${t} in 10 minutes a day`, "a small daily habit that compounds"],
    [`${t}: mistakes to avoid`, "the common pitfalls and how to sidestep them"],
    [`Tools & templates for ${topic}`, "a curated stack and ready-to-use templates"],
    [`${t}: case studies`, "two or three real examples with numbers and takeaways"],
    [`${t} with AI`, "where automation helps, and where it doesn't"],
    [`${t} for teams`, "how to do it together without chaos"],
    [`${t}: trends to watch`, "what's changing and what to pay attention to"],
    [`A 30-day ${topic} challenge`, "a concrete plan with weekly milestones"],
  ];
  const out = [`Here are ${angles.length} angles for **${topic}**:`, ""];
  out.push(...angles.map(([a, b], i) => `${i + 1}. **${a}** — ${b}.`));
  if (evidence.length) {
    out.push("", "**What the sources say**", ...evidence.slice(0, 4).map((e) => `- ${e}`));
  }
  return out.join("\n");
}

function social(prompt: string): string {
  const topic = topicOf(prompt);
  const t = cap(topic);
  const tag = topic
    .replace(/[^\w\s]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => `#${w.charAt(0).toUpperCase()}${w.slice(1).toLowerCase()}`)
    .join(" ");
  return [
    "**LinkedIn / long-form post**",
    "",
    `${t} is changing faster than most people notice.`,
    "",
    "Here's what actually matters:",
    "",
    "• Start with the problem, not the tool",
    "• Measure one thing consistently",
    "• Share what didn't work — it builds trust",
    "",
    `What's your experience with ${topic}?`,
    "",
    tag,
    "",
    "---",
    "",
    "**Short post (X / Threads)**",
    "",
    `1/ ${t}: the honest version.`,
    "",
    "2/ Most people over-plan and under-ship. Pick one thing and ship it this week.",
    "",
    "3/ Then measure, adjust, repeat. That's the whole playbook.",
    "",
    tag,
  ].join("\n");
}

function product(prompt: string): string {
  const t = cap(topicOf(prompt));
  return [
    `## ${t}`,
    "",
    "**One-liner:** [What it is] for [who] that [key benefit].",
    "",
    "**Key features**",
    "- **[Feature]** — [benefit in plain language]",
    "- **[Feature]** — [benefit]",
    "- **[Feature]** — [benefit]",
    "",
    "**Why it matters**",
    "[One or two sentences on the problem it removes and how life is different afterwards.]",
    "",
    "**Call to action**",
    "[Start free →]   [Book a demo →]",
  ].join("\n");
}

function bio(prompt: string, name: string | null): string {
  const topic = topicOf(prompt);
  const who = name ?? "[Your name]";
  return [
    `**Short (one line)**`,
    `${who} — [role] helping [audience] [achieve outcome].`,
    "",
    "**Medium (2–3 sentences)**",
    `${who} is [role] with [N] years of experience in ${topic}. [One sentence on a signature achievement.] [One sentence on what you're doing now or looking for.]`,
    "",
    "**Long (paragraph)**",
    `${who} is [role] based in [city]. Over the past [N] years, [what you've built or led], including [highlight with a number]. [What you care about / your approach]. When not [working], [a human detail].`,
  ].join("\n");
}

function agenda(prompt: string): string {
  const t = cap(topicOf(prompt));
  return [
    `## Meeting agenda: ${t}`,
    "",
    `**Date:** ${today()} · **Duration:** 30 min · **Attendees:** [names]`,
    "",
    "1. **Check-in** (2 min)",
    "2. **Goal & context** (5 min) — what we need to decide by the end",
    "3. **Discussion** (15 min)",
    "   - [Topic 1]",
    "   - [Topic 2]",
    "4. **Decisions & next steps** (5 min) — owner and due date for each",
    "5. **Wrap-up** (3 min)",
    "",
    "**Pre-read:** [link]",
  ].join("\n");
}

function speech(prompt: string): string {
  const t = cap(topicOf(prompt));
  return [
    `## Speech outline: ${t}`,
    "",
    "**Opening (30 s)** — a hook: a question, a short story, or a surprising number.",
    "",
    "**Beat 1** — the one idea you want everyone to remember.",
    "**Beat 2** — the story or example that makes it real.",
    "**Beat 3** — the practical takeaway: what to do differently tomorrow.",
    "",
    "**Closing (30 s)** — callback to the opening, plus one clear ask.",
    "",
    "**Delivery:** pause after key lines, keep sentences short, and look at one person per thought.",
  ].join("\n");
}

function story(prompt: string): string {
  const topic = topicOf(prompt);
  const t = cap(topic);
  return [
    `## Short story outline: ${t}`,
    "",
    `**Premise:** [A character] wants [something] because [reason], but [the obstacle].`,
    "",
    "**Act 1 — Setup:** establish the ordinary world and the want.",
    "**Act 2 — Conflict:** the obstacle escalates; a choice forces the character to change.",
    "**Act 3 — Resolution:** the cost is paid, and the new normal is shown.",
    "",
    `**Opening line:** “The first thing [character] noticed about ${topic} was how quiet it was.”`,
    "",
    "_Give me a character, a setting and a mood and I'll draft the full story._",
  ].join("\n");
}

function apology(prompt: string, name: string | null): string {
  const p = parseMessage(prompt);
  const purpose = p.purpose || "[what happened]";
  return [
    "## Apology note",
    "",
    "Dear [Name],",
    "",
    `I'm sorry for ${purpose}. [Acknowledge the impact in one sentence.]`,
    "",
    "Here's what I'm doing differently: [specific action].",
    "",
    "Thank you for your patience and understanding.",
    "",
    "Sincerely,",
    name ?? "[Your name]",
  ].join("\n");
}

function thankyou(prompt: string, name: string | null): string {
  const p = parseMessage(prompt);
  const purpose = p.purpose || "[what they did]";
  return [
    "## Thank-you note",
    "",
    "Dear [Name],",
    "",
    `Thank you so much for ${purpose}. It made a real difference — [specific impact].`,
    "",
    "I really appreciate your time and thoughtfulness.",
    "",
    "Warmly,",
    name ?? "[Your name]",
  ].join("\n");
}

function press(prompt: string): string {
  const t = cap(topicOf(prompt));
  return [
    "## FOR IMMEDIATE RELEASE",
    "",
    `**${t}**`,
    "",
    "**Subhead:** [One sentence with the key benefit or news]",
    "",
    `[CITY, STATE] — ${today()} — [Company] today announced [what], [why it matters]. [One more sentence with a concrete detail or number.]`,
    "",
    "**Key highlights**",
    "- [Highlight 1]",
    "- [Highlight 2]",
    "- [Highlight 3]",
    "",
    "**Quote**",
    "“[Quote from a leader about why this matters],” said [Name], [Title] at [Company].",
    "",
    "**About [Company]**",
    "[Two sentences describing the company.]",
    "",
    "**Media contact:** [Name] · [email] · [phone]",
  ].join("\n");
}

function memo(prompt: string, name: string | null): string {
  const t = cap(topicOf(prompt));
  return [
    "## MEMORANDUM",
    "",
    "**To:** [Recipients]",
    `**From:** ${name ?? "[Your name]"}`,
    `**Date:** ${today()}`,
    `**Subject:** ${t}`,
    "",
    "**Purpose**",
    "[One or two sentences: why you're writing and what you need.]",
    "",
    "**Background**",
    "[What the reader needs to know.]",
    "",
    "**Recommendation / decision needed**",
    "[Your recommendation and the options considered.]",
    "",
    "**Next steps**",
    "",
    "| Action | Owner | Due |",
    "| --- | --- | --- |",
    "| [Action] | [Name] | [Date] |",
  ].join("\n");
}

export function write(kind: WriteKind, prompt: string, ctx: { name: string | null; evidence: string[] }): string {
  const { name, evidence } = ctx;
  switch (kind) {
    case "email":
      return email(prompt, name);
    case "letter":
      return letter(prompt, name);
    case "cover":
      return cover(prompt, name);
    case "resume":
      return resume(prompt);
    case "essay":
      return essay(prompt, evidence);
    case "blog":
      return blog(prompt, evidence);
    case "poem":
      return poem(prompt);
    case "haiku":
      return haiku(prompt);
    case "brainstorm":
      return brainstorm(prompt, evidence);
    case "social":
      return social(prompt);
    case "product":
      return product(prompt);
    case "bio":
      return bio(prompt, name);
    case "agenda":
      return agenda(prompt);
    case "speech":
      return speech(prompt);
    case "story":
      return story(prompt);
    case "apology":
      return apology(prompt, name);
    case "thankyou":
      return thankyou(prompt, name);
    case "press":
      return press(prompt);
    case "memo":
      return memo(prompt, name);
  }
}
