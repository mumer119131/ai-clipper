"use server";

import { revalidatePath } from "next/cache";
import { getCreatorChannels } from "@/lib/creator-channels";
import { syncYoutubeMetrics } from "@/lib/youtube-metrics";
import { db } from "@/lib/db";
import { OPENING_MODES, type OpeningMode } from "@/lib/generation-settings";
import { readAutopilot } from "@/lib/autopilot";

export async function refreshPerformance() {
  const { active } = await getCreatorChannels();
  try {
    await syncYoutubeMetrics(active.id, true);
    revalidatePath("/performance");
    return { ok: true, message: "Results refreshed. Sync requests are limited to once per minute." };
  } catch (error) {
    revalidatePath("/performance");
    return { ok: false, message: (error as Error).message };
  }
}

export async function setChannelOpening(opening: OpeningMode) {
  if (!OPENING_MODES.includes(opening)) return { ok: false, message: "Choose an opening from the results." };
  const { active } = await getCreatorChannels();
  const account = await db.youtubeAccount.findUnique({ where: { id: active.id } });
  if (!account?.channelId) return { ok: false, message: "Connect YouTube for this creator channel." };
  const preset = readAutopilot(account.autopilotPreset);
  const result = await db.youtubeAccount.updateMany({
    where: { id: active.id, channelId: account.channelId, autopilotPreset: account.autopilotPreset },
    data: { autopilotPreset: JSON.stringify({ ...preset, settings: { ...preset.settings, opening } }) },
  });
  revalidatePath("/");
  revalidatePath("/performance");
  return { ok: Boolean(result.count), message: result.count
    ? "Opening saved to this channel’s Autopilot preset for new projects." : "Channel settings changed. Refresh and try again." };
}
