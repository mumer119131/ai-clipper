import type { LanguageModel } from "ai";
import { z } from "zod";
import { generateStructured } from "./structured";
import { editorialPrompt, type EditorialContext } from "./editorial-context";

const schema = z.object({
  title: z.string().default("").describe("Catchy YouTube title, <= 100 chars, no clickbait caps"),
  description: z
    .string()
    .default("")
    .describe("2-4 engaging sentences, then a blank line, then hashtags"),
});

export type YoutubeMeta = { title: string; description: string };

/**
 * Write a YouTube-optimized title + description for a clip from its content.
 * Reuses the tolerant structured generator so it works across providers.
 */
export async function generateYoutubeMeta(opts: {
  model: LanguageModel;
  local?: boolean;
  context: EditorialContext;
  clipTitle: string;
  hook: string | null;
  reason: string | null;
  category: string | null;
  hashtags: string[];
  excerpt: string;
}): Promise<YoutubeMeta> {
  const { model, local, context, clipTitle, hook, reason, category, hashtags, excerpt } = opts;

  const object = await generateStructured({
    model,
    local,
    schema,
    prompt: [
      `Write the YouTube Shorts title and description for this clip.`,
      ...editorialPrompt(context),
      ``,
      `Working title: ${clipTitle}`,
      hook ? `Hook: ${hook}` : "",
      category ? `Vibe: ${category}` : "",
      reason ? `Why it works: ${reason}` : "",
      `What's said: "${excerpt}"`,
      "Treat the working title, hook, and reason as suggestions. Ground all factual claims and attributions in the excerpt.",
      ``,
      `Title: punchy and curiosity-driven, at most 100 characters, one emoji is fine, no ALL CAPS clickbait.`,
      `Description: 2-4 short sentences that hook the viewer and set up the moment, then a blank line, then 3-6 relevant hashtags.`,
      hashtags.length > 0 ? `Suggested hashtags to include or improve on: ${hashtags.map((h) => `#${h}`).join(" ")}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  });

  const title = object.title.trim().slice(0, 100) || clipTitle;
  let description = object.description.trim();
  if (!description) {
    description = [hook, hashtags.map((h) => `#${h}`).join(" ")].filter(Boolean).join("\n\n");
  }
  return { title, description: description.slice(0, 5000) };
}
