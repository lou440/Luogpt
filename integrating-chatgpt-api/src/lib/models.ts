import type { ModelInfo } from "./types";

/** Keyless OpenAI-compatible endpoint used when no API is configured. */
export const CLOUD_BASE_URL = "https://text.pollinations.ai/openai";
export const CLOUD_MODEL = "openai";

/** True when an OpenAI-compatible API (OpenAI, OpenRouter, Groq, Ollama…) is configured. */
export function hasRemote(): boolean {
  return Boolean(process.env.OPENAI_API_KEY || process.env.OPENAI_BASE_URL);
}

export function hasOpenAI(): boolean {
  return hasRemote();
}

export function getModelCatalog(cloudEnabled = false): ModelInfo[] {
  const models: ModelInfo[] = [];
  const remote = hasRemote();

  if (remote || cloudEnabled) {
    const engine = remote ? "openai" : "cloud";
    const where = remote ? "OpenAI-compatible API" : "free cloud model";
    models.push({
      id: "luoai",
      name: "luoai",
      description: `Trained AI model (${where}) · code, web, images, memory`,
      engine,
      available: true,
      badge: remote ? "API" : "Free",
    });
    models.push({
      id: "luoai-sd",
      name: "luoai-sd",
      description: "luoai with Luo thinking — shows its reasoning step by step",
      engine,
      available: true,
      badge: "Thinking",
    });
    models.push({
      id: "luo-code",
      name: "luo code",
      description: "Coding model · writes complete code with a live preview on the right",
      engine,
      available: true,
      badge: "Code",
    });
  }

  models.push({
    id: "luoai-local",
    name: "luoai-local",
    description: "Built-in offline engine (no AI model) · tools only",
    engine: "builtin",
    available: true,
  });
  models.push({
    id: "luoai-local-mini",
    name: "luoai-local mini",
    description: "Built-in offline engine · quicker, more concise",
    engine: "builtin",
    available: true,
  });

  return models;
}

export function defaultModel(cloudEnabled = false): string {
  return getModelCatalog(cloudEnabled)[0].id;
}

export function resolveModel(id: string | undefined | null, cloudEnabled = false): ModelInfo {
  const catalog = getModelCatalog(cloudEnabled);
  return (
    catalog.find((m) => m.id === id) ??
    catalog.find((m) => m.id === defaultModel(cloudEnabled)) ??
    catalog[catalog.length - 1]
  );
}

export interface Provider {
  baseUrl: string;
  apiKey?: string;
  model: string;
}

export function providerFor(model: ModelInfo): Provider {
  if (model.engine === "cloud") return { baseUrl: CLOUD_BASE_URL, model: CLOUD_MODEL };
  return {
    baseUrl: (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, ""),
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL || "gpt-4o-mini",
  };
}
