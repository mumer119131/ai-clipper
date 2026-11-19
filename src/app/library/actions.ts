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
