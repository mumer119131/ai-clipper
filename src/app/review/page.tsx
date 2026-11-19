import Link from "next/link";
import { db } from "@/lib/db";
import { getCreatorChannels } from "@/lib/creator-channels";
import { readQualityReport } from "@/lib/quality";
import { ReviewItem } from "./review-item";

export const dynamic = "force-dynamic";

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ held?: string }> }) {
  const { active } = await getCreatorChannels();
  const { held } = await searchParams;
  const clips = await db.clip.findMany({
    where: { video: { creatorChannelId: active.id }, status: "done",
      OR: [{ youtubeId: null }, { tiktokStatus: "scheduled" }, { qualityStatus: { in: ["review", "failed", "rejected"] } }],
      qualityStatus: { in: held === "1" ? ["rejected"] : ["pending", "review", "failed"] } },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, videoId: true, renderVersion: true, qualityStatus: true, qualityReport: true },
  });
  return (
    <div className="workspace-page">
      <h1 className="workspace-title text-3xl sm:text-4xl">Quality review</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {active.name} · Watch flagged exports and approve them to release queued uploads. Re-rendering runs the checks again.
      </p>
      <div className="my-5 flex gap-4 text-sm font-medium">
        <Link className="min-h-11 py-3 text-primary underline" href="/review">Needs review</Link>
        <Link className="min-h-11 py-3 text-primary underline" href="/review?held=1">Held exports</Link>
      </div>
      {clips.length === 0 ? <p className="text-sm text-muted-foreground">No exports in this view.</p> : (
        <div className="grid gap-4">{clips.map(({ qualityReport, ...clip }) =>
          <ReviewItem key={clip.id + clip.renderVersion} clip={{ ...clip, report: readQualityReport(qualityReport) }} />)}</div>
      )}
    </div>
  );
}
