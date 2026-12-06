/**
 * Safe arithmetic evaluator (recursive-descent parser, no eval) plus a
 * natural-language layer that turns "what is 15% of 240?" into an expression.
 */

type TokenType = "num" | "op" | "fn" | "const" | "lparen" | "rparen" | "fact";
interface Token {
  t: TokenType;
  v: string;
}

function factorial(n: number): number {
  if (n < 0 || !Number.isInteger(n)) throw new Error("Factorial needs a non-negative whole number");
  if (n > 170) throw new Error("That factorial is too large to compute");
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

const FUNCS: Record<string, (...a: number[]) => number> = {
  sin: (a) => Math.sin(a),
  cos: (a) => Math.cos(a),
  tan: (a) => Math.tan(a),
  asin: (a) => Math.asin(a),
  acos: (a) => Math.acos(a),
  atan: (a) => Math.atan(a),
  sind: (a) => Math.sin((a * Math.PI) / 180),
  cosd: (a) => Math.cos((a * Math.PI) / 180),
  tand: (a) => Math.tan((a * Math.PI) / 180),
  sqrt: (a) => Math.sqrt(a),
  cbrt: (a) => Math.cbrt(a),
  ln: (a) => Math.log(a),
  log: (a) => Math.log10(a),
  log2: (a) => Math.log2(a),
  exp: (a) => Math.exp(a),
  abs: (a) => Math.abs(a),
  round: (a) => Math.round(a),
  floor: (a) => Math.floor(a),
  ceil: (a) => Math.ceil(a),
  sign: (a) => Math.sign(a),
  min: (...a) => Math.min(...a),
  max: (...a) => Math.max(...a),
  pow: (a, b) => Math.pow(a, b),
  mod: (a, b) => a % b,
  fact: (a) => factorial(a),
};

const CONSTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  phi: (1 + Math.sqrt(5)) / 2,
};

function tokenize(expr: string): Token[] | null {
  const tokens: Token[] = [];
  const s = expr.replace(/\*\*/g, "^");
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const m = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(s.slice(i));
      if (!m) return null;
      tokens.push({ t: "num", v: m[0] });
      i += m[0].length;
      continue;
    }
    if (/[a-z]/i.test(c)) {
      const m = /^[a-z]+/i.exec(s.slice(i))!;
      const w = m[0].toLowerCase();
      i += m[0].length;
      if (w in CONSTS) tokens.push({ t: "const", v: w });
      else if (w in FUNCS) tokens.push({ t: "fn", v: w });
      else return null;
      continue;
    }
    if ("+-*/^%,".includes(c)) {
      tokens.push({ t: "op", v: c });
      i++;
      continue;
    }
    if (c === "(" || c === "[") {
      tokens.push({ t: "lparen", v: c });
      i++;
      continue;
    }
    if (c === ")" || c === "]") {
      tokens.push({ t: "rparen", v: c });
      i++;
      continue;
    }
    if (c === "!") {
      tokens.push({ t: "fact", v: c });
      i++;
      continue;
    }
    if (c === "×") {
      tokens.push({ t: "op", v: "*" });
      i++;
      continue;
    }
    if (c === "÷") {
      tokens.push({ t: "op", v: "/" });
      i++;
      continue;
    }
    if (c === "−") {
      tokens.push({ t: "op", v: "-" });
      i++;
      continue;
    }
    if (c === "π") {
      tokens.push({ t: "const", v: "pi" });
      i++;
      continue;
    }
    return null;
  }
  return tokens;
}

class Parser {
  private i = 0;
  constructor(private tokens: Token[]) {}

  parse(): number {
    const v = this.expr();
    if (this.i < this.tokens.length) throw new Error("Unexpected token");
    return v;
  }

  private peek(): Token | undefined {
    return this.tokens[this.i];
  }

  private expr(): number {
    let v = this.term();
    for (;;) {
      const t = this.peek();
      if (t && t.t === "op" && (t.v === "+" || t.v === "-")) {
        this.i++;
        const r = this.term();
        v = t.v === "+" ? v + r : v - r;
      } else return v;
    }
  }

  private term(): number {
    let v = this.power();
    for (;;) {
      const t = this.peek();
      if (t && t.t === "op" && (t.v === "*" || t.v === "/" || t.v === "%")) {
        this.i++;
        const r = this.power();
        if (t.v === "*") v *= r;
        else if (t.v === "/") {
          if (r === 0) throw new Error("Division by zero");
          v /= r;
        } else v %= r;
      } else return v;
    }
  }

