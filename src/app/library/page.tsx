import Link from "next/link";
import { Plus } from "lucide-react";
import { db } from "@/lib/db";
import { EmptyProjects } from "@/components/project-list";
import { buttonVariants } from "@/components/ui/button";
import { LibraryProjects } from "./library-projects";
import { getCreatorChannels } from "@/lib/creator-channels";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const { active } = await getCreatorChannels();
  const projects = await db.video.findMany({
    where: { creatorChannelId: active.id },
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, channel: true, duration: true, thumbnail: true, status: true, _count: { select: { clips: true } } },
  });

  return (
    <div className="workspace-page">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="workspace-title">Library</h1>
          <p className="mt-2 text-sm text-muted-foreground">Projects for {active.name}</p>
        </div>
        <Link href="/" className={buttonVariants({ size: "lg", className: "min-h-11 gap-2 px-4" })}>
          <Plus aria-hidden />
          New project
        </Link>
      </header>
      <Link href="/presets" className="mb-5 inline-flex min-h-11 items-center text-sm font-medium text-primary underline">Manage presets</Link>

      {projects.length ? <LibraryProjects key={active.id} projects={projects} /> : <EmptyProjects />}
    </div>
  );
}
