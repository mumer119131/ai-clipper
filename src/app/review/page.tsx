import { ShieldCheck } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/page-header";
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
      <PageHeader eyebrow={`${active.name} / Publishing`} title="A final look before it goes live." description="Watch flagged exports, check the opening, and approve clips for queued uploads. Re-rendering runs the checks again." actions={<span className="rounded-full border border-border bg-card px-4 py-2 text-sm text-muted-foreground">{clips.length} {held === "1" ? "held" : "to review"}</span>} />
      <nav aria-label="Review queue" className="section-tabs mb-6">
        <Link className="section-tab" aria-current={held !== "1" ? "page" : undefined} href="/review">Needs review</Link>
        <Link className="section-tab" aria-current={held === "1" ? "page" : undefined} href="/review?held=1">Held exports</Link>
      </nav>
      {clips.length === 0 ? <EmptyState icon={<ShieldCheck />} title={held === "1" ? "No held exports" : "You’re all caught up"} description={held === "1" ? "Clips you hold will appear here until you’re ready to revisit them." : "Exports that need your attention will appear here before they are published."} action={<Link href="/library" className="section-tab text-primary">Go to library</Link>} /> : (
        <div className="grid gap-4">{clips.map(({ qualityReport, ...clip }) =>
          <ReviewItem key={clip.id + clip.renderVersion} clip={{ ...clip, report: readQualityReport(qualityReport) }} />)}</div>
      )}
    </div>
  );
}
