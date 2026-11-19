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
  const clip = await db.clip.findFirst({ where: { id, renderVersion: version, status: "done", video: { creatorChannelId: active.id } } });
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
  return { ok: Boolean(result.count), message: result.count
    ? decision === "approve" ? "Export approved. Its queued upload can continue." : "Export held from publishing."
    : "The export changed. Refresh and review again." };
}
