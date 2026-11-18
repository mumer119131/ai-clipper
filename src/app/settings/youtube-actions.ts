"use server";

import { revalidatePath } from "next/cache";
import { disconnectYoutube } from "@/lib/youtube";

export async function disconnectYoutubeAction(creatorChannelId: string): Promise<void> {
  await disconnectYoutube(creatorChannelId);
  revalidatePath("/");
  revalidatePath("/settings");
}
