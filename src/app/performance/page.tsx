import Link from "next/link";
import { db } from "@/lib/db";
import { getCreatorChannels } from "@/lib/creator-channels";
import { readYoutubeMetrics } from "@/lib/youtube-metrics";
import { readRenderSnapshot } from "@/lib/quality";
import { OPENING_LABELS, performanceGroups } from "@/lib/performance";
import { RefreshResults, UseOpening } from "./refresh-results";
import { OPENING_MODES } from "@/lib/generation-settings";

export const dynamic = "force-dynamic";
const count = (value: number | null) => value === null ? "—" : value.toLocaleString("en-US");
const percent = (value: number | null) => value === null ? "—" : value.toFixed(1) + "%";

export default async function PerformancePage({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const { active } = await getCreatorChannels();
  const { group } = await searchParams;
  const dimension = ["opening", "length", "preset"].includes(group ?? "") ? group! : "opening";
  const [account, clips] = await Promise.all([
    db.youtubeAccount.findUnique({ where: { id: active.id } }),
    db.clip.findMany({ where: { video: { creatorChannelId: active.id }, youtubeId: { not: null } }, orderBy: { createdAt: "desc" } }),
  ]);
  const rows = clips.flatMap((clip) => {
    const metrics = readYoutubeMetrics(clip.youtubeMetrics);
    if (!metrics || metrics.channelId !== account?.channelId || metrics.youtubeId !== clip.youtubeId) return [];
    return [{ clip, metrics, snapshot: readRenderSnapshot(clip.publishedSnapshot) }];
  });
  const groups = performanceGroups(rows, dimension);
  const leading = groups.find((item) => item.retention !== null);
  return (
    <div className="workspace-page">
      <h1 className="workspace-title text-3xl sm:text-4xl">Channel results</h1>
      <p className="mt-2 text-sm text-muted-foreground">{active.name} · Results refresh every 12 hours while the server is running.</p>
      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <RefreshResults />
        {account && !account.analyticsEnabled && <a className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline"
          href={`/api/youtube/auth?channel=${encodeURIComponent(active.id)}&analytics=1`}>Enable watch analytics</a>}
      </div>
      {!account && <p className="mt-4 text-sm">Connect YouTube in <Link href="/settings" className="text-primary underline">Settings</Link> to collect results.</p>}
      {account && !account.analyticsEnabled && <p className="mt-4 text-sm text-muted-foreground">
        Views, likes, and comments use the existing connection. For watch metrics, enable YouTube Analytics API in your Cloud project,
        add the yt-analytics.readonly scope in Data Access, then enable watch analytics here.
      </p>}
      {account?.metricsError && <p role="status" className="mt-4 text-sm text-destructive">{account.metricsError}</p>}
      {account?.metricsCheckedAt && <p className="mt-3 text-xs text-muted-foreground">
        Last sync attempt · {account.metricsCheckedAt.toLocaleString("en-GB", { timeZone: "Asia/Hong_Kong" })} HKT
      </p>}
      {rows[0] && <p className="mt-4 text-sm text-muted-foreground">
        Watch metrics cover {rows[0].metrics.reportStart} to {rows[0].metrics.reportEnd}. Counts show lifetime totals.
        YouTube watch reports can take time to arrive.
      </p>}
      <div className="my-5 flex flex-wrap gap-4 text-sm font-medium">
        {["opening", "length", "preset"].map((item) =>
          <Link key={item} href={`/performance?group=${item}`} aria-current={dimension === item ? "page" : undefined}
            className="min-h-11 py-3 capitalize text-primary underline">{item}</Link>)}
      </div>
      {leading && <p className="mb-4 text-sm">
        {leading.name} currently has the highest average percentage viewed in this comparison ({percent(leading.retention)}, {leading.clips} clips).
        Compare the sample sizes and publish dates before updating your channel preset.
      </p>}
      {leading && dimension === "opening" && OPENING_MODES.map((opening) =>
        OPENING_LABELS[opening] === leading.name ? <UseOpening key={opening} opening={opening} /> : null)}
      {groups.length > 0 && <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Results grouped by {dimension}</caption>
          <thead className="bg-muted"><tr>{["Group", "Clips", "Lifetime views", "Engaged views", "Average viewed"].map((label) => <th key={label} className="p-3">{label}</th>)}</tr></thead>
          <tbody>{groups.map((item) => <tr key={item.name} className="border-t border-border">
            <th className="p-3 font-medium">{item.name}</th><td className="p-3">{item.clips}</td>
            <td className="p-3">{count(item.views)}</td><td className="p-3">{item.watchClips ? count(item.engagedViews) : "—"}</td>
            <td className="p-3">{percent(item.retention)}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      <h2 className="mb-3 mt-7 text-lg font-semibold">Published clips</h2>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">Publish a clip and refresh results to start comparing.</p> : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted"><tr>{["Clip", "Published", "Opening", "Length", "Views", "Likes", "Avg. viewed", "Avg. watch"].map((label) => <th key={label} className="p-3">{label}</th>)}</tr></thead>
            <tbody>{rows.map(({ clip, metrics, snapshot }) => <tr key={clip.id} className="border-t border-border">
              <th className="min-w-48 p-3 font-medium"><a href={`https://youtu.be/${metrics.youtubeId}`} target="_blank" rel="noreferrer" className="text-primary underline">{clip.title}</a></th>
              <td className="whitespace-nowrap p-3">{metrics.publishedAt?.slice(0, 10) ?? "—"}</td>
              <td className="p-3">{snapshot ? OPENING_LABELS[snapshot.settings.opening] : "Unknown"}</td>
              <td className="p-3">{snapshot ? Math.round(snapshot.duration) + "s" : "—"}</td>
              <td className="p-3">{count(metrics.views)}</td><td className="p-3">{count(metrics.likes)}</td>
              <td className="p-3">{percent(metrics.averageViewPercentage)}</td>
              <td className="p-3">{metrics.averageViewDuration === null ? "—" : metrics.averageViewDuration.toFixed(1) + "s"}</td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
