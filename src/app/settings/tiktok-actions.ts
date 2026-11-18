"use server";

import { revalidatePath } from "next/cache";
import { disconnectTiktok } from "@/lib/tiktok";

export async function disconnectTiktokAction(creatorChannelId: string): Promise<void> {
  await disconnectTiktok(creatorChannelId);
  revalidatePath("/settings");
}
