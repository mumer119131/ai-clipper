"use server";

import { rm } from "fs/promises";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getConnectedAccount, uploadClip } from "@/lib/youtube";

export async function retryJob(videoId: string): Promise<void> {
  const job = await db.job.findFirst({ where: { videoId }, orderBy: { createdAt: "desc" } });
  if (!job || job.status === "running" || job.status === "queued") return;

  // Full restart from analysis: transcript is cached in the DB, so only the
  // AI pass re-runs. Existing suggestions get replaced by the runner.
  await db.job.update({
    where: { id: job.id },
    data: { status: "queued", stage: "ingest", progress: 0, error: null },
  });
  await db.video.update({ where: { id: videoId }, data: { status: "processing" } });
  revalidatePath(`/videos/${videoId}`);
}

/** Approve / reject / un-reject a suggested clip during review. */
export async function setClipApproval(
  clipId: string,
  approved: boolean,
): Promise<void> {
  const clip = await db.clip.findUnique({ where: { id: clipId } });
  if (!clip) return;
  // Rendered clips can't be un-approved from here — they're already done.
  if (clip.status === "done" || clip.status === "rendering") return;
  await db.clip.update({
    where: { id: clipId },
    data: { status: approved ? "approved" : "rejected" },
  });
  revalidatePath(`/videos/${clip.videoId}`);
}

export async function approveAllClips(videoId: string): Promise<void> {
  await db.clip.updateMany({
    where: { videoId, status: { in: ["suggested", "rejected"] } },
    data: { status: "approved" },
  });
  revalidatePath(`/videos/${videoId}`);
}

/** Change a clip's in/out points. Invalidates its downloaded/rendered files. */
export async function setClipBounds(
  clipId: string,
  start: number,
  end: number,
): Promise<{ ok: boolean; message: string }> {
  const clip = await db.clip.findUnique({
    where: { id: clipId },
    include: { video: true },
  });
  if (!clip) return { ok: false, message: "Clip not found." };

  const safeStart = Math.max(0, Math.min(start, clip.video.duration - 10));
  const safeEnd = Math.min(clip.video.duration, Math.max(end, safeStart + 10));
  if (safeEnd - safeStart < 10) return { ok: false, message: "Clip must be at least 10 seconds." };
  if (safeEnd - safeStart > 300) return { ok: false, message: "Clip can't be longer than 5 minutes." };

  const boundsChanged =
    Math.abs(safeStart - clip.start) > 0.05 || Math.abs(safeEnd - clip.end) > 0.05;

  if (boundsChanged) {
    // Old footage no longer matches — delete stale files and force a re-download
    for (const p of [clip.rawPath, clip.filePath]) {
      if (p) await rm(p, { force: true }).catch(() => {});
    }
    await db.clip.update({
      where: { id: clipId },
      data: {
        start: safeStart,
        end: safeEnd,
        rawPath: null,
        filePath: null,
        // A trimmed clip is implicitly one you want — mark approved
        status: "approved",
      },
    });
  }

  revalidatePath(`/videos/${clip.videoId}`);
  return { ok: true, message: boundsChanged ? "Trim saved — clip will re-render." : "No change." };
}

/** Queue the finalize pass: download + render everything approved. */
export async function renderApprovedClips(videoId: string): Promise<{ ok: boolean; message: string }> {
  const job = await db.job.findFirst({ where: { videoId }, orderBy: { createdAt: "desc" } });
  if (!job) return { ok: false, message: "No job found for this video." };
  if (job.status === "running" || job.status === "queued")
    return { ok: false, message: "The pipeline is already running." };

  const approved = await db.clip.count({ where: { videoId, status: "approved" } });
  if (approved === 0) return { ok: false, message: "Approve at least one clip first." };

  await db.job.update({
    where: { id: job.id },
    data: { status: "queued", stage: "finalize", progress: 0, error: null },
  });
  await db.video.update({ where: { id: videoId }, data: { status: "processing" } });
  revalidatePath(`/videos/${videoId}`);
  return { ok: true, message: `Rendering ${approved} clip(s)…` };
}

