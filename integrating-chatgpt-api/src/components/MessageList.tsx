"use client";

import { ArrowDown, Brain, Check, ChevronDown, Copy, ExternalLink, FileText, Pencil, RotateCcw, ThumbsDown, ThumbsUp, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { speak, stopSpeaking } from "@/hooks/useSpeech";
import type { Attachment, ImageInfo, Message, Source } from "@/lib/types";
import { cn, formatBytes, stripMarkdown } from "@/lib/utils";
import Markdown from "./Markdown";
import { IconButton } from "./ui";

interface Props {
  messages: Message[];
  streaming: boolean;
  statusText: string | null;
  dark: boolean;
  onRegenerate: () => void;
  onEdit: (id: string, content: string) => void;
  onFeedback: (id: string, value: 1 | -1) => void;
}

function Favicon({ domain }: { domain: string }) {
  let h = 0;
  for (let i = 0; i < domain.length; i++) h = (h * 31 + domain.charCodeAt(i)) >>> 0;
  const hue = h % 360;
  return (
    <span
      style={{ backgroundColor: `hsl(${hue} 55% 92%)`, color: `hsl(${hue} 50% 30%)` }}
      className="size-4 shrink-0 rounded-full text-[9px] font-semibold flex items-center justify-center uppercase"
    >
      {domain.replace(/^www\./, "").charAt(0) || "?"}
    </span>
  );
}

function Sources({ sources }: { sources: Source[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 text-xs font-medium text-ink-soft hover:text-ink mb-2"
      >
        Sources
        <span className="rounded-full bg-surface px-1.5 py-0.5 text-[10px]">{sources.length}</span>
      </button>
      <div className="flex flex-wrap gap-1.5">
        {sources.slice(0, 4).map((s) => (
          <a
            key={s.url}
            href={s.url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 rounded-full border border-line px-2.5 py-1 text-xs hover:bg-surface max-w-[210px]"
          >
            <Favicon domain={s.domain} />
            <span className="truncate">{s.domain.replace(/^www\./, "")}</span>
          </a>
        ))}
        {sources.length > 4 && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="rounded-full border border-line px-2.5 py-1 text-xs hover:bg-surface"
          >
            +{sources.length - 4} more
          </button>
        )}
      </div>
      {open && (
        <ul className="mt-2 divide-y divide-line rounded-xl border border-line">
          {sources.map((s, i) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer" className="flex items-start gap-3 p-3 hover:bg-surface">
                <span className="mt-0.5 w-4 text-xs text-ink-faint">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium line-clamp-1">{s.title}</span>
                  <span className="block text-xs text-ink-soft line-clamp-2 mt-0.5">{s.snippet || s.domain}</span>
                </span>
                <ExternalLink className="size-3.5 mt-1 shrink-0 text-ink-faint" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The model's visible thinking process (luoai-sd). Open while thinking, collapsed afterwards. */
function Thinking({ text, live }: { text: string; live: boolean }) {
  const [open, setOpen] = useState(live);
  return (
    <div className="mb-3 overflow-hidden rounded-xl border border-line bg-surface-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-ink-soft hover:text-ink"
      >
        {live ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/robot-thinking.gif" alt="" width={20} height={20} className="size-5 rounded-md" />
        ) : (
          <Brain className="size-3.5" />
        )}
        <span>{live ? "Luo 思考中…" : "Luo 思考過程"}</span>
        <ChevronDown className={cn("ml-auto size-3.5 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="border-t border-line px-3 py-2.5 text-sm leading-6 whitespace-pre-wrap text-ink-soft">{text}</div>
      )}
    </div>
  );
}

function GeneratedImages({ items }: { items: ImageInfo[] }) {
  return (
    <div className="my-3 space-y-3">
      {items.map((img, i) => (
        <figure key={i} className="overflow-hidden rounded-2xl border border-line">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img.url} alt={img.prompt} className="max-h-[560px] w-full bg-surface object-contain" />
          <figcaption className="flex items-center justify-between gap-3 px-3 py-2 text-xs text-ink-soft">
            <span className="truncate">{img.prompt}</span>
            <a href={img.url} download={`luoai-image-${i + 1}.jpg`} className="shrink-0 underline hover:text-ink">
              下載
            </a>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

function Attachments({ items }: { items: Attachment[] }) {
  if (!items.length) return null;
  return (
    <div className="mb-2 flex flex-wrap justify-end gap-2">
      {items.map((a) =>
        a.kind === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={a.id} src={a.content} alt={a.name} className="max-h-44 rounded-2xl border border-line object-cover" />
        ) : (
          <div key={a.id} className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-3 py-2 text-sm">
            <FileText className="size-4 text-ink-soft" />
            <span className="max-w-[180px] truncate">{a.name}</span>
            <span className="text-xs text-ink-faint">{formatBytes(a.size)}</span>
          </div>
        )
      )}
    </div>
  );
}

function UserMessage({ message, onEdit }: { message: Message; onEdit: (id: string, content: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(message.content);
  const [copied, setCopied] = useState(false);

  const copy = () => {
    navigator.clipboard?.writeText(message.content).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  if (editing) {
    return (
      <div className="flex flex-col items-end">
        <Attachments items={message.attachments} />
        <div className="w-full max-w-[92%] sm:max-w-[75%] rounded-3xl bg-surface p-3">
          <textarea
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={Math.min(10, text.split("\n").length + 1)}
            className="w-full resize-none bg-transparent outline-none text-[16px] leading-7"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setText(message.content);
                setEditing(false);
              }}
              className="rounded-full border border-line bg-canvas px-3.5 py-1.5 text-sm hover:bg-surface-3"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!text.trim()) return;
                setEditing(false);
                onEdit(message.id, text);
              }}
              className="rounded-full bg-accent text-accent-fg px-3.5 py-1.5 text-sm"
            >
              Send
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex flex-col items-end">
      <Attachments items={message.attachments} />
      {message.content && (
        <div className="max-w-[92%] sm:max-w-[75%] rounded-3xl bg-surface px-5 py-3 text-[16px] leading-7 whitespace-pre-wrap break-words">
          {message.content}
        </div>
      )}
      <div className="mt-1 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        <IconButton onClick={copy} label={copied ? "Copied" : "Copy"} className="size-8">
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        </IconButton>
        <IconButton
          onClick={() => {
            setText(message.content);
            setEditing(true);
          }}
          label="Edit message"
          className="size-8"
        >
          <Pencil className="size-4" />
        </IconButton>
      </div>
    </div>
  );
}

function AssistantMessage({
  message,
  isLast,
  streaming,
  statusText,
  dark,
  onRegenerate,
  onFeedback,
}: {
  message: Message;
  isLast: boolean;
  streaming: boolean;
  statusText: string | null;
  dark: boolean;
  onRegenerate: () => void;
  onFeedback: (id: string, value: 1 | -1) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const busy = !!message.pending && streaming;

  const copy = () => {
    navigator.clipboard?.writeText(message.content).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const readAloud = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    speak(stripMarkdown(message.content).slice(0, 1800), () => setSpeaking(false));
  };

  useEffect(() => () => stopSpeaking(), []);

  return (
    <div className="group">
      {message.reasoning && <Thinking text={message.reasoning} live={busy} />}
      {message.sources.length > 0 && <Sources sources={message.sources} />}
      {message.images?.length > 0 && <GeneratedImages items={message.images} />}
      {message.content ? (
        <Markdown content={message.content} dark={dark} />
      ) : busy ? (
        <div className="flex items-center gap-3 py-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/robot-thinking.gif" alt="" width={72} height={72} className="size-[72px] rounded-2xl" />
          <span className="text-[15px] text-ink-soft">{statusText ?? "思考中…"}</span>
        </div>
      ) : null}

      {message.error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{message.error}</p>}
      {message.stopped && !message.content && <p className="text-sm text-ink-faint">Response stopped.</p>}

      {!busy && message.content && (
        <div className="mt-2 -ml-2 flex items-center gap-0.5 text-ink-soft opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <IconButton onClick={copy} label={copied ? "Copied" : "Copy"} className="size-8">
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          </IconButton>
          <IconButton
            onClick={() => onFeedback(message.id, 1)}
            label="Good response"
            active={message.feedback === 1}
            className="size-8"
          >
            <ThumbsUp className="size-4" />
          </IconButton>
          <IconButton
            onClick={() => onFeedback(message.id, -1)}
            label="Bad response"
            active={message.feedback === -1}
            className="size-8"
          >
            <ThumbsDown className="size-4" />
          </IconButton>
          {isLast && (
            <IconButton onClick={onRegenerate} label="Regenerate" className="size-8">
              <RotateCcw className="size-4" />
            </IconButton>
          )}
          <IconButton onClick={readAloud} label={speaking ? "Stop reading" : "Read aloud"} active={speaking} className="size-8">
            <Volume2 className="size-4" />
          </IconButton>
        </div>
      )}
    </div>
  );
}

export default function MessageList({ messages, streaming, statusText, dark, onRegenerate, onEdit, onFeedback }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const firstIdRef = useRef<string | null>(null);
  const [showDown, setShowDown] = useState(false);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickRef.current = dist < 100;
    setShowDown(dist > 240);
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const first = messages[0]?.id ?? null;
    if (first !== firstIdRef.current) {
      firstIdRef.current = first;
      stickRef.current = true;
    }
    if (stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, statusText]);

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickRef.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  };

  return (
    <div className="relative flex-1 min-h-0">
      <div ref={scrollRef} onScroll={onScroll} className="h-full overflow-y-auto px-4">
        <div className="max-w-[772px] mx-auto py-6 space-y-7">
          {messages.map((m, i) =>
            m.role === "user" ? (
              <UserMessage key={m.id} message={m} onEdit={onEdit} />
            ) : (
              <AssistantMessage
                key={m.id}
                message={m}
                isLast={i === messages.length - 1}
                streaming={streaming}
                statusText={statusText}
                dark={dark}
                onRegenerate={onRegenerate}
                onFeedback={onFeedback}
              />
            )
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={scrollToBottom}
        aria-label="Scroll to bottom"
        className={cn(
          "absolute bottom-4 left-1/2 -translate-x-1/2 size-9 rounded-full border border-line bg-canvas shadow-md flex items-center justify-center text-ink-soft hover:text-ink transition-opacity",
          showDown ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
      >
        <ArrowDown className="size-4" />
      </button>
    </div>
  );
}
