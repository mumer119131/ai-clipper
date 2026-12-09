"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCreatorChannels } from "@/lib/creator-channels";
import { ensureClipQuality } from "@/lib/quality-review";
import { readQualityReport } from "@/lib/quality";

export async function checkQuality(id: string) {
  const { active } = await getCreatorChannels();
  const clip = await db.clip.findFirst({ where: { id, video: { creatorChannelId: active.id }, status: "done" } });
  if (!clip) return { ok: false, message: "Export unavailable in this creator channel." };
  await ensureClipQuality(id);
  revalidatePath("/review");
  return { ok: true, message: "Quality checks finished." };
}

export async function reviewExport(id: string, version: string | null, decision: "approve" | "reject") {
  if (!["approve", "reject"].includes(decision)) return { ok: false, message: "Choose a review decision." };
  const { active } = await getCreatorChannels();
  const clip = await db.clip.findFirst({
    where: { id, renderVersion: version, status: "done", video: { creatorChannelId: active.id } },
    include: { youtubeUpload: { select: { status: true } }, video: { select: { publishingPaused: true } } },
  });
  if (!clip) return { ok: false, message: "The export changed. Refresh and review the new version." };
  const report = readQualityReport(clip.qualityReport);
  if (!report || clip.qualityStatus === "pending" || (decision === "approve" && report.technicalFailure)) {
    return { ok: false, message: "This export must pass media checks before it can be approved." };
  }
  const result = await db.clip.updateMany({
    where: { id, renderVersion: version, qualityReport: clip.qualityReport, status: "done",
      video: { creatorChannelId: active.id } },
    data: { qualityStatus: decision === "approve" ? "approved" : "rejected", qualityReviewedAt: new Date() },
  });
  revalidatePath("/review");
  revalidatePath(`/videos/${clip.videoId}`);
  if (!result.count) return { ok: false, message: "The export changed. Refresh and review again." };
  if (decision === "reject") return { ok: true, message: "Export held from publishing." };

  const upload = clip.youtubeUpload;
  if (!upload && !clip.youtubeId && !clip.youtubeUrl) {
    return { ok: true, message: "Export approved. To schedule it on YouTube, use Schedule all in the project's exports." };
  }
  if (upload?.status === "attention") {
    return { ok: true, message: "Export approved. Check the YouTube queue for the upload error and retry when it is resolved." };
  }
  if (upload?.status === "pending") {
    return { ok: true, message: clip.video.publishingPaused
      ? "Export approved. Resume publishing to continue its queued upload."
      : "Export approved. YouTube will process its queued upload." };
  }
  return { ok: true, message: "Export approved." };
}
