import { google } from "googleapis";
import { db } from "./db";
import { authedYoutubeClient } from "./youtube";

export type YoutubeMetrics = {
  youtubeId: string;
  channelId: string;
  fetchedAt: string;
  publishedAt: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  engagedViews: number | null;
  averageViewDuration: number | null;
  averageViewPercentage: number | null;
  reportViews: number | null;
  reportStart: string;
  reportEnd: string;
};

export function readYoutubeMetrics(json: string | null): YoutubeMetrics | null {
  try { return json ? JSON.parse(json) as YoutubeMetrics : null; } catch { return null; }
}

const number = (value: unknown) => value !== undefined && value !== null && Number.isFinite(Number(value)) ? Number(value) : null;
const DAY = 86400_000;

/** Fetch public counts and, when authorized, watch metrics for the same report window. */
export async function syncYoutubeMetrics(creatorChannelId: string, force = false) {
  const account = await db.youtubeAccount.findUnique({ where: { id: creatorChannelId } });
  if (!account?.channelId) throw new Error("Connect YouTube for this creator channel.");
  const cooldown = force ? 60_000 : 12 * 60 * 60_000;
  if (account.metricsCheckedAt && account.metricsCheckedAt.getTime() > Date.now() - cooldown) return;
  const started = new Date();
  const claim = await db.youtubeAccount.updateMany({
    where: { id: account.id, channelId: account.channelId, metricsCheckedAt: account.metricsCheckedAt },
    data: { metricsCheckedAt: started },
  });
  if (!claim.count) return;
  try {
    const client = await authedYoutubeClient(creatorChannelId, account.channelId);
    const youtube = google.youtube({ version: "v3", auth: client });
    const analytics = google.youtubeAnalytics({ version: "v2", auth: client });
    const clips = await db.clip.findMany({
      where: { youtubeId: { not: null }, video: { creatorChannelId },
        OR: [{ youtubeChannelId: account.channelId }, { youtubeChannelId: null }] },
      select: { id: true, youtubeId: true }, orderBy: { createdAt: "asc" },
    });
    const reportStart = new Date(started.getTime() - 29 * DAY).toISOString().slice(0, 10);
    const reportEnd = new Date(started.getTime() - 2 * DAY).toISOString().slice(0, 10);
    let analyticsError: string | null = null;
    for (let i = 0; i < clips.length; i += 50) {
      const batch = clips.slice(i, i + 50);
      const ids = batch.map((clip) => clip.youtubeId!);
      const videos = await youtube.videos.list({ id: ids, part: ["statistics", "snippet", "status"] }, { timeout: 20_000 });
      let rows: Map<string, Record<string, number>> | null = null;
      if (account.analyticsEnabled && !analyticsError) {
        try {
          const report = await analytics.reports.query({
            ids: "channel==" + account.channelId, startDate: reportStart, endDate: reportEnd,
            dimensions: "video", filters: "video==" + ids.join(","),
            metrics: "views,engagedViews,averageViewDuration,averageViewPercentage",
            maxResults: 200,
          }, { timeout: 20_000 });
          const names = report.data.columnHeaders?.map((column) => column.name!) ?? [];
          rows = new Map((report.data.rows ?? []).map((row) => [
            String(row[names.indexOf("video")]),
            Object.fromEntries(names.filter((name) => name !== "video").map((name) => [name, Number(row[names.indexOf(name)])])),
          ]));
        } catch {
          analyticsError = "Watch metrics could not sync. Enable YouTube Analytics API in Google Cloud and reconnect with analytics access.";
        }
      }
      for (const clip of batch) {
        const video = videos.data.items?.find((item) => item.id === clip.youtubeId);
        // Private or deleted videos and changed destination accounts must not inherit other channels' metrics.
        if (!video || video.snippet?.channelId !== account.channelId) continue;
        const watch = rows?.get(clip.youtubeId!);
        const metrics: YoutubeMetrics = {
          youtubeId: clip.youtubeId!, channelId: account.channelId, fetchedAt: started.toISOString(),
          publishedAt: video.snippet?.publishedAt ?? null,
          views: number(video.statistics?.viewCount), likes: number(video.statistics?.likeCount),
          comments: number(video.statistics?.commentCount), engagedViews: number(watch?.engagedViews),
          averageViewDuration: number(watch?.averageViewDuration), averageViewPercentage: number(watch?.averageViewPercentage),
          reportViews: number(watch?.views), reportStart, reportEnd,
        };
        await db.clip.updateMany({
          where: { id: clip.id, youtubeId: clip.youtubeId, video: { creatorChannelId } },
          data: { youtubeMetrics: JSON.stringify(metrics) },
        });
      }
    }
    await db.youtubeAccount.updateMany({ where: { id: account.id, channelId: account.channelId, metricsCheckedAt: started },
      data: { metricsError: analyticsError } });
  } catch {
    await db.youtubeAccount.updateMany({ where: { id: account.id, channelId: account.channelId, metricsCheckedAt: started },
      data: { metricsError: "YouTube metrics could not sync. Check the channel connection and API quota, then retry." } });
    throw new Error("YouTube metrics could not sync. Check the channel connection and API quota.");
  }
}

export async function processYoutubeMetrics() {
  const account = await db.youtubeAccount.findFirst({
    where: { channelId: { not: null }, OR: [
      { metricsCheckedAt: null }, { metricsCheckedAt: { lte: new Date(Date.now() - 12 * 60 * 60_000) } },
    ] },
    orderBy: { metricsCheckedAt: "asc" }, select: { id: true },
  });
  if (!account) return false;
  await syncYoutubeMetrics(account.id);
  return true;
}
