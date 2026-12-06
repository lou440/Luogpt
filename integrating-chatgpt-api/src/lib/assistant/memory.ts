/** Extracts durable facts about the user from what they write. */

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const clean = (s: string) => s.replace(/\s+/g, " ").replace(/[.,;:!?\s]+$/, "").trim();

const NOT_OCCUPATIONS =
  /\b(fan|beginner|expert|person|guy|girl|man|woman|supporter|believer|member|part of|new to|bit of|little|big|huge|terrible|great|big fan)\b/i;

const NAME_STOP = new Set([
  "and", "but", "so", "because", "who", "that", "i", "the", "a", "an", "my", "your", "our", "it", "is", "am", "was",
  "here", "new", "just", "not", "really", "very", "also", "from", "to", "in", "on", "for", "with", "this", "now",
]);

export function extractMemories(prompt: string): string[] {
  const s = prompt.trim();
  if (!s || s.length > 400 || /[?？]\s*$/.test(s)) return [];
  if (/^(?:please\s+)?(?:remember|forget|memorize)\b|^(?:請|幫我)?(?:記住|忘記)/i.test(s)) return [];

  const out: string[] = [];
  let m: RegExpExecArray | null;

  const nameMatch = /\b(?:my name is|i am called|i'm called)\s+([\w'-]+(?:\s+[\w'-]+){0,2})(?=\s+(?:and|but|so|because|who|that|though)\b|[.,;!?]|$)/i.exec(s);
  if (nameMatch) {
    const name = nameMatch[1]
      .split(/\s+/)
      .filter((w) => !NAME_STOP.has(w.toLowerCase()))
      .slice(0, 3)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
    if (name) out.push(`Name: ${name}`);
  }
  if ((m = /\bcall me\s+([A-Za-z][\w'-]*)/.exec(s))) {
    out.push(`Name: ${m[1].charAt(0).toUpperCase()}${m[1].slice(1)}`);
  }
  if ((m = /\bi(?:'m| am)\s+(?:a|an)\s+([^.,;!?]{3,60})/i.exec(s)) && !NOT_OCCUPATIONS.test(m[1])) {
    out.push(`Occupation: ${clean(m[1])}`);
  }
  if ((m = /\bi\s+(?:work|am working)\s+(as|at|for|in)\s+([^.,;!?]{3,60})/i.exec(s))) {
    const prep = m[1].toLowerCase();
    out.push(`Works ${prep === "in" ? "in" : prep} ${clean(m[2])}`);
  }
  if ((m = /\bi\s+(?:live|am based|am located)\s+in\s+([^.,;!?]{3,60})/i.exec(s))) {
    out.push(`Lives in ${clean(m[1])}`);
  }
  if ((m = /\bi\s+(prefer|like|love|enjoy|hate|dislike|avoid)\s+([^.,;!?]{3,80})/i.exec(s))) {
    const map: Record<string, string> = {
      prefer: "Prefers",
      like: "Likes",
      love: "Loves",
      enjoy: "Enjoys",
      hate: "Dislikes",
      dislike: "Dislikes",
      avoid: "Avoids",
    };
    out.push(`${map[m[1].toLowerCase()] ?? "Prefers"} ${clean(m[2])}`);
  }
  if ((m = /\bmy\s+favou?rite\s+([^.,;!?]{2,40}?)\s+is\s+([^.,;!?]{2,60})/i.exec(s))) {
    out.push(`Favorite ${clean(m[1])} is ${clean(m[2])}`);
  }
  if ((m = /\bi(?:'m| am)\s+allergic to\s+([^.,;!?]{3,60})/i.exec(s))) {
    out.push(`Allergic to ${clean(m[1])}`);
  }
  if (
    (m = /\bmy\s+(email|phone|number|address|birthday|goal|project|team|company|job|title|role|school|university|major|hobby|dog|cat|pet)\s+is\s+([^.,;!?]{3,80})/i.exec(s))
  ) {
    out.push(`${cap(m[1])}: ${clean(m[2])}`);
  }

  // Chinese
  if ((m = /(?:我叫|我的名字是|你可以叫我)\s*([^\s，。,.!！?？,]{1,12})/.exec(s))) out.push(`Name: ${m[1]}`);
  if (
    (m = /我是(?:一位|一名|一個|個)?\s*([^\s，。,.!！?？,]{0,6}?(?:工程師|設計師|學生|老師|教師|醫生|醫師|程式設計師|開發者|產品經理|老闆|自由工作者|研究者|作家|畫家|音樂家|律師|會計師|業務|行銷|創業家|上班族|研究生|博士|教授|主播|記者|攝影師|翻譯|顧問|分析師))/.exec(s))
  ) {
    out.push(`Occupation: ${m[1]}`);
  }
  if ((m = /(?:我的職業是|我的工作是)\s*([^\s，。,.!！?？,]{2,20})/.exec(s))) out.push(`Occupation: ${m[1]}`);
  const fav = /我(?:最喜歡|最愛)的?([^，。,.!！?？\n]{1,20}?)是\s*([^，。,.!！?？\n]{1,30})/.exec(s);
  if (fav) {
    out.push(`Favorite ${clean(fav[1])}: ${clean(fav[2])}`);
  } else if ((m = /(?:我最喜歡|我很喜歡|我喜歡|我熱愛|我最愛|我愛吃|我愛喝)\s*([^，。,.!！?？\n]{1,30})/.exec(s))) {
    out.push(`Likes ${clean(m[1].replace(/^的/, ""))}`);
  }
  if ((m = /(?:我住在|我來自|我家在)\s*([^，。,.!！?？\n]{1,20})/.exec(s))) out.push(`Lives in ${clean(m[1])}`);
  if ((m = /我在\s*([^，。,.!！?？\n]{2,20}?)\s*(?:工作|上班)/.exec(s))) out.push(`Works at ${clean(m[1])}`);
  if ((m = /(?:我希望|請你|以後請|回答時請|麻煩你)\s*([^，。,.!！?？\n]{2,40})/.exec(s))) out.push(`Preference: ${clean(m[1])}`);

  return [...new Set(out.map(clean))].filter((x) => x.length >= 4 && x.length <= 160);
}

export function nameFromMemories(memories: string[]): string | null {
  for (const mem of memories) {
    const m = /^Name:\s*(.+)$/i.exec(mem.trim());
    if (m) return m[1].trim();
  }
  return null;
}
