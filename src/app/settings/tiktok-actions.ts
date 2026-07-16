"use server";

import { revalidatePath } from "next/cache";
import { disconnectTiktok } from "@/lib/tiktok";

export async function disconnectTiktokAction(): Promise<void> {
  await disconnectTiktok();
  revalidatePath("/settings");
}
