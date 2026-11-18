import "server-only";
import { db } from "@/lib/db";
import { getConnectedAccount, getTiktokPostStatus } from "@/lib/tiktok";

export async function refreshTiktokPosts(videoId: string) {
  const video = await db.video.findUnique({ where: { id: videoId }, select: { creatorChannelId: true } });
  if (!video) return;
  const account = await getConnectedAccount(video.creatorChannelId);
  if (!account) return;

  // Claim each check before calling TikTok so multiple tabs share the same poll.
  const now = new Date();
  const due = {
    OR: [{ tiktokCheckedAt: null }, { tiktokCheckedAt: { lte: new Date(now.getTime() - 15_000) } }],
  };
  const clips = await db.clip.findMany({
    where: {
      videoId,
      tiktokStatus: { in: ["submitted", "processing"] },
      tiktokPublishId: { not: null },
      AND: [due, { OR: [{ tiktokOpenId: null }, { tiktokOpenId: account.openId }] }],
    },
    orderBy: { tiktokCheckedAt: "asc" },
    take: 3,
    select: { id: true, tiktokPublishId: true },
  });

  for (const clip of clips) {
    if (!clip.tiktokPublishId) continue;
    const pending = {
      id: clip.id,
      tiktokPublishId: clip.tiktokPublishId,
      tiktokStatus: { in: ["submitted", "processing"] },
    };
    const { count } = await db.clip.updateMany({
      where: { ...pending, ...due },
      data: { tiktokCheckedAt: now },
    });
    if (!count) continue;

    try {
      const post = await getTiktokPostStatus(account, clip.tiktokPublishId);
      if (!post) continue;
      await db.clip.updateMany({
        where: { ...pending, tiktokCheckedAt: now },
        data: {
          tiktokStatus: post.status,
          tiktokUrl: post.status === "published" ? post.url : undefined,
          tiktokError: post.status === "failed" ? post.error : null,
        },
      });
    } catch {
      // Keep the last known status if a status check fails. The next poll can retry.
    }
  }
}
