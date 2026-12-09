"use server";
import { db } from "@/lib/db";
import { readAutopilot } from "@/lib/autopilot";
import { upcomingSlots } from "@/lib/schedule";
import { queueMetaReel } from "@/lib/meta-publishing";
import { canBatchPublish, PUBLISHING_PLATFORMS, type PublishingPlatform } from "@/lib/publishing-plan";
import { scheduleYoutubeExports } from "./actions";
import { revalidatePath } from "next/cache";
import { getCreatorChannels } from "@/lib/creator-channels";

async function load(videoId: string, clipIds: string[]) {
  if (!Array.isArray(clipIds) || clipIds.length > 500 || clipIds.some(id => typeof id !== "string")) throw new Error("Choose up to 500 exports.");
  const { active } = await getCreatorChannels();
  const video = await db.video.findFirst({ where: { id: videoId, creatorChannelId: active.id }, include: { clips: { where: { id: { in: clipIds } }, include: { youtubeUpload: true, metaPosts: true }, orderBy: [{ score: "desc" }, { start: "asc" }] } } });
  if (!video) throw new Error("This project is not in the selected creator channel. Refresh the page.");
  const [youtube, meta] = await Promise.all([db.youtubeAccount.findUnique({ where: { id: active.id } }), db.metaAccount.findUnique({ where: { id: active.id } })]);
  const destinations = [
    { platform: "youtube" as const, id: youtube?.channelId ?? null, name: youtube?.channelTitle ?? "YouTube" },
    { platform: "facebook" as const, id: meta?.pageId ?? null, name: meta?.pageName ?? "Facebook" },
    { platform: "instagram" as const, id: meta?.instagramId ?? null, name: meta?.instagramUsername ? `@${meta.instagramUsername}` : "Instagram" },
  ];
  return { video, youtube, destinations };
}
export async function getPublishingPlan(videoId: string, clipIds: string[], mode: "now" | "schedule" = "now") {
  try {
    const { video, youtube, destinations } = await load(videoId, clipIds);
    const { slots } = readAutopilot(youtube?.autopilotPreset ?? null);
    return { ok: true as const, paused: video.publishingPaused, total: video.clips.length,
      timesHkt: slots.map(slot => { const [h,m] = slot.split(":"); return `${String((Number(h)+3)%24).padStart(2,"0")}:${m}`; }),
      destinations: destinations.map(d => {
        const eligible = d.id ? video.clips.filter(clip => canBatchPublish(clip, d.platform, mode)) : [];
        return { ...d, count: eligible.length, heldForReview: eligible.filter(clip => !canBatchPublish(clip, d.platform, "now")).length };
      }) };
  } catch (error) { return { ok: false as const, message: error instanceof Error ? error.message : "Could not load publishing options." }; }
}
export async function publishExportBatch(videoId: string, clipIds: string[], selected: { platform: PublishingPlatform; destinationId: string }[], mode: "now" | "schedule", consent: boolean, aiGenerated: boolean) {
  if (consent !== true || typeof aiGenerated !== "boolean" || !["now", "schedule"].includes(mode) || !Array.isArray(selected) || !selected.length || selected.length > 3 || selected.some(d => !d || typeof d.platform !== "string" || typeof d.destinationId !== "string") || new Set(selected.map(d => d.platform)).size !== selected.length || selected.some(d => !PUBLISHING_PLATFORMS.includes(d.platform))) return { ok: false, message: "Choose destinations and approve publishing this batch.", queued: 0, failures: [] as string[] };
  let queued = 0;
  let heldForReview = 0;
  const failures: string[] = [];
  try {
    const { video, youtube, destinations } = await load(videoId, clipIds);
    if (video.publishingPaused) throw new Error("Publishing is paused for this project. Resume it before queuing a batch.");
    for (const chosen of selected) if (!destinations.some(d => d.platform === chosen.platform && d.id && d.id === chosen.destinationId)) throw new Error("A publishing connection changed. Reopen the dialog to review destinations.");
    const { slots } = readAutopilot(youtube?.autopilotPreset ?? null);
    const candidates = mode === "schedule" ? upcomingSlots(Date.now(), 90, slots.map(slot => { const [h,m] = slot.split(":").map(Number); return {h,m}; })).filter(t => t > Date.now() + 3_600_000).map(t => new Date(t)) : undefined;
    for (const destination of selected) {
      const clips = video.clips.filter(clip => canBatchPublish(clip, destination.platform, mode));
      if (destination.platform === "youtube") {
        const result = await scheduleYoutubeExports(videoId, destination.destinationId, clips.map(c => c.id), mode === "now" ? "public" : "scheduled");
        if (!result.ok) failures.push(`YouTube: ${result.message}`);
        else {
          queued += "count" in result ? result.count : 0;
          heldForReview += "heldForReview" in result ? result.heldForReview : 0;
        }
      } else for (const clip of clips) {
        try {
          let hashtags: string[] = []; try { hashtags = JSON.parse(clip.hashtags); } catch { /* Use title if no valid tags. */ }
          const caption = [clip.title, hashtags.filter(tag => typeof tag === "string").map(tag => `#${tag}`).join(" ")].filter(Boolean).join("\n\n").slice(0,2200);
          await queueMetaReel(clip.id, { platform: destination.platform, destinationId: destination.destinationId, caption, aiGenerated, scheduledAt: new Date(), slotCandidates: candidates }); queued++;
        } catch (error) { failures.push(`${destination.platform} · ${clip.title}: ${error instanceof Error ? error.message : "Could not queue."}`); }
      }
    }
    revalidatePath(`/videos/${videoId}`);
    return { ok: failures.length === 0, queued, message: `${queued} platform ${queued === 1 ? "post" : "posts"} queued${mode === "schedule" ? " for scheduled release" : " for public publishing"}.${heldForReview ? ` ${heldForReview} YouTube ${heldForReview === 1 ? "upload" : "uploads"} will wait for quality approval.` : ""}`, failures };
  } catch (error) { return { ok: false, queued, message: error instanceof Error ? error.message : "Could not queue the batch.", failures }; }
}
