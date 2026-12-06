"use client";

import { useState } from "react";
import type { Conversation, Message } from "@/lib/types";
import { Modal } from "./ui";

interface Props {
  open: boolean;
  onClose: () => void;
  onDone: (data: { conversation: Conversation; message: Message }) => void;
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm outline-none focus:border-ink-faint"
      />
    </label>
  );
}

/** First-run introduction: who are you, what do you like most — saved to memory. */
export default function Onboarding({ open, onClose, onDone }: Props) {
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [likes, setLikes] = useState("");
  const [style, setStyle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() && !about.trim() && !likes.trim()) {
      setError("請至少填寫一項");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, about, likes, style }),
      });
      const data = (await res.json()) as { conversation?: Conversation; message?: Message; error?: string };
      if (!res.ok || !data.conversation || !data.message) throw new Error(data.error || "失敗");
      localStorage.setItem("luoai-onboarded", "1");
      onDone({ conversation: data.conversation, message: data.message });
    } catch (err) {
      setError(err instanceof Error ? err.message : "失敗");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="先認識一下" maxWidth="max-w-md">
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm leading-relaxed text-ink-soft">
          我是 <span className="font-medium text-ink">luoai</span>。告訴我你是誰、你最喜歡什麼，我會記起來，之後每個對話都會用到。
        </p>
        <Field label="你叫什麼名字？" value={name} onChange={setName} placeholder="例如：小明 / Alex" />
        <Field label="你是誰？（在做什麼、住在哪裡…）" value={about} onChange={setAbout} placeholder="例如：軟體工程師，住在台北" />
        <Field label="你最喜歡什麼？" value={likes} onChange={setLikes} placeholder="例如：貓咪、爵士樂、Python" />
        <Field label="希望我怎麼回答？（選填）" value={style} onChange={setStyle} placeholder="例如：簡潔、條列式、繁體中文" />
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-full border border-line px-4 py-1.5 text-sm hover:bg-surface">
            略過
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-full bg-accent px-4 py-1.5 text-sm text-accent-fg disabled:opacity-50"
          >
            {busy ? "記住中…" : "開始聊天"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
