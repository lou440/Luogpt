"use client";

import { CircleDashed, CircleHelp, Eye, PanelLeft, SquarePen, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useChat } from "@/hooks/useChat";
import { useSpeechRecognition } from "@/hooks/useSpeech";
import { DEFAULT_SETTINGS, type AppSettings, type Attachment, type ModelInfo } from "@/lib/types";
import { cn } from "@/lib/utils";
import Composer from "./Composer";
import HelpDialog from "./HelpDialog";
import MessageList from "./MessageList";
import ModelMenu from "./ModelMenu";
import Onboarding from "./Onboarding";
import PreviewPanel from "./PreviewPanel";
import SettingsDialog from "./SettingsDialog";
import Sidebar from "./Sidebar";
import { IconButton, Spinner } from "./ui";
import VoiceOverlay from "./VoiceOverlay";

type Theme = "light" | "dark" | "system";

export default function ChatApp({ initialConversationId }: { initialConversationId: string | null }) {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [model, setModel] = useState("luoai");
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [openaiConfigured, setOpenaiConfigured] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>("light");
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [booted, setBooted] = useState(false);
  const isCodeModel = model === "luo-code";
  const [installPrompt, setInstallPrompt] = useState<{ prompt: () => Promise<void> } | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const dictationBase = useRef("");

  const chat = useChat(model, initialConversationId);
  const { supported: speechSupported, listening, transcript, start, stop } = useSpeechRecognition();

  const loadModels = useCallback(async (preferred?: string, initial = false) => {
    try {
      const res = await fetch("/api/models");
      if (!res.ok) return;
      const data = (await res.json()) as { models: ModelInfo[]; defaultModel: string; openaiConfigured: boolean };
      setModels(data.models);
      setOpenaiConfigured(data.openaiConfigured);
      const valid = (id?: string) => !!id && data.models.some((m) => m.id === id);
      setModel((cur) => (initial ? (valid(preferred) ? preferred! : data.defaultModel) : valid(cur) ? cur : data.defaultModel));
    } catch {
      /* keep defaults */
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let preferred: string | undefined;
      try {
        const res = await fetch("/api/settings");
        if (res.ok) {
          const data = (await res.json()) as { settings: AppSettings };
          if (!cancelled) setSettings(data.settings);
          preferred = data.settings.defaultModel || undefined;
        }
      } catch {
        /* defaults */
      }
      if (!cancelled) {
        await loadModels(preferred, true);
        setBooted(true);
      }
    })();

    const saved = localStorage.getItem("luoai-theme");
    if (saved === "dark" || saved === "light" || saved === "system") setTheme(saved);
    if (localStorage.getItem("luoai-sidebar") === "1" && window.innerWidth >= 768) setSidebarOpen(true);
    return () => {
      cancelled = true;
    };
  }, [loadModels]);

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      root.classList.toggle("dark", dark);
    };
    apply();
    localStorage.setItem("luoai-theme", theme);
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);

  const dark = theme === "dark" || (theme === "system" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);

  // Fade out the loading screen once the app has booted (and never leave it up for more than 8 s).
  useEffect(() => {
    if (!booted) return;
    const el = document.getElementById("luoai-splash");
    if (!el) return;
    const t = setTimeout(() => {
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 450);
    }, 450);
    return () => clearTimeout(t);
  }, [booted]);

  useEffect(() => {
    const t = setTimeout(() => setBooted(true), 8000);
    return () => clearTimeout(t);
  }, []);

  // Installable web app: register the service worker and capture the browser's install prompt.
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as unknown as { prompt: () => Promise<void> });
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  // The preview panel belongs to luo code: open it when switching to that model.
  useEffect(() => {
    setPreviewOpen(isCodeModel);
  }, [isCodeModel]);

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((o) => {
      const next = !o;
      localStorage.setItem("luoai-sidebar", next ? "1" : "0");
      return next;
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && e.shiftKey && key === "o") {
        e.preventDefault();
        chat.newChat();
      } else if (mod && key === "b") {
        e.preventDefault();
        toggleSidebar();
      } else if (mod && key === "k") {
        e.preventDefault();
        setSidebarOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 80);
      } else if (e.key === "Escape" && chat.streaming && !settingsOpen && !helpOpen && !voiceOpen) {
        chat.stop();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chat, toggleSidebar, settingsOpen, helpOpen, voiceOpen]);

  // First visit: ask who the user is and what they like most.
  useEffect(() => {
    if (onboardingChecked || chat.loading) return;
    let cancelled = false;
    (async () => {
      try {
        const [c, m] = await Promise.all([
          fetch("/api/conversations").then((r) => r.json()),
          fetch("/api/memories").then((r) => r.json()),
        ]);
        const empty = (c.conversations?.length ?? 0) === 0 && (m.memories?.length ?? 0) === 0;
        if (!cancelled && empty && !localStorage.getItem("luoai-onboarded")) setOnboardingOpen(true);
      } catch {
        /* not critical */
      } finally {
        if (!cancelled) setOnboardingChecked(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [onboardingChecked, chat.loading]);

  useEffect(() => {
    if (listening && transcript) setInput(dictationBase.current + transcript);
  }, [listening, transcript]);

  const toggleDictation = () => {
    if (listening) {
      stop();
    } else {
      dictationBase.current = input ? input.trimEnd() + " " : "";
      start();
    }
  };

  const handleSend = useCallback(() => {
    const text = input;
    const files = attachments;
    if (!text.trim() && !files.length) return;
    setInput("");
    setAttachments([]);
    void chat.send(text, files);
  }, [input, attachments, chat]);

  const selectModel = (id: string) => {
    setModel(id);
    void fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ defaultModel: id }),
    }).catch(() => {});
  };

  const exportChat = () => {
    const title = chat.conversations.find((c) => c.id === chat.activeId)?.title ?? "chat";
    const md = chat.messages.map((m) => `## ${m.role === "user" ? "You" : "luoai"}\n\n${m.content}`).join("\n\n---\n\n");
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^\w\s-]/g, "").trim() || "chat"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const empty = chat.messages.length === 0;
  const lastAssistant = [...chat.messages].reverse().find((m) => m.role === "assistant")?.content ?? null;

  const composer = (autoFocus: boolean) => (
    <Composer
      value={input}
      onChange={setInput}
      onSend={handleSend}
      onStop={chat.stop}
      streaming={chat.streaming}
      mode={chat.mode}
      onModeChange={chat.setMode}
      attachments={attachments}
      onAttachmentsChange={setAttachments}
      listening={listening}
      onToggleDictation={toggleDictation}
      speechSupported={speechSupported}
      onVoiceMode={() => setVoiceOpen(true)}
      temporary={chat.temporary}
      onExportChat={exportChat}
      onClearChat={chat.newChat}
      hasMessages={!empty}
      autoFocus={autoFocus}
    />
  );

  return (
    <div className="h-dvh flex bg-canvas text-ink overflow-hidden">
      <Sidebar
        open={sidebarOpen}
        onClose={() => {
          setSidebarOpen(false);
          localStorage.setItem("luoai-sidebar", "0");
        }}
        conversations={chat.conversations}
        activeId={chat.activeId}
        searchQuery={chat.searchQuery}
        onSearchChange={chat.setSearchQuery}
        searchResults={chat.searchResults}
        searching={chat.searching}
        onSelect={(id) => {
          void chat.openConversation(id);
          if (window.innerWidth < 768) setSidebarOpen(false);
        }}
        onNewChat={() => {
          chat.newChat();
          if (window.innerWidth < 768) setSidebarOpen(false);
        }}
        onRename={(id, title) => void chat.renameConversation(id, title)}
        onTogglePin={(id, pinned) => void chat.togglePin(id, pinned)}
        onDelete={(id) => void chat.removeConversation(id)}
        onOpenSettings={() => setSettingsOpen(true)}
        searchInputRef={searchInputRef}
      />

      <div className={cn("flex-1 flex flex-col min-w-0 transition-[padding] duration-200", sidebarOpen && "md:pl-[260px]")}>
        <header className="h-14 shrink-0 px-2.5 sm:px-3 flex items-center justify-between">
          <div className="flex items-center gap-0.5">
            <IconButton onClick={toggleSidebar} label="Toggle sidebar (⌘B)">
              <PanelLeft className="size-5" />
            </IconButton>
            <IconButton onClick={chat.newChat} label="New chat (⇧⌘O)">
              <SquarePen className="size-5" />
            </IconButton>
            <ModelMenu
              models={models}
              value={model}
              onChange={selectModel}
              onOpenSettings={() => setSettingsOpen(true)}
              openaiConfigured={openaiConfigured}
            />
          </div>

          <div className="flex items-center gap-2">
            {isCodeModel && (
              <button
                type="button"
                onClick={() => setPreviewOpen((o) => !o)}
                aria-pressed={previewOpen}
                title="顯示或隱藏程式碼預覽"
                className={cn(
                  "h-9 rounded-full border px-3.5 text-sm flex items-center gap-2 transition-colors",
                  previewOpen ? "bg-accent text-accent-fg border-accent" : "border-line text-ink hover:bg-surface"
                )}
              >
                <Eye className="size-4" />
                預覽
              </button>
            )}
            <button
              type="button"
              onClick={() => chat.setTemporaryMode(!chat.temporary)}
              aria-pressed={chat.temporary}
              title="Temporary chats aren't saved to history or memory"
              className={cn(
                "h-9 rounded-full border px-3.5 text-sm flex items-center gap-2 transition-colors",
                chat.temporary ? "bg-accent text-accent-fg border-accent" : "border-line text-ink hover:bg-surface"
              )}
            >
              <CircleDashed className="size-4" />
              Temporary
            </button>
          </div>
        </header>

        {chat.error && (
          <div className="mx-auto w-full max-w-[772px] px-4">
            <div className="mt-1 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              <span>{chat.error}</span>
              <button type="button" aria-label="Dismiss" onClick={() => chat.setError(null)}>
                <X className="size-4" />
              </button>
            </div>
          </div>
        )}

        {chat.loading ? (
          <div className="flex-1 flex items-center justify-center">
            <Spinner className="size-6" />
          </div>
        ) : empty ? (
          <div className="flex-1 flex flex-col items-center justify-center px-4 pb-[10vh]">
            <h1 className="mb-7 text-center text-[28px] sm:text-[30px] font-semibold tracking-tight">
              What&apos;s on the agenda today?
            </h1>
            {composer(true)}
          </div>
        ) : (
          <>
            <MessageList
              messages={chat.messages}
              streaming={chat.streaming}
              statusText={chat.statusText}
              dark={dark}
              onRegenerate={() => void chat.send("", [], { regenerate: true })}
              onEdit={(id, content) => void chat.send(content, [], { editId: id })}
              onFeedback={(id, value) => void chat.feedback(id, value)}
            />
            <div className="shrink-0 px-4 pb-3 pt-1">{composer(false)}</div>
          </>
        )}
      </div>

      {isCodeModel && previewOpen && (
        <PreviewPanel messages={chat.messages} dark={dark} onClose={() => setPreviewOpen(false)} />
      )}

      <button
        type="button"
        onClick={() => setHelpOpen(true)}
        aria-label="Help"
        title="Help"
        className="fixed bottom-3 right-3 z-20 size-8 rounded-full border border-line bg-canvas flex items-center justify-center text-ink-soft hover:text-ink shadow-sm"
      >
        <CircleHelp className="size-4" />
      </button>

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        onThemeChange={setTheme}
        models={models}
        model={model}
        onModelChange={selectModel}
        settings={settings}
        onSettingsChange={(s) => {
          setSettings(s);
          void loadModels();
        }}
        openaiConfigured={openaiConfigured}
        onClearAllChats={() => void chat.clearAll()}
        canInstall={!!installPrompt}
        onInstall={() => {
          void installPrompt?.prompt();
          setInstallPrompt(null);
        }}
      />
      <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
      <Onboarding
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        onDone={({ conversation, message }) => {
          setOnboardingOpen(false);
          chat.adoptConversation(conversation, message);
        }}
      />
      <VoiceOverlay
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        onSend={(text) => void chat.send(text, [])}
        streaming={chat.streaming}
        lastAssistant={lastAssistant}
      />
    </div>
  );
}
