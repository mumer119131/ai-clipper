"use client";

import { useState, useTransition } from "react";
import { Loader2, Search, Trash2, RefreshCw } from "lucide-react";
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
import type { GenerationPreset } from "@/lib/generation-presets";
import { deleteLibraryProject, bulkRerenderProjects } from "./actions";

export function LibraryProjects({ projects, presets }: { projects: ProjectSummary[]; presets: GenerationPreset[] }) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rerenderOpen, setRerenderOpen] = useState(false);
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [presetId, setPresetId] = useState("");
  const [batchResult, setBatchResult] = useState<{ message: string; skipped: string[] } | null>(null);
  const [rerendering, startRerender] = useTransition();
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

  const rerenderable = visible.filter(project => project.sourceType !== "stats");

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

      {(rerenderable.length > 0 || selectedIds.length > 0) && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"><input type="checkbox" className="size-4" disabled={!rerenderable.length} checked={rerenderable.length > 0 && rerenderable.every(p => selectedIds.includes(p.id))} onChange={e => setSelectedIds(prev => e.target.checked ? [...new Set([...prev, ...rerenderable.map(p => p.id)])] : prev.filter(id => !rerenderable.some(p => p.id === id)))} />{selectedIds.length ? `${selectedIds.length} selected` : "Select projects"}</label>
        <div className="flex flex-wrap gap-2">{selectedIds.length > 0 && <Button variant="ghost" onClick={() => setSelectedIds([])}>Clear selection</Button>}<Button variant="outline" disabled={!rerenderable.length && !selectedIds.length} onClick={() => { setBatchResult(null); setBatchIds(selectedIds.length ? selectedIds : rerenderable.map(p => p.id)); setRerenderOpen(true); }}><RefreshCw aria-hidden />{selectedIds.length ? `Re-render selected (${selectedIds.length})` : `Re-render filtered (${rerenderable.length})`}</Button></div>
      </div>}
      {(search || status) && (
        <p role="status" className="text-sm text-muted-foreground">{visible.length} of {projects.length} projects</p>
      )}
      {visible.length ? (
        <ProjectList projects={visible} selection={{ selected: selectedIds, toggle: id => setSelectedIds(prev => prev.includes(id) ? prev.filter(value => value !== id) : [...prev, id]) }} actions={(project) => (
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
      <Dialog open={rerenderOpen} onOpenChange={open => { if (!rerendering) setRerenderOpen(open); }}><DialogContent className="sm:max-w-lg" showCloseButton={!rerendering}>
        <DialogHeader><DialogTitle>Re-render exports in {batchIds.length} projects</DialogTitle><DialogDescription>Queue finished exports together. Active projects and clips with pending social posts are skipped. Current files remain available until replacements are complete.</DialogDescription></DialogHeader>
        <div className="space-y-2"><Label htmlFor="bulk-render-preset">Render style</Label><select id="bulk-render-preset" disabled={rerendering} value={presetId} onChange={e => setPresetId(e.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"><option value="">Keep each clip’s current settings</option>{presets.map(preset => <option key={preset.id} value={preset.id}>Apply preset: {preset.name}</option>)}</select><p className="text-xs text-muted-foreground">Applying a preset replaces visual and opening settings for eligible clips. Existing clip cuts and published posts stay as they are.</p></div>
        {batchResult && <div role="status" className="space-y-2 text-sm"><p>{batchResult.message}</p>{batchResult.skipped.length > 0 && <ul className="max-h-40 list-disc overflow-y-auto pl-4 text-xs text-muted-foreground">{batchResult.skipped.map((reason,index) => <li key={index}>{reason}</li>)}</ul>}</div>}
        <DialogFooter><Button variant="outline" disabled={rerendering} onClick={() => setRerenderOpen(false)}>Close</Button><Button disabled={rerendering || Boolean(batchResult)} onClick={() => startRerender(async () => { try { const result = await bulkRerenderProjects(batchIds, presetId || null); setBatchResult(result); if (result.ok) { toast.success(result.message); setSelectedIds([]); } } catch { setBatchResult({message: "Could not queue the batch. Refresh to check project status before retrying.", skipped: []}); } })}>{rerendering && <Loader2 className="animate-spin" aria-hidden />}{rerendering ? "Queuing…" : "Queue re-render"}</Button></DialogFooter>
      </DialogContent></Dialog>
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
