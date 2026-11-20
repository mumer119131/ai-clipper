"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCreatorChannels } from "@/lib/creator-channels";
import { REUPLOAD_ACTIONS, type ReuploadAction } from "@/lib/reuploader/source";
import { changeReupload, enqueueReupload } from "@/lib/reuploader/service";
export async function submitReupload(routeId: string, url: string, caption: string, consent: boolean) {
  try {
    const { active } = await getCreatorChannels();
    if (!consent) throw Error("Confirm you have permission to reuse this video and approve the route's delivery mode.");
    if (typeof caption !== "string" || caption.length > 2200) throw Error("Caption must be at most 2,200 characters.");
    if (!await db.reuploadRoute.findFirst({ where: { id: routeId, creatorChannelId: active.id, enabled: true } })) throw Error("Choose an enabled route in this creator channel.");
    const result = await enqueueReupload({ routeId, url, caption });
    revalidatePath("/reuploader"); return { ok: !result.duplicate, message: result.duplicate ? `This source is already in Reuploader (${result.job.status}). Use Retry on that item if needed.` : "Video added to Reuploader." };
  } catch (error) { return { ok: false, message: error instanceof Error ? error.message : "Could not submit video." }; }
}
export async function updateReupload(id: string, action: ReuploadAction) {
  try {
    if (!REUPLOAD_ACTIONS.includes(action)) throw Error("Unknown action.");
    const { active } = await getCreatorChannels(); await changeReupload(id, active.id, action);
    revalidatePath("/reuploader"); return { ok: true, message: action === "cancel" ? "Reupload cancelled." : "Reupload updated." };
  } catch (error) { return { ok: false, message: error instanceof Error ? error.message : "Could not update reupload." }; }
}
