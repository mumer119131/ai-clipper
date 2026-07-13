"use server";

import { revalidatePath } from "next/cache";
import { disconnectYoutube } from "@/lib/youtube";

export async function disconnectYoutubeAction(): Promise<void> {
  await disconnectYoutube();
  revalidatePath("/settings");
}
