"use client";

import { useState, useTransition } from "react";
import { Loader2, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ProjectList, projectStatusOptions, type ProjectSummary } from "@/components/project-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deleteLibraryProject } from "./actions";

export function LibraryProjects({ projects }: { projects: ProjectSummary[] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<ProjectSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, startDeletion] = useTransition();
  const search = query.trim().toLowerCase();
  const visible = projects.filter((project) =>
    (!status || project.status === status) &&
    (!search || project.title.toLowerCase().includes(search) || project.channel?.toLowerCase().includes(search)),
  );

  function confirmDelete() {
    if (!selected || deleting) return;
    setError(null);
    startDeletion(async () => {
      try {
        const result = await deleteLibraryProject(selected.id);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        setSelected(null);
        if (result.cleanupFailed) toast.warning(result.message);
        else toast.success(result.message);
      } catch {
        setError("Couldn’t delete the project. Try again.");
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <div className="grid gap-2">
          <Label htmlFor="library-search">Search projects</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              id="library-search"
              type="search"
              placeholder="Search by title or channel"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-11 bg-card pl-10 dark:bg-card"
            />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="library-status">Status</Label>
          <select
            id="library-status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="h-11 rounded-lg border border-input bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <option value="">All statuses</option>
            {projectStatusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
      </div>

      {(search || status) && (
        <p role="status" className="text-sm text-muted-foreground">{visible.length} of {projects.length} projects</p>
      )}
      {visible.length ? (
        <ProjectList projects={visible} actions={(project) => (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="mr-2 min-h-11 min-w-11 shrink-0 text-muted-foreground hover:text-destructive sm:mr-3"
            aria-label={`Delete ${project.title}`}
            title="Delete project"
            onClick={() => {
              setError(null);
              setSelected(project);
            }}
          >
            <Trash2 className="size-4" aria-hidden />
          </Button>
        )} />
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-card/40 p-6">
          <p className="font-medium">No matching projects</p>
          <Button
            className="mt-3 min-h-11"
            variant="outline"
            onClick={() => {
              setQuery("");
              setStatus("");
            }}
          >
            Clear filters
          </Button>
        </div>
      )}
      <Dialog open={selected !== null} onOpenChange={(open) => {
        if (!open && !deleting) setSelected(null);
      }}>
        <DialogContent showCloseButton={false} className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete project?</DialogTitle>
            <DialogDescription className="[overflow-wrap:anywhere]">
              Delete “{selected?.title}” and its local clips and exports? Any queued work for this
              project will be removed. Manage posts already sent to YouTube or TikTok on those platforms.
            </DialogDescription>
          </DialogHeader>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={deleting} onClick={() => setSelected(null)}>Cancel</Button>
            <Button type="button" variant="destructive" disabled={deleting} onClick={confirmDelete}>
              {deleting && <Loader2 className="animate-spin" aria-hidden />}
              {deleting ? "Deleting…" : "Delete project"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
