import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, Film, FolderOpen } from "lucide-react";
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

export function ProjectList({ projects, actions }: {
  projects: ProjectSummary[];
  actions?: (project: ProjectSummary) => ReactNode;
}) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
      {projects.map((project) => (
        <li key={project.id} className="flex items-center">
          <Link
            href={`/videos/${project.id}`}
            className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 p-3 transition-colors hover:bg-muted/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:gap-x-4 sm:p-4"
          >
            <span className="relative col-start-1 row-span-2 row-start-1 flex aspect-video w-[68px] items-center justify-center overflow-hidden rounded-lg bg-muted sm:row-span-1 sm:w-[108px]">
              {project.thumbnail ? (
                <Image
                  src={project.thumbnail}
                  alt=""
                  fill
                  sizes="(min-width: 640px) 108px, 68px"
                  className="object-cover"
                  unoptimized
                />
              ) : <Film className="size-5 text-muted-foreground" aria-hidden />}
            </span>
            <span className="col-start-2 row-start-1 min-w-0">
              <span className="line-clamp-2 block text-sm font-semibold leading-snug sm:line-clamp-1 sm:text-base">{project.title}</span>
              <span className="mt-1 block truncate text-xs text-muted-foreground sm:text-sm">
                {project.channel ? `${project.channel} · ` : ""}
                <span className="tabular-nums">{formatDuration(project.duration)}</span>
                {" · "}{project._count.clips} {project._count.clips === 1 ? "clip" : "clips"}
              </span>
            </span>
            <span className="col-start-2 row-start-2 sm:col-start-3 sm:row-start-1">
              <ProjectStatus status={project.status} />
            </span>
            <ChevronRight className="col-start-3 row-span-2 row-start-1 size-4 text-muted-foreground sm:col-start-4 sm:row-span-1" aria-hidden />
          </Link>
          {actions?.(project)}
        </li>
      ))}
    </ul>
  );
}

export function EmptyProjects() {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-dashed border-border bg-card/40 px-4 py-6 sm:px-6">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <FolderOpen className="size-5" aria-hidden />
      </span>
      <div>
        <p className="text-sm font-semibold">No projects yet</p>
        <p className="mt-1 text-sm text-muted-foreground">Your videos and clips will appear here after you start a project.</p>
      </div>
    </div>
  );
}
