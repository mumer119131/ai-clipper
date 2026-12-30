import type { StudioKind } from "@/lib/stats";
import { listStatsPresets } from "./actions";
import { getCreatorChannels } from "@/lib/creator-channels";
import { publishingDestinations } from "@/lib/publishing-destinations";
import { readAutopilot } from "@/lib/autopilot";
import StatsEditor from "./editor";

export async function StatsStudio({ kind = "tower" }: { kind?: StudioKind }) {
  const { active } = await getCreatorChannels();
  const [{ youtube, destinations }, presets] = await Promise.all([publishingDestinations(active.id), listStatsPresets(active.id, kind)]);
  const { slots } = readAutopilot(youtube?.autopilotPreset ?? null);
  return <StatsEditor kind={kind} presets={presets} key={active.id + kind} channel={{ id: active.id, name: active.name, destinations, slots }} />;
}
