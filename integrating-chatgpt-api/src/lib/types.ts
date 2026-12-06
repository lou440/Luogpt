export type Mode = "chat" | "search" | "research";
export type Role = "user" | "assistant";
export type EngineKind = "builtin" | "openai" | "cloud";

export interface Source {
  title: string;
  url: string;
  domain: string;
  snippet?: string;
  date?: string;
  kind?: "wiki" | "web" | "news" | "code" | "paper" | "discussion";
}

export interface Attachment {
  id: string;
  name: string;
  type: string;
  size: number;
  kind: "text" | "image";
  /** Plain text for text files, a data URL for images. */
  content: string;
  truncated?: boolean;
}

export interface ImageInfo {
  /** Data URL of the generated image. */
  url: string;
  prompt: string;
  model?: string;
}

export interface Message {
  id: string;
  conversationId?: string;
  role: Role;
  content: string;
  attachments: Attachment[];
  sources: Source[];
  images: ImageInfo[];
  /** The model's visible thinking process (luoai-sd). */
  reasoning?: string | null;
  model?: string | null;
  mode?: Mode | null;
  feedback?: number | null;
  createdAt: string;
  /** Client-only flags */
  pending?: boolean;
  stopped?: boolean;
  error?: string;
}

export interface Conversation {
  id: string;
  title: string;
  model: string;
  mode: Mode;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  snippet?: string;
}

export interface ModelInfo {
  id: string;
  name: string;
  description: string;
  engine: EngineKind;
  available: boolean;
  badge?: string;
}

export interface AppSettings {
  customInstructions: string;
  cloudEnabled: boolean;
  defaultModel: string;
}

export interface Memory {
  id: string;
  content: string;
  source: string;
  createdAt: string;
}

export interface ChatTurn {
  role: Role;
  content: string;
  attachments?: Attachment[];
}

export const DEFAULT_SETTINGS: AppSettings = {
  customInstructions: "",
  cloudEnabled: true,
  defaultModel: "",
};
