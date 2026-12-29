import Link from "next/link";
import { Plus } from "lucide-react";
import { db } from "@/lib/db";
import { EmptyProjects } from "@/components/project-list";
import { buttonVariants } from "@/components/ui/button";
import { LibraryProjects } from "./library-projects";
import { getCreatorChannels } from "@/lib/creator-channels";
import { listGenerationPresets } from "@/lib/generation-presets";
import { PageHeader } from "@/components/page-header";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const { active } = await getCreatorChannels();
  const presets = await listGenerationPresets();
  const projects = await db.video.findMany({
    where: { creatorChannelId: active.id, sourceType: { in: ["clipper", "stats"] } },
    orderBy: { createdAt: "desc" },
    select: { sourceType: true, id: true, title: true, channel: true, duration: true, thumbnail: true, status: true, _count: { select: { clips: true } } },
  });

  return (
    <div className="workspace-page">
      <PageHeader eyebrow={`${active.name} / Workspace`} title="Your content library" description="Every source, every edit, every export. Keep your next story moving." actions={
        <Link href="/" className={buttonVariants({ size: "lg", className: "min-h-11 gap-2 px-4" })}>
          <Plus aria-hidden />
          New project
        </Link>} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-5"><h2 className="text-sm font-medium">{projects.length} {projects.length === 1 ? "project" : "projects"}<span className="ml-2 text-muted-foreground">in this channel</span></h2><Link href="/presets" className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-primary hover:underline">Manage presets</Link></div>

      {projects.length ? <LibraryProjects key={active.id} projects={projects} presets={presets} /> : <EmptyProjects />}
    </div>
  );
}