/** Re-render one finished clip (e.g. after the template/settings changed). */
export async function rerenderClip(clipId: string): Promise<{ ok: boolean; message: string }> {
  const clip = await db.clip.findUnique({ where: { id: clipId } });
  if (!clip) return { ok: false, message: "Clip not found." };

  // Keep the raw footage; clear the rendered file (and effect placements, so
  // they're re-decided) so the finalize pass redoes it
  await db.clip.update({
    where: { id: clipId },
    data: { filePath: clip.rawPath, effects: null, status: "approved" },
  });
  return renderApprovedClips(clip.videoId);
}

/** Publish a rendered clip to the connected YouTube channel. */
export async function publishClipToYoutube(
  clipId: string,
  input: { title: string; description: string; tags: string[]; privacy: "private" | "unlisted" | "public" },
): Promise<{ ok: boolean; message: string; url?: string }> {
  const account = await getConnectedAccount();
  if (!account) return { ok: false, message: "Connect a YouTube channel in Settings first." };

  const clip = await db.clip.findUnique({ where: { id: clipId } });
  if (!clip?.filePath) return { ok: false, message: "Clip has no rendered file yet." };
  if (!clip.filePath.includes("/renders/")) {
    return { ok: false, message: "Only rendered clips can be published." };
  }
  if (clip.youtubeId) return { ok: false, message: "This clip is already published." };
  if (!input.title.trim()) return { ok: false, message: "A title is required." };

  try {
    const { videoId, url } = await uploadClip({
      filePath: clip.filePath,
      title: input.title,
      description: input.description,
      tags: input.tags,
      privacy: input.privacy,
    });
    await db.clip.update({ where: { id: clipId }, data: { youtubeId: videoId, youtubeUrl: url } });
    revalidatePath(`/videos/${clip.videoId}`);
    return { ok: true, message: "Published to YouTube (as a private draft).", url };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    // Surface the most common failures in plain language
    let message = raw.slice(0, 250);
    if (/quota/i.test(raw)) message = "YouTube upload quota exceeded for today (~6 uploads/day).";
    else if (/invalid_grant|token/i.test(raw)) message = "YouTube session expired — reconnect in Settings.";
    return { ok: false, message };
  }
}

