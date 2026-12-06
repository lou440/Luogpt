"use client";

import { Check, Copy } from "lucide-react";
import { Highlight, themes, type Language } from "prism-react-renderer";
import { memo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const SUPPORTED = new Set([
  "markup", "html", "xml", "svg", "bash", "shell", "sh", "c", "cpp", "css", "javascript", "js", "jsx", "typescript", "ts", "tsx",
  "coffeescript", "diff", "git", "go", "graphql", "handlebars", "json", "less", "makefile", "markdown", "md", "objectivec",
  "ocaml", "python", "py", "reason", "sass", "scss", "sql", "stylus", "wasm", "yaml", "yml", "plain",
]);

export function CodeBlock({ language, code, dark }: { language: string; code: string; dark: boolean }) {
  const [copied, setCopied] = useState(false);
  const lang = SUPPORTED.has(language.toLowerCase()) ? language.toLowerCase() : "plain";

  const copy = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="my-4 rounded-xl overflow-hidden border border-line bg-[#f9f9f9] dark:bg-[#1a1a1a]">
      <div className="flex items-center justify-between px-4 py-2 text-xs text-ink-soft border-b border-line">
        <span className="lowercase">{language}</span>
        <button type="button" onClick={copy} className="flex items-center gap-1.5 hover:text-ink transition-colors">
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "Copied" : "Copy code"}
        </button>
      </div>
      <Highlight theme={dark ? themes.vsDark : themes.github} code={code} language={lang as Language}>
        {({ tokens, getLineProps, getTokenProps }) => (
          <pre className="p-4 overflow-x-auto text-[13.5px] leading-6 font-mono">
            {tokens.map((line, i) => (
              <div key={i} {...getLineProps({ line })}>
                {line.map((token, j) => (
                  <span key={j} {...getTokenProps({ token })} />
                ))}
              </div>
            ))}
          </pre>
        )}
      </Highlight>
    </div>
  );
}

function MarkdownInner({ content, dark }: { content: string; dark: boolean }) {
  return (
    <div className="text-[16px] leading-7 break-words [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p className="my-3">{children}</p>,
          h1: ({ children }) => <h1 className="text-2xl font-semibold mt-6 mb-3">{children}</h1>,
          h2: ({ children }) => <h2 className="text-xl font-semibold mt-6 mb-2.5">{children}</h2>,
          h3: ({ children }) => <h3 className="text-lg font-semibold mt-5 mb-2">{children}</h3>,
          h4: ({ children }) => <h4 className="font-semibold mt-4 mb-1.5">{children}</h4>,
          ul: ({ children }) => <ul className="my-3 pl-6 list-disc space-y-1.5">{children}</ul>,
          ol: ({ children }) => <ol className="my-3 pl-6 list-decimal space-y-1.5">{children}</ol>,
          li: ({ children }) => <li className="pl-0.5">{children}</li>,
          blockquote: ({ children }) => <blockquote className="my-3 border-l-4 border-line-strong pl-4 text-ink-soft">{children}</blockquote>,
          hr: () => <hr className="my-5 border-line" />,
          a: ({ href, children }) => {
            const text = String(children);
            const external = !!href && /^https?:\/\//.test(href);
            if (external && /^\d{1,2}$/.test(text)) {
              return (
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  title="Open source"
                  className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 mx-0.5 -translate-y-px rounded-full bg-surface text-[11px] font-medium text-ink-soft hover:bg-surface-3 hover:text-ink no-underline align-middle"
                >
                  {text}
                </a>
              );
            }
            return (
              <a
                href={href}
                target={external ? "_blank" : undefined}
                rel={external ? "noreferrer" : undefined}
                className="underline underline-offset-2 hover:text-ink-soft"
              >
                {children}
              </a>
            );
          },
          table: ({ children }) => (
            <div className="my-4 overflow-x-auto">
              <table className="w-full border-collapse text-sm">{children}</table>
            </div>
          ),
          th: ({ children }) => <th className="border border-line px-3 py-2 text-left font-semibold bg-surface-2">{children}</th>,
          td: ({ children }) => <td className="border border-line px-3 py-2 align-top">{children}</td>,
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children, node: _node, ...props }) => {
            const text = String(children ?? "");
            const match = /language-([\w-]+)/.exec(className ?? "");
            const isBlock = !!match || text.includes("\n");
            if (!isBlock) {
              return (
                <code className="rounded-md bg-surface px-1.5 py-0.5 text-[0.9em] font-mono" {...props}>
                  {children}
                </code>
              );
            }
            return <CodeBlock language={match?.[1] ?? "text"} code={text.replace(/\n$/, "")} dark={dark} />;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

const Markdown = memo(MarkdownInner);
export default Markdown;
