"use client";

import { Code2, Download, Eye, RefreshCw, X } from "lucide-react";
import { useMemo, useState } from "react";
import { buildPreview, extractBlocks } from "@/lib/preview";
import type { Message } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CodeBlock } from "./Markdown";
import { IconButton } from "./ui";

interface Props {
  messages: Message[];
  dark: boolean;
  onClose: () => void;
}

/** Right-hand preview for the luo code model: renders the latest HTML/CSS/JS and lists the code. */
export default function PreviewPanel({ messages, dark, onClose }: Props) {
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [nonce, setNonce] = useState(0);

  const lastReply = [...messages].reverse().find((m) => m.role === "assistant" && m.content);
  const blocks = useMemo(() => extractBlocks(lastReply?.content ?? ""), [lastReply?.content]);
  const preview = useMemo(() => buildPreview(blocks), [blocks]);
  const doc = preview.doc;

  const download = () => {
    if (!doc) return;
    const url = URL.createObjectURL(new Blob([doc], { type: "text/html;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "luo-code-preview.html";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <aside className="fixed inset-0 z-40 flex flex-col border-l border-line bg-canvas lg:static lg:z-auto lg:w-[44%] lg:shrink-0">
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-line px-3">
        <div className="flex items-center gap-1 rounded-full bg-surface p-1">
          <button
            type="button"
            onClick={() => setTab("preview")}
            className={cn(
              "flex items-center gap-1.5 rounded-full px-3 py-1 text-sm",
              tab === "preview" ? "bg-canvas text-ink shadow-sm" : "text-ink-soft hover:text-ink"
            )}
          >
            <Eye className="size-3.5" /> 預覽
          </button>
          <button
            type="button"
            onClick={() => setTab("code")}
            className={cn(
              "flex items-center gap-1.5 rounded-full px-3 py-1 text-sm",
              tab === "code" ? "bg-canvas text-ink shadow-sm" : "text-ink-soft hover:text-ink"
            )}
          >
            <Code2 className="size-3.5" /> 程式碼
            {blocks.length > 0 && <span className="text-xs text-ink-faint">{blocks.length}</span>}
          </button>
        </div>

        {preview.label && (
          <span className="hidden rounded-full bg-surface px-2 py-0.5 text-xs text-ink-soft sm:inline">{preview.label}</span>
        )}

        <div className="flex items-center gap-0.5">
          <IconButton onClick={() => setNonce((n) => n + 1)} label="重新載入預覽" disabled={!doc}>
            <RefreshCw className="size-4" />
          </IconButton>
          <IconButton onClick={download} label="下載 HTML" disabled={!doc}>
            <Download className="size-4" />
          </IconButton>
          <IconButton onClick={onClose} label="關閉預覽">
            <X className="size-4" />
          </IconButton>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {tab === "preview" ? (
          doc ? (
            <iframe
              key={nonce}
              title="Preview"
              sandbox="allow-scripts"
              srcDoc={doc}
              className="h-full w-full bg-white"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-8 text-center text-sm text-ink-faint">
              <Eye className="size-6" />
              <p>還沒有可預覽的程式碼。</p>
              <p>請 luo code 寫一個網頁、介面、圖表或動畫，預覽會出現在這裡。</p>
              <p className="text-xs">支援 HTML、CSS、JavaScript、SVG、React（JSX/TSX）、Vue 與 Tailwind。</p>
              {blocks.length > 0 && <p>這個回覆的程式碼不是瀏覽器可執行的類型，請切到「程式碼」分頁查看。</p>}
            </div>
          )
        ) : blocks.length > 0 ? (
          <div className="p-3">
            {blocks.map((b, i) => (
              <CodeBlock key={i} language={b.lang} code={b.code} dark={dark} />
            ))}
          </div>
        ) : (
          <div className="flex h-full items-center justify-center px-8 text-center text-sm text-ink-faint">
            還沒有程式碼。
          </div>
        )}
      </div>
    </aside>
  );
}