  private power(): number {
    const base = this.unary();
    const t = this.peek();
    if (t && t.t === "op" && t.v === "^") {
      this.i++;
      return Math.pow(base, this.power());
    }
    return base;
  }

  private unary(): number {
    const t = this.peek();
    if (t && t.t === "op" && (t.v === "-" || t.v === "+")) {
      this.i++;
      const v = this.unary();
      return t.v === "-" ? -v : v;
    }
    return this.postfix();
  }

  private postfix(): number {
    let v = this.primary();
    for (;;) {
      const t = this.peek();
      if (!t) return v;
      if (t.t === "fact") {
        this.i++;
        v = factorial(v);
        continue;
      }
      if (t.t === "op" && t.v === "%") {
        const n = this.tokens[this.i + 1];
        const startsValue =
          n &&
          (n.t === "num" ||
            n.t === "const" ||
            n.t === "fn" ||
            n.t === "lparen" ||
            (n.t === "op" && (n.v === "-" || n.v === "+")));
        if (!startsValue) {
          this.i++;
          v = v / 100;
          continue;
        }
      }
      return v;
    }
  }

  private primary(): number {
    const t = this.peek();
    if (!t) throw new Error("Unexpected end");
    if (t.t === "num") {
      this.i++;
      return parseFloat(t.v);
    }
    if (t.t === "const") {
      this.i++;
      return CONSTS[t.v];
    }
    if (t.t === "fn") {
      this.i++;
      const args: number[] = [];
      if (this.peek()?.t === "lparen") {
        this.i++;
        if (this.peek()?.t !== "rparen") {
          args.push(this.expr());
          for (;;) {
            const n = this.peek();
            if (n && n.t === "op" && n.v === ",") {
              this.i++;
              args.push(this.expr());
            } else break;
          }
        }
        if (this.peek()?.t !== "rparen") throw new Error("Missing )");
        this.i++;
      } else {
        args.push(this.unary());
      }
      return FUNCS[t.v](...args);
    }
    if (t.t === "lparen") {
      this.i++;
      const v = this.expr();
      if (this.peek()?.t !== "rparen") throw new Error("Missing )");
      this.i++;
      return v;
    }
    throw new Error("Unexpected token");
  }
}

export function evaluate(expr: string): number {
  const tokens = tokenize(expr);
  if (!tokens || tokens.length === 0) throw new Error("Not an expression");
  const value = new Parser(tokens).parse();
  if (!Number.isFinite(value)) throw new Error("Result is not a finite number");
  return value;
}

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return "undefined";
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return n.toLocaleString("en-US");
  const rounded = Number(n.toPrecision(10));
  return rounded.toLocaleString("en-US", { maximumFractionDigits: 10 });
}

const NUM = "(\\([^()]*\\)|-?\\d*\\.?\\d+)";

