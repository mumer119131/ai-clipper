"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { defaultProvider } from "@/lib/ai/providers";
import { getConnectedAccount, isYoutubeConfigured } from "@/lib/youtube";
import { validateAutopilot, type AutopilotPreset } from "@/lib/autopilot";
import { fetchMetadata, isYoutubeUrl, type VideoMetadata } from "@/lib/ytdlp";
import { COUNT_BOUNDS, parseSettings, type GenerationSettings } from "@/lib/generation-settings";
import { compactContext, MAX_SOURCE_DESCRIPTION } from "@/lib/pipeline/editorial-context";

export type PreviewResult =
  | { ok: true; metadata: VideoMetadata }
  | { ok: false; message: string };

export async function previewVideo(url: string): Promise<PreviewResult> {
  if (!isYoutubeUrl(url)) {
    return { ok: false, message: "That doesn't look like a YouTube video URL." };
  }
  try {
    const metadata = await fetchMetadata(url);
    if (metadata.isLive) {
      return {
        ok: false,
        message: "This stream is still live. Paste the VOD link once the stream has ended.",
      };
    }
    if (metadata.duration < 120) {
      return { ok: false, message: "Video is under 2 minutes — too short to clip." };
    }
    return { ok: true, metadata };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/Video unavailable|Private video/i.test(message)) {
      return { ok: false, message: "This video is private or unavailable." };
    }
    return { ok: false, message: "Could not read that video. Check the URL and try again." };
  }
}

export async function startClipJob(
  creatorChannelId: string,
  metadata: VideoMetadata,
  settings: GenerationSettings,
): Promise<void> {
  if (!metadata.hasSubtitles) throw new Error("This video needs YouTube captions to find clips.");

  // parseSettings re-validates on the server — never trust client values
  const safeSettings = parseSettings(JSON.stringify(settings), COUNT_BOUNDS.max);
  const video = await db.video.create({
    data: {
      creatorChannelId,
      ytId: metadata.ytId,
      url: metadata.url,
      title: metadata.title,
      channel: metadata.channel,
      sourceDescription: compactContext(metadata.sourceDescription, MAX_SOURCE_DESCRIPTION) || null,
      duration: metadata.duration,
      thumbnail: metadata.thumbnail,
      status: "processing",
      settings: JSON.stringify(safeSettings),
      jobs: { create: { stage: "ingest", status: "queued" } },
    },
  });
  redirect(`/videos/${video.id}`);
}

export async function saveAutopilotPreset(creatorChannelId: string, channelId: string, value: AutopilotPreset) {
  const validation = validateAutopilot(value);
  if (!validation.ok) return validation;
  const { preset } = validation;
  const saved = await db.youtubeAccount.updateMany({
    where: { id: creatorChannelId, channelId },
    data: { autopilotPreset: JSON.stringify(preset) },
  });
  if (!saved.count) return { ok: false, message: "The connected YouTube channel changed. Reload this page." };
  revalidatePath("/");
  return { ok: true, message: "Autopilot preset saved." };
}

export async function startAutopilot(url: string, creatorChannelId: string, channelId: string, value: AutopilotPreset) {
  const validation = validateAutopilot(value);
  if (!validation.ok) return validation;
  const { preset } = validation;
  const [account, provider] = await Promise.all([getConnectedAccount(creatorChannelId), defaultProvider()]);
  if (!isYoutubeConfigured() || !account?.channelId || account.channelId !== channelId) {
    return { ok: false, message: "Connect or verify your YouTube channel in Settings." };
  }
  if (!provider) return { ok: false, message: "Add an AI provider in Settings." };
  const result = await previewVideo(url);
  if (!result.ok) return result;
  const metadata = result.metadata;
  if (!metadata.hasSubtitles) return { ok: false, message: "This video needs YouTube captions to find clips." };

  const autopilotKey = `${creatorChannelId}:${channelId}:${metadata.ytId}`;
  const { settings, ...publishing } = preset;
  const request = {
    where: { autopilotKey },
    update: {},
    create: {
      creatorChannelId,
      autopilotKey,
      ytId: metadata.ytId,
      url: metadata.url,
      title: metadata.title,
      channel: metadata.channel,
      sourceDescription: compactContext(metadata.sourceDescription, MAX_SOURCE_DESCRIPTION) || null,
      duration: metadata.duration,
      thumbnail: metadata.thumbnail,
      status: "processing",
      settings: JSON.stringify(settings),
      autopilot: JSON.stringify({ ...publishing, channelId }),
      jobs: { create: { stage: "ingest", status: "queued" } },
    },
    select: { id: true },
  } as const;
  const video = await db.video.upsert(request).catch(async (err) => {
    if ((err as { code?: string }).code !== "P2002") throw err;
    return db.video.findUniqueOrThrow({ where: { autopilotKey }, select: { id: true } });
  });
  redirect(`/videos/${video.id}`);
}
