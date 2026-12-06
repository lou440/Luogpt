"use client";

import { Check, ChevronDown } from "lucide-react";
import { useRef, useState } from "react";
import { useClickOutside } from "@/hooks/useClickOutside";
import type { ModelInfo } from "@/lib/types";

interface Props {
  models: ModelInfo[];
  value: string;
  onChange: (id: string) => void;
  onOpenSettings: () => void;
  openaiConfigured: boolean;
}

export default function ModelMenu({ models, value, onChange, onOpenSettings, openaiConfigured }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  const current = models.find((m) => m.id === value);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[17px] font-semibold hover:bg-surface transition-colors"
      >
        {current?.name ?? "luoai"}
        <ChevronDown className="size-4 text-ink-faint" />
      </button>

      {open && (
        <div role="menu" className="absolute left-0 top-full mt-1.5 z-50 w-[320px] rounded-2xl border border-line bg-canvas shadow-xl p-1.5">
          <div className="px-3 py-2 text-xs text-ink-faint">Model</div>
          {models.map((m) => (
            <button
              key={m.id}
              type="button"
              role="menuitem"
              onClick={() => {
                onChange(m.id);
                setOpen(false);
              }}
              className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left hover:bg-surface"
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-sm font-medium">
                  {m.name}
                  {m.badge && (
                    <span className="rounded-full bg-surface-3 px-1.5 py-0.5 text-[10px] font-medium text-ink-soft">
                      {m.badge}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-xs text-ink-soft">{m.description}</span>
              </span>
              {m.id === value && <Check className="mt-0.5 size-4 shrink-0" />}
            </button>
          ))}
          <div className="my-1 border-t border-line" />
          <p className="px-3 py-2 text-xs leading-relaxed text-ink-soft">
            {openaiConfigured
              ? "An OpenAI-compatible API is configured."
              : "luoai uses a trained AI model. No API key is set, so it uses the free cloud model."}{" "}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenSettings();
              }}
              className="underline underline-offset-2 hover:text-ink"
            >
              Engine settings
            </button>
          </p>
        </div>
      )}
    </div>
  );
}