function normalizeMath(input: string): string {
  let s = input.toLowerCase().trim();
  s = s.replace(/(\d),(\d{3})(?!\d)/g, "$1$2").replace(/(\d),(\d{3})(?!\d)/g, "$1$2");
  s = s.replace(/^(?:hey|ok|okay|so|please|can you|could you|would you|help me( to)?)\s+/i, "");
  s = s.replace(/^(?:what(?:'s| is| are)|how much is|how many is|calculate|compute|evaluate|work out|figure out|find|tell me|solve|give me)\s+/i, "");
  s = s.replace(/[\s?=]+$/, "");
  s = s
    .replace(/\b(?:plus|add)\b/g, "+")
    .replace(/\b(?:minus|subtract|less)\b/g, "-")
    .replace(/\b(?:times|multiplied by|multiply(?: by)?)\b/g, "*")
    .replace(/\b(?:divided by|divide(?: by)?|over)\b/g, "/")
    .replace(/\b(?:to the power of|raised to(?: the power of)?|power of)\b/g, "^")
    .replace(/\bmodulo\b|\bmod\b/g, "%")
    .replace(/(\d)\s*x\s*(\d)/g, "$1*$2");
  s = s.replace(new RegExp(`(\\d*\\.?\\d+)\\s*(?:%|percent)\\s+off\\s+(?:of\\s+)?(\\d*\\.?\\d+)`, "g"), "($2*(1-$1/100))");
  s = s.replace(new RegExp(`(\\d*\\.?\\d+)\\s*(?:%|percent)\\s+of\\s+(\\d*\\.?\\d+)`, "g"), "(($1/100)*$2)");
  s = s.replace(new RegExp(`\\b(?:the\\s+)?square root of\\s+${NUM}`, "g"), "sqrt($1)");
  s = s.replace(new RegExp(`\\b(?:the\\s+)?cube root of\\s+${NUM}`, "g"), "cbrt($1)");
  s = s.replace(new RegExp(`\\b(?:the\\s+)?factorial of\\s+${NUM}`, "g"), "fact($1)");
  s = s.replace(new RegExp(`\\b(?:the\\s+)?(?:natural\\s+)?log(?:arithm)? of\\s+${NUM}`, "g"), "log($1)");
  s = s.replace(new RegExp(`${NUM}\\s*squared\\b`, "g"), "($1)^2");
  s = s.replace(new RegExp(`${NUM}\\s*cubed\\b`, "g"), "($1)^3");
  s = s.replace(new RegExp(`\\bhalf of\\s+${NUM}`, "g"), "($1/2)");
  s = s.replace(new RegExp(`\\bdouble\\s+${NUM}`, "g"), "($1*2)");
  s = s.replace(new RegExp(`\\btriple\\s+${NUM}`, "g"), "($1*3)");
  s = s.replace(/(\d)\s*\(/g, "$1*(").replace(/\)\s*\(/g, ")*(").replace(/\)\s*(\d)/g, "*$1");
  return s.replace(/\s+/g, " ").trim();
}

function parseCoef(s: string): number {
  const t = s.replace(/\s+/g, "");
  if (t === "" || t === "+") return 1;
  if (t === "-") return -1;
  return parseFloat(t);
}

/** Solves simple one-variable linear equations such as "2x + 3 = 7". */
function solveLinear(input: string): { display: string; x: number } | null {
  const m =
    /^\s*(?:solve(?:\s+for\s+x)?|find\s+x|what\s+is\s+x(?:\s+if)?)\s*[:,]?\s*([+-]?\s*\d*\.?\d*)\s*x\s*([+-]\s*\d*\.?\d*)?\s*=\s*([+-]?\s*\d*\.?\d*)\s*\??\s*$/i.exec(
      input
    );
  if (!m) return null;
  const a = parseCoef(m[1]);
  if (!a || !Number.isFinite(a)) return null;
  const b = m[2] ? parseFloat(m[2].replace(/\s+/g, "")) : 0;
  const c = parseFloat(m[3].replace(/\s+/g, ""));
  if (!Number.isFinite(b) || !Number.isFinite(c)) return null;
  const clean = (v: string) => v.replace(/\s+/g, "");
  return { display: `${clean(m[1])}x${m[2] ? clean(m[2]) : ""} = ${clean(m[3])}`, x: (c - b) / a };
}

function computeOne(part: string): { display: string; value: number; error?: string } | null {
  const display = part
    .trim()
    .replace(/^(?:what(?:'s| is| are)|how much is|calculate|compute|evaluate|work out|figure out|find|tell me|solve)\s+/i, "")
    .replace(/[\s?=]+$/, "")
    .trim();
  const norm = normalizeMath(part);
  if (!norm || !/\d/.test(norm)) return null;
  if (!/[+\-*/^%!]|sqrt|cbrt|log|ln|sin|cos|tan|fact|exp|abs|pow|pi/.test(norm)) return null;
  try {
    return { display: display.length > 60 ? display.slice(0, 57) + "…" : display || norm, value: evaluate(norm) };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (msg === "Division by zero") return { display: display || norm, value: NaN, error: "Division by zero is undefined." };
    return null;
  }
}

export function tryMath(input: string): string | null {
  const lin = solveLinear(input);
  if (lin) return `${lin.display}\n\n**x = ${formatNumber(lin.x)}**`;

  const parts = input
    .split(/\s*(?:;|\n|\band\b|\bthen\b)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length > 1 && parts.length <= 6) {
    const results = parts.map(computeOne);
    if (results.every((r) => r !== null)) {
      return results
        .map((r) => (r!.error ? `${r!.display}: ${r!.error}` : `${r!.display} = **${formatNumber(r!.value)}**`))
        .join("\n\n");
    }
  }

  const one = computeOne(input);
  if (!one) return null;
  if (one.error) return `${one.display}: ${one.error}`;
  return `${one.display} = **${formatNumber(one.value)}**`;
}
