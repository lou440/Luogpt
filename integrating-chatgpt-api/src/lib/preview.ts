/**
 * Turns the code blocks in an assistant reply into a previewable web page.
 * Supports plain HTML/CSS/JS/SVG as well as React (JSX/TSX) and Vue single-file
 * components, which are compiled in the browser from CDN builds.
 */

export interface CodeBlockInfo {
  lang: string;
  code: string;
}

export type PreviewKind = "html" | "react" | "vue" | "svg" | "none";

export interface Preview {
  kind: PreviewKind;
  label: string;
  doc: string | null;
  blocks: CodeBlockInfo[];
}

/** Returns only complete fenced code blocks (a closing fence is required). */
export function extractBlocks(markdown: string): CodeBlockInfo[] {
  const out: CodeBlockInfo[] = [];
  const re = /```([\w#+.-]*)\n?([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(markdown))) {
    out.push({ lang: (m[1] || "text").toLowerCase(), code: m[2].replace(/\n$/, "") });
  }
  return out;
}

const isHtml = (l: string) => l === "html" || l === "htm";
const isCss = (l: string) => l === "css";
const isJs = (l: string) => l === "js" || l === "javascript";
const isReact = (l: string) => l === "jsx" || l === "tsx" || l === "react";
const isVue = (l: string) => l === "vue";

const STORAGE_SHIM = `(function(){try{void window.localStorage.length;}catch(e){var mem={};var s={getItem:function(k){return k in mem?mem[k]:null;},setItem:function(k,v){mem[k]=String(v);},removeItem:function(k){delete mem[k];},clear:function(){for(var k in mem)delete mem[k];},key:function(i){return Object.keys(mem)[i]||null;},get length(){return Object.keys(mem).length;}};try{Object.defineProperty(window,"localStorage",{value:s});Object.defineProperty(window,"sessionStorage",{value:s});}catch(_){}}})();`;

const TAILWIND =
  /\bclass(?:Name)?\s*=\s*["'`][^"'`]*\b(?:flex|grid|inline-flex|items-center|justify-between|justify-center|gap-\d|p[xy]?-\d|m[xy]?-\d|w-full|h-full|text-(?:xs|sm|base|lg|xl|\d?xl|\w+-\d+)|bg-\w+-\d+|rounded(?:-\w+)?|shadow(?:-\w+)?|border(?:-\d)?|grid-cols-\d)\b/;

const TAILWIND_CDN = '<script src="https://cdn.tailwindcss.com"></script>';
const REACT_CDN = [
  '<script src="https://unpkg.com/react@18/umd/react.production.min.js"></script>',
  '<script src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>',
  '<script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>',
].join("\n");
const VUE_CDN = '<script src="https://unpkg.com/vue@3/dist/vue.global.js"></script>';

const safeScript = (js: string) => js.replace(/<\/script/gi, "<\\/script");
const names = (list: string) => list.replace(/\s+as\s+/g, ": ");

/** Rewrites React imports/exports for the in-browser Babel build and mounts the root component. */
function reactify(code: string): string {
  let s = code
    .replace(/^\s*import\s+React\s*,\s*\{([^}]*)\}\s*from\s*['"]react['"];?\s*$/gm, (_, n: string) => `const {${names(n)}} = React;`)
    .replace(/^\s*import\s*\{([^}]*)\}\s*from\s*['"]react['"];?\s*$/gm, (_, n: string) => `const {${names(n)}} = React;`)
    .replace(/^\s*import\s+[^;\n]*from\s*['"][^'"]+['"];?\s*$/gm, "")
    .replace(/export\s+(function|class|const|let|var)\s+/g, "$1 ");
  let root = "";
  s = s.replace(/export\s+default\s+function\s+(\w+)/, (_, n: string) => {
    root = n;
    return `function ${n}`;
  });
  s = s.replace(/export\s+default\s+class\s+(\w+)/, (_, n: string) => {
    root = n;
    return `class ${n}`;
  });
  s = s.replace(/export\s+default\s+(\w+)\s*;?/, (_, n: string) => {
    root = n;
    return "";
  });
  if (!root) root = /(?:function|class|const|let|var)\s+([A-Z]\w*)/.exec(s)?.[1] ?? "";
  const alreadyMounted = /createRoot\s*\(|ReactDOM\.render\s*\(/.test(s);
  const mount = root && !alreadyMounted ? `\nReactDOM.createRoot(document.getElementById("root")).render(React.createElement(${root}));` : "";
  return s + mount;
}

function reactDoc(code: string, css: string, tw: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${tw}<style>${css}</style>
${REACT_CDN}
</head><body><div id="root"></div><script>${STORAGE_SHIM}</script>
<script type="text/babel" data-presets="react,typescript">
${safeScript(reactify(code))}
</script></body></html>`;
}

function vueDoc(sfc: string, tw: string): string {
  const template = /<template[^>]*>([\s\S]*?)<\/template>/i.exec(sfc)?.[1]?.trim() ?? sfc.trim();
  const script = /<script[^>]*>([\s\S]*?)<\/script>/i.exec(sfc)?.[1] ?? "export default {}";
  const style = /<style[^>]*>([\s\S]*?)<\/style>/i.exec(sfc)?.[1] ?? "";
  const s = script
    .replace(/^\s*import\s*\{([^}]*)\}\s*from\s*['"]vue['"];?\s*$/gm, (_, n: string) => `const {${names(n)}} = Vue;`)
    .replace(/^\s*import\s+[^;\n]*from\s*['"][^'"]+['"];?\s*$/gm, "")
    .replace(/export\s+default\s*/, "const __component = ");
  const tpl = template.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${tw}<style>${style}</style>
${VUE_CDN}
</head><body><div id="app"></div><script>${STORAGE_SHIM}</script>
<script>
const { createApp } = Vue;
${safeScript(s)}
createApp({ ...__component, template: \`${tpl}\` }).mount("#app");
</script></body></html>`;
}

function inject(doc: string, head: string, bodyStart: string, bodyEnd: string): string {
  let out = doc;
  if (head) {
    out = /<\/head>/i.test(out)
      ? out.replace(/<\/head>/i, `${head}</head>`)
      : /<html[^>]*>/i.test(out)
        ? out.replace(/(<html[^>]*>)/i, `$1<head><meta charset="utf-8">${head}</head>`)
        : `<head><meta charset="utf-8">${head}</head>${out}`;
  }
  if (bodyStart) {
    out = /<body[^>]*>/i.test(out) ? out.replace(/(<body[^>]*>)/i, `$1${bodyStart}`) : `${bodyStart}${out}`;
  }
  if (bodyEnd) {
    out = /<\/body>/i.test(out) ? out.replace(/<\/body>/i, `${bodyEnd}</body>`) : `${out}${bodyEnd}`;
  }
  return out;
}

/** Builds a self-contained document from the reply's code blocks, or null when nothing is previewable. */
export function buildPreview(blocks: CodeBlockInfo[]): Preview {
  const html = [...blocks].reverse().find((b) => isHtml(b.lang));
  const vue = [...blocks].reverse().find((b) => isVue(b.lang));
  const react = [...blocks].reverse().find((b) => isReact(b.lang));
  const css = blocks.filter((b) => isCss(b.lang)).map((b) => b.code).join("\n");
  const js = blocks.filter((b) => isJs(b.lang)).map((b) => b.code).join("\n;\n");
  const svg = blocks.find((b) => b.lang === "svg");
  const tw = TAILWIND.test([html?.code, vue?.code, react?.code, css].filter(Boolean).join("\n")) ? TAILWIND_CDN : "";

  if (react) return { kind: "react", label: "React", blocks, doc: reactDoc(react.code, css, tw) };
  if (vue) return { kind: "vue", label: "Vue", blocks, doc: vueDoc(vue.code, tw) };

  if (html) {
    const head = `${tw}${css ? `<style>${css}</style>` : ""}`;
    const doc = inject(html.code, head, `<script>${STORAGE_SHIM}</script>`, js ? `<script>${safeScript(js)}</script>` : "");
    return { kind: "html", label: "HTML", blocks, doc };
  }
  if (svg && !css && !js) {
    return {
      kind: "svg",
      label: "SVG",
      blocks,
      doc: `<!doctype html><html><body style="margin:0;display:flex;justify-content:center;align-items:center;height:100vh">${svg.code}</body></html>`,
    };
  }
  if (css || js) {
    return {
      kind: "html",
      label: "HTML",
      blocks,
      doc: `<!doctype html><html><head><meta charset="utf-8">${tw}<style>${css}</style></head><body><div id="app"></div><script>${STORAGE_SHIM}</script><script>${safeScript(js)}</script></body></html>`,
    };
  }
  return { kind: "none", label: "", blocks, doc: null };
}
