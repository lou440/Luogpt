/** Emits a finished answer in small chunks so the UI renders it like a live stream. */
export async function* streamText(text: string, delayMs: number, signal: AbortSignal): AsyncGenerator<string> {
  const size = Math.max(3, Math.ceil(text.length / 420));
  for (let i = 0; i < text.length; i += size) {
    if (signal.aborted) return;
    yield text.slice(i, i + size);
    await new Promise((r) => setTimeout(r, delayMs));
  }
}
