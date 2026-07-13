import { generateObject, generateText, type LanguageModel } from "ai";
import { z } from "zod";

/**
 * Provider-tolerant structured generation. Strict generateObject works great
 * on Anthropic/OpenAI, but self-hosted models behind OpenAI-compatible
 * endpoints (Ollama) often fail schema enforcement or prepend <think> blocks.
 * Fallback: plain text generation with the JSON schema in the prompt, then
 * extract + validate manually.
 */
export async function generateStructured<T extends z.ZodTypeAny>(opts: {
  model: LanguageModel;
  schema: T;
  prompt: string;
  /** Set for self-hosted/local models: skips retries and disables qwen-style thinking. */
  local?: boolean;
  /** If the model returns a bare JSON array, wrap it as { [arrayKey]: [...] }. */
  arrayKey?: string;
}): Promise<z.infer<T>> {
  const { model, schema, local = false, arrayKey } = opts;
  // Qwen-family models honor /no_think to skip their (very expensive on a
  // laptop) hidden reasoning phase; other models ignore the stray token.
  const prompt = local ? `${opts.prompt}\n/no_think` : opts.prompt;
  // Retrying a failed local generation just burns the same GPU minutes again.
  const maxRetries = local ? 0 : 2;

  try {
    const { object } = await generateObject({ model, schema, prompt, maxRetries });
    return object as z.infer<T>;
  } catch (strictError) {
    const jsonSchema = JSON.stringify(z.toJSONSchema(schema));
    const { text } = await generateText({
      model,
      maxRetries,
      prompt: [
        prompt,
        ``,
        `Respond with ONLY a JSON object matching this JSON schema — no prose, no markdown fences, no reasoning:`,
        jsonSchema,
      ].join("\n"),
    });
    try {
      let parsed = extractJson(text);
      if (Array.isArray(parsed) && arrayKey) parsed = { [arrayKey]: parsed };
      return schema.parse(parsed) as z.infer<T>;
    } catch {
      const reason = strictError instanceof Error ? strictError.message : String(strictError);
      console.error("[structured] fallback output rejected. Raw (first 400):", text.slice(0, 400));
      throw new Error(
        `The AI model could not produce valid structured output (${reason.slice(0, 120)}). ` +
          `Smaller local models sometimes struggle with this — try a larger model or a hosted provider.`,
      );
    }
  }
}

function extractJson(raw: string): unknown {
  let text = raw
    // Qwen/DeepSeek-style reasoning preambles
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    // markdown fences
    .replace(/```(?:json)?/g, "")
    .trim();

  const objStart = text.indexOf("{");
  const arrStart = text.indexOf("[");
  const isArray = arrStart !== -1 && (objStart === -1 || arrStart < objStart);
  const first = isArray ? arrStart : objStart;
  const last = text.lastIndexOf(isArray ? "]" : "}");
  if (first === -1 || last <= first) throw new Error("No JSON found in model output");
  return JSON.parse(text.slice(first, last + 1));
}
