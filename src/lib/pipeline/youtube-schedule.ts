import type { Prisma } from "@prisma/client";
import type { AutopilotPreset } from "@/lib/autopilot";
import { upcomingSlots } from "@/lib/schedule";
import { isRenderedPath } from "./download";

export type YoutubeScheduleSettings = Pick<AutopilotPreset, "slots" | "madeForKids">;

export function canScheduleExport(clip: {
  status: string;
  filePath: string | null;
  youtubeId: string | null;
  youtubeUrl: string | null;
  scheduledAt: Date | null;
  youtubeUpload: unknown;
}) {
  return clip.status === "done" && isRenderedPath(clip.filePath) &&
    !clip.youtubeId && !clip.youtubeUrl && !clip.scheduledAt && !clip.youtubeUpload;
}

export function youtubeClipDestination(creatorChannelId: string, channelId: string | null): Prisma.ClipWhereInput {
  return { OR: [{ youtubeChannelId: channelId ?? "" }, { youtubeChannelId: null, video: { creatorChannelId } }] };
}

export async function availableYoutubeSlots(tx: Prisma.TransactionClient, creatorChannelId: string, channelId: string, slots: string[]) {
  const now = Date.now();
  const future = { gt: new Date(now) };
  const [reservations, published] = await Promise.all([
    tx.youtubeUpload.findMany({ where: { channelId, slot: future }, select: { slot: true } }),
    tx.clip.findMany({ where: { ...youtubeClipDestination(creatorChannelId, channelId), scheduledAt: future }, select: { scheduledAt: true } }),
  ]);
  const taken = new Set([
    ...reservations.map((row) => Math.floor(row.slot!.getTime() / 60_000)),
    ...published.map((row) => Math.floor(row.scheduledAt!.getTime() / 60_000)),
  ]);
  const times = slots.map((time) => {
    const [h, m] = time.split(":").map(Number);
    return { h, m };
  });
  return upcomingSlots(now, 90, times)
    .filter((ms) => ms >= now + 60 * 60_000 && !taken.has(Math.floor(ms / 60_000)))
    .map((ms) => new Date(ms));
}
