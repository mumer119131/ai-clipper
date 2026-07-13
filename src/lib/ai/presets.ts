export type ProviderKind = "anthropic" | "openai" | "ollama";

export const PROVIDER_PRESETS: Record<
  ProviderKind,
  { label: string; defaultModel: string; models: string[]; needsKey: boolean; defaultBaseUrl?: string }
> = {
  anthropic: {
    label: "Anthropic (Claude)",
    defaultModel: "claude-opus-4-8",
    models: ["claude-opus-4-8", "claude-sonnet-5", "claude-haiku-4-5"],
    needsKey: true,
  },
  openai: {
    label: "OpenAI (GPT)",
    defaultModel: "gpt-4o",
    models: ["gpt-4o", "gpt-4o-mini", "gpt-4.1"],
    needsKey: true,
  },
  ollama: {
    label: "Ollama (self-hosted)",
    defaultModel: "llama3.1",
    models: ["llama3.1", "llama3.2", "qwen2.5", "mistral"],
    needsKey: false,
    defaultBaseUrl: "http://localhost:11434/v1",
  },
};
