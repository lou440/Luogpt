"use client";

import { Modal } from "./ui";

const SHORTCUTS: Array<[string, string]> = [
  ["Enter", "Send message"],
  ["Shift + Enter", "New line"],
  ["⌘ / Ctrl + B", "Toggle sidebar"],
  ["⌘ / Ctrl + K", "Search chats"],
  ["⇧ + ⌘ / Ctrl + O", "New chat"],
  ["Esc", "Stop generating"],
];

export default function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Help" maxWidth="max-w-lg">
      <div className="space-y-6 text-sm">
        <section className="space-y-1.5">
          <h3 className="font-semibold">Modes</h3>
          <ul className="space-y-1.5 text-ink-soft">
            <li>
              <span className="font-medium text-ink">Search</span> — answers grounded in open sources (Wikipedia, DuckDuckGo, Stack Overflow, Hacker News, arXiv), with citations.
            </li>
            <li>
              <span className="font-medium text-ink">Deep research</span> — plans several angles, reads the sources and writes a structured report.
            </li>
            <li>
              <span className="font-medium text-ink">Temporary</span> — the chat isn’t saved to history and doesn’t update memory.
            </li>
          </ul>
        </section>

        <section className="space-y-1.5">
          <h3 className="font-semibold">Engines</h3>
          <ul className="space-y-1.5 text-ink-soft">
            <li>
              <span className="font-medium text-ink">luoai</span> — a trained AI model. It writes and debugs code, searches the web, visits pages you give it, generates images and remembers you.
            </li>
            <li>
              <span className="font-medium text-ink">luoai-sd</span> — luoai with Luo thinking: it reasons step by step and shows the thinking process above the answer.
            </li>
            <li>
              <span className="font-medium text-ink">luo code</span> — the coding model. It writes complete code and opens a preview panel on the right for HTML, CSS, JavaScript, SVG, React (JSX/TSX), Vue and Tailwind.
            </li>
            <li>
              <span className="font-medium text-ink">luoai-local</span> — the built-in offline engine (no AI model), used when the cloud model is unavailable or turned off.
            </li>
            <li>
              Set <code className="rounded bg-surface px-1 py-0.5 text-xs">OPENAI_API_KEY</code> on the server to run luoai on your own API without rate limits.
            </li>
          </ul>
        </section>

        <section className="space-y-1.5">
          <h3 className="font-semibold">Tips</h3>
          <ul className="list-disc pl-5 space-y-1 text-ink-soft">
            <li>Say “remember that …” and the assistant keeps it in mind for future chats.</li>
            <li>Attach text, code or image files with the + button, or paste an image.</li>
            <li>Ask for “shorter”, “bullet points”, “more detail” or “translate to Spanish” after any answer.</li>
            <li>Hover a message to copy, edit, regenerate, read aloud or rate it.</li>
          </ul>
        </section>

        <section className="space-y-1.5">
          <h3 className="font-semibold">Keyboard shortcuts</h3>
          <div className="divide-y divide-line rounded-xl border border-line">
            {SHORTCUTS.map(([keys, action]) => (
              <div key={keys} className="flex items-center justify-between px-3 py-2">
                <span className="text-ink-soft">{action}</span>
                <kbd className="rounded-md bg-surface px-2 py-0.5 text-xs font-medium">{keys}</kbd>
              </div>
            ))}
          </div>
        </section>
      </div>
    </Modal>
  );
}
