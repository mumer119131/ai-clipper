export const PUBLISHING_PLATFORMS = ["youtube", "facebook", "instagram"] as const;
export type PublishingPlatform = typeof PUBLISHING_PLATFORMS[number];
export type PublishableClip = {
  status: string; qualityStatus: string; filePath: string | null; youtubeId: string | null; youtubeUrl: string | null;
  scheduledAt: Date | null; youtubeUpload: unknown;
  metaPosts: { platform: string; status: string; publishAttempted: boolean }[];
};
export function canBatchPublish(clip: PublishableClip, platform: PublishingPlatform) {
  if (clip.status !== "done" || !clip.filePath || !/[\\/]renders[\\/]/.test(clip.filePath) || !["passed", "approved"].includes(clip.qualityStatus)) return false;
  if (platform === "youtube") return !clip.youtubeId && !clip.youtubeUrl && !clip.scheduledAt && !clip.youtubeUpload;
  const post = clip.metaPosts.find(post => post.platform === platform);
  return !post || (post.status === "cancelled" && !post.publishAttempted);
}
