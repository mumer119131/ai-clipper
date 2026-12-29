import "server-only";
import { db } from "@/lib/db";

export async function publishingDestinations(channelId: string) {
  const [youtube, meta] = await Promise.all([db.youtubeAccount.findUnique({ where: { id: channelId }, select: { channelId: true, channelTitle: true, autopilotPreset: true } }), db.metaAccount.findUnique({ where: { id: channelId }, select: { pageId: true, pageName: true, instagramId: true, instagramUsername: true } })]);
  const destinations = [
    { platform: "youtube" as const, id: youtube?.channelId ?? null, name: youtube?.channelTitle ?? "YouTube" },
    { platform: "facebook" as const, id: meta?.pageId ?? null, name: meta?.pageName ?? "Facebook" },
    { platform: "instagram" as const, id: meta?.instagramId ?? null, name: meta?.instagramUsername ? `@${meta.instagramUsername}` : "Instagram" },
  ];
  return { youtube, destinations };
}
