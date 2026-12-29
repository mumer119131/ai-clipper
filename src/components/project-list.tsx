import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, Film, FolderOpen } from "lucide-react";
import { EmptyState } from "@/components/page-header";
import { cn, formatDuration } from "@/lib/utils";

const projectStatuses = {
  pending: { label: "Pending", style: "bg-muted text-muted-foreground" },
  processing: { label: "Processing", style: "bg-info/12 text-info" },
  review: { label: "Needs review", style: "bg-warning/12 text-warning" },
  ready: { label: "Ready", style: "bg-success/12 text-success" },
  failed: { label: "Failed", style: "bg-destructive/12 text-destructive" },
};

export const projectStatusOptions = Object.entries(projectStatuses).map(([value, { label }]) => ({ value, label }));

export type ProjectSummary = {
  sourceType?: string;
  id: string;
  title: string;
  channel: string | null;
  duration: number;
  thumbnail: string | null;
  status: string;
  _count: { clips: number };
};

export function ProjectStatus({ status }: { status: string }) {
  const { label, style } = projectStatuses[status as keyof typeof projectStatuses] ?? projectStatuses.pending;
  return (
    <span className={cn("inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium", style)}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {label}
    </span>
  );
}

export function ProjectList({ projects, actions, selection }: {
  projects: ProjectSummary[];
  selection?: { selected: string[]; toggle: (id: string) => void };
  actions?: (project: ProjectSummary) => ReactNode;
}) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {projects.map((project) => (
        <li key={project.id} className="group overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-input">
          <Link href={`/videos/${project.id}`} className="block rounded-t-2xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
            <div className="relative flex aspect-video items-center justify-center overflow-hidden border-b border-border bg-muted">
              {project.thumbnail ? <Image src={project.thumbnail} alt="" fill sizes="(min-width: 1536px) 30vw, (min-width: 640px) 45vw, 100vw" className="object-cover" unoptimized /> : <Film className="size-9 text-muted-foreground" aria-hidden />}
              <span className="absolute bottom-3 right-3 rounded-md bg-black/80 px-2 py-1 font-mono text-xs text-white">{formatDuration(project.duration)}</span>
              <span className="absolute right-3 top-3 flex size-9 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"><ArrowUpRight className="size-4" aria-hidden /></span>
            </div>
            <div className="px-5 pb-3 pt-5">
              <h3 className="line-clamp-2 min-h-11 text-sm font-semibold leading-relaxed">{project.title}</h3>
              <p className="mt-2 truncate text-xs text-muted-foreground">{project.channel || "Source video"} · {project._count.clips} {project._count.clips === 1 ? "clip" : "clips"}</p>
            </div>
          </Link>
          <div className="flex min-h-16 items-center justify-between gap-2 border-t border-border/60 px-5 py-2">
            <div className="flex min-w-0 items-center gap-2">{selection && project.sourceType !== "stats" && <label className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg hover:bg-muted"><input type="checkbox" className="size-4" aria-label={`Select ${project.title}`} checked={selection.selected.includes(project.id)} onChange={() => selection.toggle(project.id)} /></label>}<ProjectStatus status={project.status} /></div>
            {actions ? actions(project) : <Link href={`/videos/${project.id}`} className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-ring">Open project <ArrowUpRight className="size-3.5" aria-hidden /></Link>}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function EmptyProjects() {
  return <EmptyState icon={<FolderOpen />} title="Your next story starts here" description="Add a video URL to create your first project. Your source videos, clips, and exports will stay together here." action={<Link href="/" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">Create your first project</Link>} />;
}
