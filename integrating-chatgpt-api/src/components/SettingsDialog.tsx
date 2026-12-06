"use client";

import { Cloud, Download, KeyRound, Link2, Monitor, Moon, Plus, Sun, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { AppSettings, Memory, ModelInfo } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Modal } from "./ui";

type Theme = "light" | "dark" | "system";

interface Props {
  open: boolean;
  onClose: () => void;
  theme: Theme;
  onThemeChange: (t: Theme) => void;
  models: ModelInfo[];
  model: string;
  onModelChange: (id: string) => void;
  settings: AppSettings;
  onSettingsChange: (s: AppSettings) => void;
  openaiConfigured: boolean;
  onClearAllChats: () => void;
  canInstall: boolean;
  onInstall: () => void;
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {description && <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export default function SettingsDialog({
  open,
  onClose,
  theme,
  onThemeChange,
  models,
  model,
  onModelChange,
  settings,
  onSettingsChange,
  openaiConfigured,
  onClearAllChats,
  canInstall,
  onInstall,
}: Props) {
  const [custom, setCustom] = useState(settings.customInstructions);
  const [downloads, setDownloads] = useState<Array<{ file: string; label: string; size: number }>>([]);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [newMemory, setNewMemory] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCustom(settings.customInstructions);
    setConfirmClear(false);
    setStatus(null);
    fetch("/api/download")
      .then((r) => r.json())
      .then((d: { files?: Array<{ file: string; label: string; size: number }> }) => setDownloads(d.files ?? []))
      .catch(() => {});
    fetch("/api/memories")
      .then((r) => r.json())
      .then((d: { memories?: Memory[] }) => setMemories(d.memories ?? []))
      .catch(() => {});
  }, [open, settings.customInstructions]);

