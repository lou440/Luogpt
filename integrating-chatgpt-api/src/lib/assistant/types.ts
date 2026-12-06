import type { Attachment, ChatTurn, ImageInfo, Mode, ModelInfo, Source } from "@/lib/types";

export interface EngineInput {
  prompt: string;
  attachments: Attachment[];
  history: ChatTurn[];
  mode: Mode;
  model: ModelInfo;
  memories: string[];
  customInstructions: string;
  timezone: string;
  temporary: boolean;
  signal: AbortSignal;
  onStatus: (text: string) => void;
  onSources: (sources: Source[]) => void;
  /** Visible thinking process (luoai-sd). */
  onReasoning?: (delta: string) => void;
  onImage?: (image: ImageInfo) => void;
  onMemory?: (fact: string) => Promise<void> | void;
  onForget?: () => Promise<void> | void;
}

export type Engine = (input: EngineInput) => AsyncGenerator<string, void, void>;
