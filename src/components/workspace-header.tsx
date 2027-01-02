"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Plus, FolderOpen } from "lucide-react";

export function WorkspaceHeader({ channel }: { channel: string }) {
  const path = usePathname();
  const label = path.startsWith("/videos/") ? "Project workspace" : ({ "/": "Create clips", "/library": "Library", "/review": "Quality review", "/presets": "Presets", "/performance": "Results", "/settings": "Settings", "/stats": "Stats shorts", "/higher-lower": "Higher or Lower", "/true-scale": "True Scale", "/elimination": "Elimination Battle", "/conflict-map": "Conflict Map", "/battles": "Head-to-head battles", "/stats-over-time": "Stats over time", "/reuploader": "Reuploader" }[path] || "Workspace");
  return <div className="workspace-topbar">
    <div className="flex min-w-0 items-center gap-3 text-xs"><span className="truncate text-muted-foreground">{channel}</span><ChevronRight className="size-3 shrink-0 text-muted-foreground" aria-hidden /><span className="shrink-0 font-medium">{label}</span></div>
    <Link href={path === "/" ? "/library" : "/"} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
      {path === "/" ? <FolderOpen className="size-3.5" aria-hidden /> : <Plus className="size-3.5" aria-hidden />}{path === "/" ? "Open library" : "New project"}
    </Link>
  </div>;
}
