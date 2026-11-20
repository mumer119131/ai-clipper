import { db } from "@/lib/db";
import { getCreatorChannels } from "@/lib/creator-channels";
import { PageHeader } from "@/components/page-header";
import { Reuploader } from "./reuploader";
export const dynamic = "force-dynamic";
export default async function ReuploaderPage() {
  const { active } = await getCreatorChannels();
  const [routes, jobs, bot] = await Promise.all([
    db.reuploadRoute.findMany({ where: { creatorChannelId: active.id, enabled: true }, select: { id: true, name: true, alias: true, delivery: true, platforms: true }, orderBy: { name: "asc" } }),
    db.reuploadJob.findMany({ where: { creatorChannelId: active.id }, orderBy: { createdAt: "desc" }, take: 100, include: { video: { select: { clips: { select: { id: true }, take: 1 } } } } }),
    db.discordSettings.findUnique({ where: { id: "default" }, select: { status: true, enabled: true } }),
  ]);
  return <div className="workspace-page"><PageHeader eyebrow={`${active.name} / Workspace`} title="One link. Every destination." description="Reupload complete videos from YouTube, X, and Instagram. Send a link here or use /reupload in Discord, with routes that keep your channels organized." /><Reuploader key={active.id} routes={routes} jobs={jobs.map(({ video, ...j }) => ({ ...j, createdAt: j.createdAt.toISOString(), updatedAt: j.updatedAt.toISOString(), leaseUntil: undefined, notifiedAt: undefined, previewClipId: video?.clips[0]?.id || null }))} botStatus={bot?.enabled ? bot.status : "disabled"} /></div>;
}
