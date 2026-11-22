"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { META_ACTIVE, selectMetaPage } from "@/lib/meta";

export async function selectMetaPageAction(channelId: string, pageId: string) {
  try {
    await selectMetaPage(channelId, pageId);
    revalidatePath("/settings");
    return { ok: true, message: "Facebook Page and linked Instagram account connected." };
  } catch (error) {
    return { ok: false, message: (error as { code?: string }).code === "P2002" ? "This Page or Instagram account is connected to another creator channel." :
      error instanceof Error && /^(Page selection expired|Choose a Page|Cancel queued (?:Meta )?posts|Wait for active Meta uploads)/.test(error.message) ? error.message : "Could not connect this Page. Reconnect Meta and try again." };
  }
}

export async function disconnectMetaAction(channelId: string) {
  try {
    await db.$transaction(async (tx) => {
      if (await tx.metaReelPost.count({ where: { clip: { video: { creatorChannelId: channelId } }, status: { in: META_ACTIVE } } })) {
        throw new Error("Cancel queued posts and wait for active Meta uploads before disconnecting.");
      }
      await tx.metaAccount.deleteMany({ where: { id: channelId } });
      await tx.metaConnectionGrant.deleteMany({ where: { id: channelId } });
    });
    revalidatePath("/settings");
    return { ok: true, message: "Meta disconnected from this creator channel." };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Could not disconnect Meta." };
  }
}
