import { listStatsPresets } from "./actions";
import { getCreatorChannels } from "@/lib/creator-channels";
import { publishingDestinations } from "@/lib/publishing-destinations";
import { readAutopilot } from "@/lib/autopilot";
import StatsEditor from "./editor";

export async function StatsStudio({ race = false }: { race?: boolean }) {
  const { active } = await getCreatorChannels();
  const [{ youtube, destinations }, presets] = await Promise.all([publishingDestinations(active.id), listStatsPresets(active.id, race)]);
  const { slots } = readAutopilot(youtube?.autopilotPreset ?? null);
  return <StatsEditor presets={presets} race={race} key={active.id} channel={{ id: active.id, name: active.name, destinations, slots }} />;
}
