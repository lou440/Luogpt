"use client";

import { ArrowUp, AudioLines, CircleDashed, Download, FileText, Globe, Mic, MoreHorizontal, Plus, Square, Telescope, Trash2, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from "react";
import { useClickOutside } from "@/hooks/useClickOutside";
import type { Attachment, Mode } from "@/lib/types";
import { cn, formatBytes, uid } from "@/lib/utils";

interface Props {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onStop: () => void;
  streaming: boolean;
  mode: Mode;
  onModeChange: (m: Mode) => void;
  attachments: Attachment[];
  onAttachmentsChange: (a: Attachment[]) => void;
  listening: boolean;
  onToggleDictation: () => void;
  speechSupported: boolean;
  onVoiceMode: () => void;
  temporary: boolean;
  onExportChat: () => void;
  onClearChat: () => void;
  hasMessages: boolean;
  autoFocus?: boolean;
}

const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|jsonl|yaml|yml|xml|html|htm|css|scss|js|jsx|ts|tsx|mjs|cjs|py|rb|go|rs|java|kt|swift|c|h|cpp|hpp|cs|php|sh|bash|zsh|sql|graphql|log|ini|toml|env|conf|vue|svelte|r|lua|pl|dockerfile|gitignore)$/i;

function isTextFile(file: File): boolean {
  return file.type.startsWith("text/") || ["application/json", "application/xml", "application/javascript", "application/x-yaml"].includes(file.type) || TEXT_EXT.test(file.name);
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function ToolPill({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "h-9 shrink-0 rounded-full border px-3.5 text-sm flex items-center gap-2 transition-colors",
        active ? "bg-accent text-accent-fg border-accent" : "border-line text-ink hover:bg-surface"
      )}
    >
      {icon}
      {children}
    </button>
  );
}

