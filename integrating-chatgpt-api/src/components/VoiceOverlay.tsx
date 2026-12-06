"use client";

import { Mic, MicOff, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { speak, stopSpeaking, useSpeechRecognition } from "@/hooks/useSpeech";
import { stripMarkdown } from "@/lib/utils";

interface Props {
  open: boolean;
  onClose: () => void;
  onSend: (text: string) => void;
  streaming: boolean;
  lastAssistant: string | null;
}

type Phase = "listening" | "thinking" | "speaking";

export default function VoiceOverlay({ open, onClose, onSend, streaming, lastAssistant }: Props) {
  const { listening, transcript, start, stop, take } = useSpeechRecognition();
  const [phase, setPhase] = useState<Phase>("listening");
  const [heard, setHeard] = useState("");
  const [muted, setMuted] = useState(false);
  const wasStreaming = useRef(false);
  const mutedRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setPhase("listening");
    setHeard("");
    setMuted(false);
    mutedRef.current = false;
    wasStreaming.current = false;
    start();
    return () => {
      stopSpeaking();
      stop();
    };
  }, [open, start, stop]);

  // Send once recognition finishes with some text; otherwise keep listening.
  useEffect(() => {
    if (!open || phase !== "listening" || listening) return;
    const text = take().trim();
    if (text) {
      setHeard(text);
      setPhase("thinking");
      onSend(text);
      return;
    }
    if (mutedRef.current) return;
    const t = setTimeout(() => start(), 350);
    return () => clearTimeout(t);
  }, [open, phase, listening, take, start, onSend]);

  // Speak the reply when the stream completes.
  useEffect(() => {
    if (!open) return;
    if (streaming) {
      wasStreaming.current = true;
      return;
    }
    if (phase === "thinking" && wasStreaming.current) {
      wasStreaming.current = false;
      const reply = stripMarkdown(lastAssistant ?? "").slice(0, 1200);
      if (!reply) {
        setPhase("listening");
        if (!mutedRef.current) start();
        return;
      }
      setPhase("speaking");
      speak(reply, () => {
        setPhase("listening");
        if (!mutedRef.current) start();
      });
    }
  }, [open, streaming, phase, lastAssistant, start]);

  if (!open) return null;

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    mutedRef.current = next;
    if (next) stop();
    else if (phase === "listening") start();
  };

  const label = phase === "listening" ? (listening ? "Listening…" : "Tap the mic to speak") : phase === "thinking" ? "Thinking…" : "Speaking…";

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#0d0d0d] text-white px-6 py-8">
      <div className="self-end">
        <button
          type="button"
          onClick={() => {
            stopSpeaking();
            stop();
            onClose();
          }}
          aria-label="Close voice mode"
          className="size-10 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20"
        >
          <X className="size-5" />
        </button>
      </div>

      <div className="flex flex-col items-center gap-8">
        <div
          className={
            phase === "listening"
              ? "size-36 rounded-full bg-gradient-to-br from-white via-zinc-300 to-zinc-500 orb-pulse"
              : phase === "thinking"
                ? "size-36 rounded-full bg-gradient-to-br from-zinc-400 via-zinc-600 to-zinc-800 animate-pulse"
                : "size-36 rounded-full bg-gradient-to-br from-white via-zinc-200 to-zinc-400 orb-pulse"
          }
        />
        <div className="max-w-lg text-center">
          <p className="text-lg font-medium">{label}</p>
          <p className="mt-3 min-h-12 text-sm text-zinc-400">
            {phase === "listening" ? transcript || heard : heard}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={toggleMute}
        aria-label={muted ? "Unmute microphone" : "Mute microphone"}
        className="size-14 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20"
      >
        {muted ? <MicOff className="size-6" /> : <Mic className="size-6" />}
      </button>
    </div>
  );
}
