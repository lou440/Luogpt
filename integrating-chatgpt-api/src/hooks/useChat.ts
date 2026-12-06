"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Attachment, Conversation, Message, Mode } from "@/lib/types";
import { uid } from "@/lib/utils";

interface SendOptions {
  regenerate?: boolean;
  editId?: string;
}

interface StreamPayload {
  [key: string]: unknown;
}

export function useChat(model: string, initialConversationId: string | null) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(initialConversationId);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [mode, setModeState] = useState<Mode>("chat");
  const [temporary, setTemporary] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<Conversation[] | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const streamingRef = useRef(false);
  const messagesRef = useRef<Message[]>([]);
  const activeIdRef = useRef<string | null>(initialConversationId);
  const temporaryRef = useRef(false);
  const modeRef = useRef<Mode>("chat");
  const modelRef = useRef(model);

  messagesRef.current = messages;
  activeIdRef.current = activeId;
  temporaryRef.current = temporary;
  modeRef.current = mode;
  modelRef.current = model;

  const syncUrl = useCallback((id: string | null) => {
    if (typeof window === "undefined") return;
    window.history.replaceState(null, "", id && !temporaryRef.current ? `/?c=${id}` : "/");
  }, []);

  const refreshConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/conversations");
      if (!res.ok) return;
      const data = (await res.json()) as { conversations?: Conversation[] };
      setConversations(data.conversations ?? []);
    } catch {
      /* offline — keep the current list */
    }
  }, []);

  const openConversation = useCallback(
    async (id: string) => {
      abortRef.current?.abort();
      setError(null);
      setLoading(true);
      setTemporary(false);
      temporaryRef.current = false;
      try {
        const res = await fetch(`/api/conversations/${id}`);
        if (!res.ok) throw new Error(res.status === 404 ? "This conversation no longer exists." : "Couldn't load the conversation.");
        const data = (await res.json()) as { conversation: Conversation; messages: Message[] };
        setMessages(data.messages ?? []);
        setActiveId(id);
        setModeState(data.conversation.mode ?? "chat");
        syncUrl(id);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't load the conversation.");
        setMessages([]);
        setActiveId(null);
        syncUrl(null);
      } finally {
        setLoading(false);
      }
    },
    [syncUrl]
  );

  const newChat = useCallback(() => {
    abortRef.current?.abort();
    setMessages([]);
    setActiveId(null);
    activeIdRef.current = null;
    setModeState("chat");
    setError(null);
    setStatusText(null);
    syncUrl(null);
  }, [syncUrl]);

  const setMode = useCallback((m: Mode) => setModeState(m), []);

  const setTemporaryMode = useCallback(
    (on: boolean) => {
      setTemporary(on);
      temporaryRef.current = on;
      if (on) {
        abortRef.current?.abort();
        syncUrl(null);
      } else {
        setMessages([]);
        setActiveId(null);
        activeIdRef.current = null;
        syncUrl(null);
      }
    },
    [syncUrl]
  );

  const send = useCallback(
    async (text: string, attachments: Attachment[] = [], opts: SendOptions = {}) => {
      if (streamingRef.current) return;
      const trimmed = text.trim();
      if (!trimmed && attachments.length === 0 && !opts.regenerate && !opts.editId) return;

      const controller = new AbortController();
      abortRef.current = controller;
      streamingRef.current = true;
      setStreaming(true);
      setError(null);
      setStatusText(null);

      const now = new Date().toISOString();
      const tempUserId = uid();
      let assistantId = uid();
      const currentMode = modeRef.current;
      const isTemp = temporaryRef.current;

      const prev = messagesRef.current;
      let base: Message[];
      if (opts.editId) {
        const idx = prev.findIndex((m) => m.id === opts.editId);
        base = idx >= 0 ? [...prev.slice(0, idx), { ...prev[idx], content: trimmed, attachments }] : prev;
      } else if (opts.regenerate) {
        const idx = prev.findLastIndex((m) => m.role === "user");
        base = idx >= 0 ? prev.slice(0, idx + 1) : prev;
      } else {
        base = [
          ...prev,
          { id: tempUserId, role: "user", content: trimmed, attachments, sources: [], images: [], createdAt: now, pending: true },
        ];
      }
      const placeholder: Message = {
        id: assistantId,
        role: "assistant",
        content: "",
        sources: [],
        images: [],
        attachments: [],
        createdAt: now,
        pending: true,
        model: modelRef.current,
        mode: currentMode,
      };
      setMessages([...base, placeholder]);

      const patchAssistant = (fn: (m: Message) => Message) =>
        setMessages((list) => list.map((m) => (m.id === assistantId ? fn(m) : m)));

      let gotDone = false;
      let sawContent = false;

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            conversationId: isTemp ? null : activeIdRef.current,
            message: trimmed,
            attachments,
            model: modelRef.current,
            mode: currentMode,
            temporary: isTemp,
            regenerate: opts.regenerate ?? false,
            editMessageId: opts.editId ?? null,
            history: base.map((m) => ({ role: m.role, content: m.content })),
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        });
        if (!res.ok || !res.body) {
          const j = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(j.error || `Request failed (${res.status})`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let sep: number;
          while ((sep = buffer.indexOf("\n\n")) !== -1) {
            const frame = buffer.slice(0, sep);
            buffer = buffer.slice(sep + 2);
            let event = "message";
            let data = "";
            for (const line of frame.split("\n")) {
              if (line.startsWith("event:")) event = line.slice(6).trim();
              else if (line.startsWith("data:")) data += line.slice(5).trim();
            }
            if (!data) continue;
            let payload: StreamPayload;
            try {
              payload = JSON.parse(data) as StreamPayload;
            } catch {
              continue;
            }

            if (event === "meta") {
              const userMessage = payload.userMessage as Message | null;
              if (userMessage) {
                setMessages((list) => list.map((m) => (m.id === tempUserId ? { ...userMessage, pending: false } : m)));
              }
              const newId = payload.assistantMessageId as string | undefined;
              if (newId && newId !== assistantId) {
                const old = assistantId;
                assistantId = newId;
                setMessages((list) => list.map((m) => (m.id === old ? { ...m, id: newId } : m)));
              }
              const cid = payload.conversationId as string | null;
              if (!payload.temporary && cid && cid !== activeIdRef.current) {
                setActiveId(cid);
                activeIdRef.current = cid;
                syncUrl(cid);
              }
            } else if (event === "status") {
              setStatusText(String(payload.text ?? ""));
            } else if (event === "sources") {
              const sources = (payload.sources ?? []) as Message["sources"];
              patchAssistant((m) => ({ ...m, sources }));
            } else if (event === "reasoning") {
              const t = String(payload.text ?? "");
              if (t) patchAssistant((m) => ({ ...m, reasoning: (m.reasoning ?? "") + t }));
            } else if (event === "image") {
              const image = payload.image as Message["images"][number] | undefined;
              if (image) patchAssistant((m) => ({ ...m, images: [...m.images, image] }));
            } else if (event === "delta") {
              const t = String(payload.text ?? "");
              if (t) sawContent = true;
              patchAssistant((m) => ({ ...m, content: m.content + t }));
            } else if (event === "done") {
              gotDone = true;
              const message = payload.message as Message;
              setMessages((list) =>
                list.map((m) => (m.id === assistantId ? { ...message, pending: false, stopped: Boolean(payload.stopped) } : m))
              );
              const conv = payload.conversation as Conversation | null;
              if (conv) {
                setConversations((list) =>
                  [conv, ...list.filter((c) => c.id !== conv.id)].sort(
                    (a, b) => Number(b.pinned) - Number(a.pinned) || +new Date(b.updatedAt) - +new Date(a.updatedAt)
                  )
                );
              }
            } else if (event === "error") {
              setError(String(payload.message ?? "Something went wrong."));
            }
          }
        }
        if (!gotDone && !controller.signal.aborted && !sawContent) {
          throw new Error("The connection closed before a reply arrived.");
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") {
          patchAssistant((m) => ({ ...m, stopped: true }));
        } else {
          const msg = err instanceof Error ? err.message : "Something went wrong.";
          setError(msg);
          patchAssistant((m) => ({ ...m, error: msg }));
        }
      } finally {
        streamingRef.current = false;
        setStreaming(false);
        setStatusText(null);
        abortRef.current = null;
        patchAssistant((m) => ({ ...m, pending: false }));
        if (!isTemp) void refreshConversations();
      }
    },
    [refreshConversations, syncUrl]
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const feedback = useCallback(async (id: string, value: 1 | -1) => {
    const current = messagesRef.current.find((m) => m.id === id)?.feedback ?? null;
    const next = current === value ? 0 : value;
    setMessages((list) => list.map((m) => (m.id === id ? { ...m, feedback: next || null } : m)));
    if (temporaryRef.current) return;
    await fetch(`/api/messages/${id}/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: next }),
    }).catch(() => {});
  }, []);

  const patchConversation = useCallback((conversation: Conversation) => {
    setConversations((list) =>
      list
        .map((c) => (c.id === conversation.id ? conversation : c))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || +new Date(b.updatedAt) - +new Date(a.updatedAt))
    );
  }, []);

  const renameConversation = useCallback(
    async (id: string, title: string) => {
      const res = await fetch(`/api/conversations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      }).catch(() => null);
      if (res?.ok) patchConversation(((await res.json()) as { conversation: Conversation }).conversation);
    },
    [patchConversation]
  );

  const togglePin = useCallback(
    async (id: string, pinned: boolean) => {
      const res = await fetch(`/api/conversations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned }),
      }).catch(() => null);
      if (res?.ok) patchConversation(((await res.json()) as { conversation: Conversation }).conversation);
    },
    [patchConversation]
  );

  const removeConversation = useCallback(
    async (id: string) => {
      setConversations((list) => list.filter((c) => c.id !== id));
      await fetch(`/api/conversations/${id}`, { method: "DELETE" }).catch(() => {});
      if (activeIdRef.current === id) newChat();
    },
    [newChat]
  );

  /** Shows a conversation created elsewhere (e.g. by onboarding) without re-fetching. */
  const adoptConversation = useCallback(
    (conversation: Conversation, message: Message) => {
      setConversations((list) => [conversation, ...list.filter((c) => c.id !== conversation.id)]);
      setMessages([message]);
      setActiveId(conversation.id);
      activeIdRef.current = conversation.id;
      setTemporary(false);
      temporaryRef.current = false;
      syncUrl(conversation.id);
    },
    [syncUrl]
  );

  const clearAll = useCallback(async () => {
    await fetch("/api/conversations", { method: "DELETE" }).catch(() => {});
    setConversations([]);
    newChat();
  }, [newChat]);

  useEffect(() => {
    void refreshConversations();
    if (initialConversationId) void openConversation(initialConversationId);
    const onPop = () => {
      const id = new URLSearchParams(window.location.search).get("c");
      if (id && id !== activeIdRef.current) void openConversation(id);
      else if (!id && activeIdRef.current) newChat();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/conversations?q=${encodeURIComponent(q)}`);
        const data = (await res.json()) as { conversations?: Conversation[] };
        if (!cancelled) setSearchResults(data.conversations ?? []);
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  return {
    conversations,
    activeId,
    messages,
    loading,
    streaming,
    statusText,
    mode,
    setMode,
    temporary,
    setTemporaryMode,
    error,
    setError,
    searchQuery,
    setSearchQuery,
    searching,
    searchResults,
    send,
    stop,
    openConversation,
    newChat,
    feedback,
    renameConversation,
    togglePin,
    removeConversation,
    clearAll,
    adoptConversation,
    refreshConversations,
  };
}