export default function Composer({
  value,
  onChange,
  onSend,
  onStop,
  streaming,
  mode,
  onModeChange,
  attachments,
  onAttachmentsChange,
  listening,
  onToggleDictation,
  speechSupported,
  onVoiceMode,
  temporary,
  onExportChat,
  onClearChat,
  hasMessages,
  autoFocus,
}: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  useClickOutside(menuRef, () => setMenuOpen(false));

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value]);

  useEffect(() => {
    if (autoFocus) textareaRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const addFiles = async (files: File[]) => {
    const next: Attachment[] = [];
    let room = 5 - attachments.length;
    for (const file of files) {
      if (room <= 0) {
        setNotice("You can attach up to 5 files per message.");
        break;
      }
      if (file.type.startsWith("image/")) {
        if (file.size > 3 * 1024 * 1024) {
          setNotice(`${file.name} is larger than 3 MB.`);
          continue;
        }
        next.push({ id: uid(), name: file.name, type: file.type, size: file.size, kind: "image", content: await readAsDataUrl(file) });
        room--;
      } else if (isTextFile(file)) {
        const text = (await file.text()).slice(0, 60000);
        next.push({ id: uid(), name: file.name, type: file.type || "text/plain", size: file.size, kind: "text", content: text, truncated: file.size > 60000 });
        room--;
      } else {
        setNotice(`${file.name} isn't supported — attach text, code or image files (paste PDF text instead).`);
      }
    }
    if (next.length) onAttachmentsChange([...attachments, ...next]);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!streaming) onSend();
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData.files);
    if (files.some((f) => f.type.startsWith("image/"))) {
      e.preventDefault();
      void addFiles(files);
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) void addFiles(Array.from(e.dataTransfer.files));
  };

  const hasContent = value.trim().length > 0 || attachments.length > 0;

  return (
    <div className="w-full max-w-[772px] mx-auto">
      {notice && <p className="mb-2 text-center text-xs text-ink-soft">{notice}</p>}
      {temporary && (
        <div className="mb-2.5 flex justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs text-ink-soft">
            <CircleDashed className="size-3.5" />
            Temporary chat — not saved to history or memory
          </span>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "relative rounded-[26px] border bg-canvas transition-shadow",
          "shadow-[var(--composer-shadow)] focus-within:shadow-[var(--composer-shadow-focus)]",
          dragging ? "border-ink-faint" : "border-line"
        )}
      >
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-4 pt-3.5">
            {attachments.map((a) => (
              <div key={a.id} className="relative group">
                {a.kind === "image" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.content} alt={a.name} className="size-16 rounded-xl border border-line object-cover" />
                ) : (
                  <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-3 py-2 text-sm">
                    <FileText className="size-4 text-ink-soft" />
                    <div className="max-w-[150px]">
                      <div className="truncate">{a.name}</div>
                      <div className="text-[11px] text-ink-faint">{formatBytes(a.size)}</div>
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${a.name}`}
                  onClick={() => onAttachmentsChange(attachments.filter((x) => x.id !== a.id))}
                  className="absolute -right-1.5 -top-1.5 size-5 rounded-full bg-accent text-accent-fg flex items-center justify-center shadow"
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          placeholder="Ask anything"
          rows={1}
          aria-label="Message"
          className="block w-full resize-none bg-transparent px-5 pt-4 pb-2 text-[16px] leading-6 outline-none placeholder:text-ink-faint max-h-[220px]"
        />

        <div className="flex items-center justify-between gap-2 px-3 pb-3 pt-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <input
              ref={fileRef}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files?.length) void addFiles(Array.from(e.target.files));
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Attach files"
              title="Attach files or images"
              className="size-9 shrink-0 rounded-full border border-line flex items-center justify-center text-ink hover:bg-surface transition-colors"
            >
              <Plus className="size-5" />
            </button>
            <ToolPill active={mode === "search"} onClick={() => onModeChange(mode === "search" ? "chat" : "search")} icon={<Globe className="size-4" />}>
              Search
            </ToolPill>
            <ToolPill
              active={mode === "research"}
              onClick={() => onModeChange(mode === "research" ? "chat" : "research")}
              icon={<Telescope className="size-4" />}
            >
              <span className="hidden sm:inline">Deep </span>research
            </ToolPill>
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="More options"
                className="size-9 shrink-0 rounded-full border border-line flex items-center justify-center text-ink hover:bg-surface transition-colors"
              >
                <MoreHorizontal className="size-5" />
              </button>
              {menuOpen && (
                <div className="absolute left-0 bottom-full mb-2 z-50 w-52 rounded-2xl border border-line bg-canvas p-1.5 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      fileRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm hover:bg-surface"
                  >
                    <Plus className="size-4" /> Add files or images
                  </button>
                  <button
                    type="button"
                    disabled={!hasMessages}
                    onClick={() => {
                      setMenuOpen(false);
                      onExportChat();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm hover:bg-surface disabled:opacity-40"
                  >
                    <Download className="size-4" /> Export chat as Markdown
                  </button>
                  <button
                    type="button"
                    disabled={!hasMessages}
                    onClick={() => {
                      setMenuOpen(false);
                      onClearChat();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-red-600 hover:bg-surface disabled:opacity-40 dark:text-red-400"
                  >
                    <Trash2 className="size-4" /> Clear chat
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleDictation}
              disabled={!speechSupported}
              aria-label={listening ? "Stop dictation" : "Dictate"}
              title={speechSupported ? (listening ? "Stop dictation" : "Dictate") : "Dictation isn't supported in this browser"}
              className={cn(
                "size-9 shrink-0 rounded-full border flex items-center justify-center transition-colors disabled:opacity-40",
                listening ? "bg-accent text-accent-fg border-accent" : "border-line text-ink hover:bg-surface"
              )}
            >
              <Mic className="size-5" />
            </button>
            {streaming ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop generating"
                className="size-9 shrink-0 rounded-full bg-accent text-accent-fg flex items-center justify-center"
              >
                <Square className="size-3.5 fill-current" />
              </button>
            ) : hasContent ? (
              <button
                type="button"
                onClick={onSend}
                aria-label="Send message"
                className="size-9 shrink-0 rounded-full bg-accent text-accent-fg flex items-center justify-center"
              >
                <ArrowUp className="size-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onVoiceMode}
                disabled={!speechSupported}
                aria-label="Start voice mode"
                title={speechSupported ? "Voice mode" : "Voice mode isn't supported in this browser"}
                className="size-9 shrink-0 rounded-full bg-accent text-accent-fg flex items-center justify-center disabled:opacity-40"
              >
                <AudioLines className="size-5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