  const save = async (patch: Partial<AppSettings>, note: string) => {
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { settings?: AppSettings };
      if (res.ok && data.settings) {
        onSettingsChange(data.settings);
        setStatus(note);
      } else setStatus("Couldn't save.");
    } catch {
      setStatus("Couldn't save.");
    }
  };

  const addMemory = async () => {
    const content = newMemory.trim();
    if (!content) return;
    try {
      const res = await fetch("/api/memories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = (await res.json()) as { memories?: Memory[] };
      setMemories(data.memories ?? []);
      setNewMemory("");
    } catch {
      setStatus("Couldn't save memory.");
    }
  };

  const removeMemory = async (id: string) => {
    setMemories((list) => list.filter((m) => m.id !== id));
    await fetch(`/api/memories/${id}`, { method: "DELETE" }).catch(() => {});
  };

  const clearMemories = async () => {
    setMemories([]);
    await fetch("/api/memories", { method: "DELETE" }).catch(() => {});
  };

  return (
    <Modal open={open} onClose={onClose} title="Settings" maxWidth="max-w-xl">
      <div className="space-y-7">
        <Section title="Theme">
          <div className="inline-flex rounded-full border border-line p-1">
            {(
              [
                ["light", Sun],
                ["dark", Moon],
                ["system", Monitor],
              ] as const
            ).map(([value, Icon]) => (
              <button
                key={value}
                type="button"
                onClick={() => onThemeChange(value)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1 text-sm capitalize",
                  theme === value ? "bg-accent text-accent-fg" : "text-ink-soft hover:text-ink"
                )}
              >
                <Icon className="size-3.5" /> {value}
              </button>
            ))}
          </div>
        </Section>

        <Section title="Default model">
          <select
            value={model}
            onChange={(e) => onModelChange(e.target.value)}
            className="w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm outline-none"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} — {m.description}
              </option>
            ))}
          </select>
        </Section>

        <Section
          title="Custom instructions"
          description="Tell the assistant how to respond. Applied to every chat."
        >
          <textarea
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            rows={3}
            placeholder="e.g. Be concise. Prefer bullet points. I'm a backend engineer."
            className="w-full rounded-xl border border-line bg-canvas p-3 text-sm outline-none"
          />
          <button
            type="button"
            onClick={() => void save({ customInstructions: custom }, "Custom instructions saved.")}
            className="rounded-full bg-accent text-accent-fg px-4 py-1.5 text-sm"
          >
            Save instructions
          </button>
        </Section>

        <Section title="Engine" description="Choose where answers are generated.">
          <div className="rounded-xl border border-line p-3 space-y-3">
            <div className="flex items-start gap-3">
              <KeyRound className="mt-0.5 size-4 shrink-0 text-ink-soft" />
              <div className="text-sm">
                <div className="font-medium">OpenAI-compatible API</div>
                <p className="text-xs text-ink-soft mt-0.5">
                  {openaiConfigured
                    ? "Configured — luoai and luoai-sd run on this API."
                    : "Not configured. Set OPENAI_API_KEY (and optionally OPENAI_BASE_URL / OPENAI_MODEL) on the server for unlimited use. Works with OpenAI, OpenRouter, Groq or Ollama."}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 border-t border-line pt-3">
              <Cloud className="mt-0.5 size-4 shrink-0 text-ink-soft" />
              <div className="flex-1 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium">Free cloud model (no API key)</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.cloudEnabled}
                    onClick={() =>
                      void save(
                        { cloudEnabled: !settings.cloudEnabled },
                        !settings.cloudEnabled ? "已啟用免費雲端模型。" : "已停用雲端模型，改用離線引擎。"
                      )
                    }
                    className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", settings.cloudEnabled ? "bg-accent" : "bg-surface-3")}
                  >
                    <span
                      className={cn(
                        "absolute top-0.5 size-5 rounded-full bg-canvas shadow transition-transform",
                        settings.cloudEnabled ? "left-[22px]" : "left-0.5"
                      )}
                    />
                  </button>
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">
                  When no API is configured, luoai and luoai-sd run on a trained model hosted by Pollinations.ai. Your messages are sent to that third-party service, which allows one reply and one image per 45 seconds per IP. Turn this off to use only the offline engine (luoai-local).
                </p>
              </div>
            </div>
          </div>
        </Section>

        <Section
          title="Memory"
          description="Facts the assistant remembers about you across chats. It also saves things you ask it to remember."
        >
          {memories.length > 0 ? (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {memories.map((m) => (
                <li key={m.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <span className="flex-1">{m.content}</span>
                  <button
                    type="button"
                    aria-label="Delete memory"
                    onClick={() => void removeMemory(m.id)}
                    className="text-ink-faint hover:text-red-600"
                  >
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-faint">No memories saved yet.</p>
          )}
          <div className="flex gap-2">
            <input
              value={newMemory}
              onChange={(e) => setNewMemory(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void addMemory();
              }}
              placeholder="Add a memory…"
              className="flex-1 rounded-xl border border-line bg-canvas px-3 py-2 text-sm outline-none"
            />
            <button
              type="button"
              onClick={() => void addMemory()}
              aria-label="Add memory"
              className="size-9 shrink-0 rounded-full bg-accent text-accent-fg flex items-center justify-center"
            >
              <Plus className="size-4" />
            </button>
          </div>
          {memories.length > 0 && (
            <button type="button" onClick={() => void clearMemories()} className="text-xs text-ink-soft underline hover:text-ink">
              Clear all memories
            </button>
          )}
        </Section>

        <Section
          title="下載 App"
          description="桌面版會用獨立視窗開啟你的 luoai 伺服器。第一次啟動時輸入伺服器網址即可。"
        >
          {downloads.length > 0 ? (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {downloads.map((d) => (
                <li key={d.file} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="block">{d.label}</span>
                    <span className="block text-xs text-ink-faint">
                      {d.file} · {(d.size / 1048576).toFixed(0)} MB
                    </span>
                  </span>
                  <a
                    href={`/api/download/${d.file}`}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line px-3 py-1 text-sm hover:bg-surface"
                  >
                    <Download className="size-3.5" /> 下載
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-faint">伺服器上目前沒有安裝檔。</p>
          )}
          <div className="space-y-1.5">
            <p className="text-sm">桌面連結</p>
            <div className="flex flex-wrap gap-2">
              <a
                href="/api/shortcut?platform=win"
                className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-1.5 text-sm hover:bg-surface"
              >
                <Link2 className="size-4" /> Windows 捷徑
              </a>
              <a
                href="/api/shortcut?platform=mac"
                className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-1.5 text-sm hover:bg-surface"
              >
                <Link2 className="size-4" /> macOS 捷徑
              </a>
            </div>
            <p className="text-xs leading-relaxed text-ink-soft">
              下載後放到桌面，雙擊就會用瀏覽器打開這個 luoai 網址。
            </p>
          </div>
          <p className="text-xs leading-relaxed text-ink-soft">
            Windows 與 macOS 版未經過程式碼簽章，首次開啟會出現安全提示。macOS 請按住 Control 點擊 App 選「打開」；Windows 請選「更多資訊 → 仍要執行」。桌面版第一次啟動時，請輸入你現在看到的這個 luoai 網址。
          </p>
          <p className="text-xs leading-relaxed text-ink-soft">
            iPhone / iPad：用 Safari 開啟本頁，點分享按鈕，選「加入主畫面」，就會變成獨立的 App 圖示。
            {canInstall && (
              <>
                {" "}
                <button type="button" onClick={onInstall} className="underline underline-offset-2 hover:text-ink">
                  在這台裝置直接安裝
                </button>
              </>
            )}
          </p>
        </Section>

        <Section title="Data controls">
          <div className="flex flex-wrap gap-2">
            <a
              href="/api/export"
              download
              className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-1.5 text-sm hover:bg-surface"
            >
              <Download className="size-4" /> Export data
            </a>
            {confirmClear ? (
              <button
                type="button"
                onClick={() => {
                  onClearAllChats();
                  setConfirmClear(false);
                  setStatus("All chats deleted.");
                }}
                className="inline-flex items-center gap-2 rounded-full bg-red-600 px-4 py-1.5 text-sm text-white hover:bg-red-700"
              >
                <Trash2 className="size-4" /> Confirm delete all
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-1.5 text-sm text-red-600 hover:bg-surface dark:text-red-400"
              >
                <Trash2 className="size-4" /> Delete all chats
              </button>
            )}
          </div>
        </Section>

        {status && <p className="text-xs text-ink-soft">{status}</p>}
      </div>
    </Modal>
  );
}
