import { qualityAllowsUpload } from "./quality";

export const PUBLISHING_PLATFORMS = ["youtube", "facebook", "instagram"] as const;
export type PublishingPlatform = typeof PUBLISHING_PLATFORMS[number];
export type PublishableClip = {
  status: string; qualityStatus: string; filePath: string | null; youtubeId: string | null; youtubeUrl: string | null;
  scheduledAt: Date | null; youtubeUpload: unknown;
  metaPosts: { platform: string; status: string; publishAttempted: boolean }[];
};
export function youtubeCanQueue(qualityStatus: string, mode: "scheduled" | "public") {
  return qualityAllowsUpload(qualityStatus) ||
    (mode === "scheduled" && ["pending", "review"].includes(qualityStatus));
}
export function canBatchPublish(clip: PublishableClip, platform: PublishingPlatform, mode: "now" | "schedule" = "now") {
  if (clip.status !== "done" || !clip.filePath || !/[\\/]renders[\\/]/.test(clip.filePath)) return false;
  if (platform === "youtube") {
    return youtubeCanQueue(clip.qualityStatus, mode === "schedule" ? "scheduled" : "public") &&
      !clip.youtubeId && !clip.youtubeUrl && !clip.scheduledAt && !clip.youtubeUpload;
  }
  if (!qualityAllowsUpload(clip.qualityStatus)) return false;
  const post = clip.metaPosts.find(post => post.platform === platform);
  return !post || (post.status === "cancelled" && !post.publishAttempted);
}