/** Self clip finder: parse the JSON the user pasted from their own AI. */
export async function submitClipFinderOutput(
  videoId: string,
  raw: string,
): Promise<{ ok: boolean; message: string }> {
  const { parseClipFinderOutput } = await import("@/lib/pipeline/manual");
  const { parseSettings } = await import("@/lib/generation-settings");

  const video = await db.video.findUnique({
    where: { id: videoId },
    include: { transcripts: { take: 1 }, jobs: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (!video) return { ok: false, message: "Video not found." };
  if (!video.transcripts[0]) return { ok: false, message: "Transcript not ready yet." };

  const segments = JSON.parse(video.transcripts[0].segments);
  const settings = parseSettings(video.settings);

  let specs;
  try {
    specs = parseClipFinderOutput(raw, segments, settings);
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Could not parse the output." };
  }

  await db.clip.deleteMany({ where: { videoId } });
  await db.clip.createMany({
    data: specs.map((spec) => ({
      videoId,
      start: spec.start,
      end: spec.end,
      title: spec.title,
      hook: spec.hook,
      reason: spec.reason,
      category: spec.category,
      score: spec.score,
      hashtags: JSON.stringify(spec.hashtags),
      ytTitle: spec.ytTitle,
      ytDescription: spec.ytDescription,
      status: "suggested",
    })),
  });

  const job = video.jobs[0];
  if (job) {
    await db.job.update({
      where: { id: job.id },
      data: { stage: "review", status: "awaiting", progress: 0, error: null },
    });
  }
  revalidatePath(`/videos/${videoId}`);
  return { ok: true, message: `Loaded ${specs.length} clip(s) — review them below.` };
}

/**
 * Title + description for the publish dialog. Returns cached AI metadata if
 * present; otherwise generates it (when a provider is configured) and caches
 * it, or falls back to the clip's hook + hashtags.
 */
export async function prepareClipMetadata(
  clipId: string,
): Promise<{ title: string; description: string; generated: boolean }> {
  const clip = await db.clip.findUnique({
    where: { id: clipId },
    include: { video: { include: { transcripts: { take: 1 } } } },
  });
  if (!clip) return { title: "", description: "", generated: false };

  const hashtags: string[] = JSON.parse(clip.hashtags);
  const fallback = () => ({
    title: clip.title,
    description: [clip.hook, hashtags.map((h) => `#${h}`).join(" ")].filter(Boolean).join("\n\n"),
    generated: false,
  });

  // Cached from a previous open
  if (clip.ytTitle && clip.ytDescription) {
    return { title: clip.ytTitle, description: clip.ytDescription, generated: true };
  }

  const { defaultProvider, modelFor } = await import("@/lib/ai/providers");
  const provider = await defaultProvider();
  if (!provider) return fallback();

  try {
    const { generateYoutubeMeta } = await import("@/lib/pipeline/youtube-meta");
    const { excerptFor } = await import("@/lib/excerpt");
    const segments = clip.video.transcripts[0]
      ? JSON.parse(clip.video.transcripts[0].segments)
      : [];
    const meta = await generateYoutubeMeta({
      model: modelFor(provider),
      local: provider.kind === "ollama",
      clipTitle: clip.title,
      hook: clip.hook,
      reason: clip.reason,
      category: clip.category,
      hashtags,
      excerpt: excerptFor(segments, clip.start, clip.end),
    });
    await db.clip.update({
      where: { id: clipId },
      data: { ytTitle: meta.title, ytDescription: meta.description },
    });
    return { ...meta, generated: true };
  } catch {
    return fallback();
  }
}

/** Suggested next posting slot (PKT) based on already-scheduled uploads. */
export async function getScheduleSuggestion(): Promise<{
  iso: string;
  inputValue: string;
  label: string;
}> {
  const { suggestNextSlot, toPktInputValue, formatPkt } = await import("@/lib/schedule");
  const taken = await db.clip.findMany({
    where: { scheduledAt: { gt: new Date() } },
    select: { scheduledAt: true },
  });
  const ms = suggestNextSlot(taken.map((t) => t.scheduledAt!.getTime()));
  return { iso: new Date(ms).toISOString(), inputValue: toPktInputValue(ms), label: formatPkt(ms) };
}

/** Upload a rendered clip now but schedule its public release for `publishAtIso`. */
export async function scheduleClipUpload(
  clipId: string,
  input: { title: string; description: string; tags: string[]; publishAtIso: string },
): Promise<{ ok: boolean; message: string; url?: string }> {
  const account = await getConnectedAccount();
  if (!account) return { ok: false, message: "Connect a YouTube channel in Settings first." };

  const clip = await db.clip.findUnique({ where: { id: clipId } });
  if (!clip?.filePath) return { ok: false, message: "Clip has no rendered file yet." };
  if (!clip.filePath.includes("/renders/")) {
    return { ok: false, message: "Only rendered clips can be published." };
  }
  if (clip.youtubeId) return { ok: false, message: "This clip is already published or scheduled." };
  if (!input.title.trim()) return { ok: false, message: "A title is required." };

  const publishAt = new Date(input.publishAtIso);
  if (isNaN(publishAt.getTime())) return { ok: false, message: "Invalid schedule time." };
  if (publishAt.getTime() < Date.now() + 10 * 60_000) {
    return { ok: false, message: "Pick a time at least 10 minutes from now." };
  }

  try {
    const { videoId, url } = await uploadClip({
      filePath: clip.filePath,
      title: input.title,
      description: input.description,
      tags: input.tags,
      privacy: "private",
      publishAt: publishAt.toISOString(),
    });
    await db.clip.update({
      where: { id: clipId },
      data: { youtubeId: videoId, youtubeUrl: url, scheduledAt: publishAt },
    });
    revalidatePath(`/videos/${clip.videoId}`);
    return { ok: true, message: "Uploaded — scheduled to publish on YouTube.", url };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    let message = raw.slice(0, 250);
    if (/quota/i.test(raw)) message = "YouTube upload quota exceeded for today (~6 uploads/day).";
    else if (/invalid_grant|token/i.test(raw)) message = "YouTube session expired — reconnect in Settings.";
    return { ok: false, message };
  }
}
