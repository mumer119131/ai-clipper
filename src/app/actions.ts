"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { fetchMetadata, isYoutubeUrl, type VideoMetadata } from "@/lib/ytdlp";
import { parseSettings, type GenerationSettings } from "@/lib/generation-settings";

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
  metadata: VideoMetadata,
  settings: GenerationSettings,
): Promise<void> {
  // parseSettings re-validates on the server — never trust client values
  const safeSettings = parseSettings(JSON.stringify(settings));
  const video = await db.video.create({
    data: {
      ytId: metadata.ytId,
      url: metadata.url,
      title: metadata.title,
      channel: metadata.channel,
      duration: metadata.duration,
      thumbnail: metadata.thumbnail,
      status: "processing",
      settings: JSON.stringify(safeSettings),
      jobs: { create: { stage: "ingest", status: "queued" } },
    },
  });
  redirect(`/videos/${video.id}`);
}
