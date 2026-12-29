"use server";

import { rm } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { STORAGE_DIR } from "@/lib/pipeline/download";
import { deletingProjects, manualYoutubeUploads } from "@/lib/pipeline/project-activity";

export async function deleteLibraryProject(id: string) {
  if (typeof id !== "string" || !/^[a-z0-9_-]+$/.test(id)) {
    return { ok: false, message: "Invalid project ID." };
  }
  if (deletingProjects.has(id)) return { ok: false, message: "This project is already being deleted." };

  deletingProjects.add(id);
  try {
    const deleted = await db.video.deleteMany({
      where: {
        id,
        jobs: { none: { status: "running" } },
        clips: {
          none: {
            OR: [
              { id: { in: [...manualYoutubeUploads] } },
              { tiktokStatus: { in: ["submitting", "submitted"] } },
              { youtubeUpload: { is: { status: "uploading" } } },
              { metaPosts: { some: { status: { in: ["initializing", "uploading", "processing", "publishing"] } } } },
            ],
          },
        },
      },
    });
    if (!deleted.count && await db.video.findUnique({ where: { id }, select: { id: true } })) {
      return { ok: false, message: "Wait for this project’s processing or upload to finish, then try again." };
    }

    let cleanupFailed = false;
    if (deleted.count) {
      try {
        await rm(path.join(STORAGE_DIR, "videos", id), { recursive: true, force: true, maxRetries: 2 });
      } catch (error) {
        console.error("[library] Project file cleanup failed:", id, error);
        cleanupFailed = true;
      }
    }
    revalidatePath("/");
    revalidatePath("/library");
    revalidatePath(`/videos/${id}`);
    return { ok: true, cleanupFailed, message: cleanupFailed
      ? "Project removed from the Library. Some local files could not be removed."
      : "Project deleted." };
  } finally {
    deletingProjects.delete(id);
  }
}

/** Queue finished clips in multiple projects without removing their current exports. */
export async function bulkRerenderProjects(projectIds: string[], presetId: string | null = null) {
  const { getCreatorChannels } = await import("@/lib/creator-channels");
  const { parseSettings, pickRenderStyle, renderStyleOverrides } = await import("@/lib/generation-settings");
  if (!Array.isArray(projectIds) || !projectIds.length || projectIds.length > 200 || projectIds.some(id => typeof id !== "string" || !/^[a-z0-9_-]+$/.test(id))) return { ok: false, message: "Choose 1–200 projects.", queued: 0, skipped: [] as string[] };
  if (presetId !== null && typeof presetId !== "string") return { ok: false, message: "Choose a valid preset.", queued: 0, skipped: [] as string[] };
  const { active } = await getCreatorChannels();
  const preset = presetId ? await db.generationPreset.findUnique({ where: { id: presetId } }) : null;
  if (presetId && !preset) return { ok: false, message: "The preset was deleted. Refresh and choose another.", queued: 0, skipped: [] as string[] };
  let queued = 0;
  const skipped: string[] = [];
  for (const id of new Set(projectIds)) {
    if (deletingProjects.has(id)) { skipped.push(`${id}: project is being deleted.`); continue; }
    try {
      const result = await db.$transaction(async tx => {
        const video = await tx.video.findFirst({ where: { id, creatorChannelId: active.id, sourceType: "clipper" } });
        if (!video) return { count: 0, reason: "Project is not in the selected channel." };
        const job = await tx.job.findFirst({ where: { videoId: id }, orderBy: { createdAt: "desc" } });
        if (!job || ["running", "queued", "awaiting"].includes(job.status)) return { count: 0, reason: `${video.title}: wait for processing or finish the review first.` };
        const clips = await tx.clip.findMany({ where: { videoId: id, status: "done", filePath: { contains: "renders" },
          id: { notIn: [...manualYoutubeUploads] },
          youtubeUpload: { isNot: { status: { notIn: ["done", "skipped"] } } },
          OR: [{ tiktokStatus: null }, { tiktokStatus: { notIn: ["scheduled", "submitting", "submitted", "processing"] } }],
          metaPosts: { none: { status: { in: ["queued", "initializing", "uploading", "processing", "publishing", "attention"] } } },
        }, select: { id: true } });
        if (!clips.length) return { count: 0, reason: `${video.title}: no finished exports available, or social posts need attention.` };
        // Claim the inactive job before mutating clips. Published posts retain their snapshots.
        const claimed = await tx.job.updateMany({ where: { id: job.id, status: job.status }, data: { status: "queued", stage: "finalize", progress: 0, error: null } });
        if (!claimed.count) return { count: 0, reason: `${video.title}: processing changed; refresh and retry.` };
        const style = preset ? renderStyleOverrides(parseSettings(video.settings), pickRenderStyle(parseSettings(preset.settings))) : undefined;
        await tx.clip.updateMany({ where: { id: { in: clips.map(c => c.id) }, status: "done" }, data: { status: "approved", ...(style !== undefined ? { settings: style, effects: null } : {}) } });
        await tx.video.update({ where: { id }, data: { status: "processing" } });
        return { count: clips.length };
      });
      queued += result.count;
      if (result.reason) skipped.push(result.reason);
      revalidatePath(`/videos/${id}`);
    } catch { skipped.push(`${id}: could not queue this project. Refresh and try again.`); }
  }
  revalidatePath("/library"); revalidatePath("/");
  return { ok: queued > 0, queued, skipped, message: `${queued} exports queued for re-rendering. Current exports stay available until replacements finish.${skipped.length ? ` ${skipped.length} projects skipped.` : ""}` };
}
