import { listStatsPresets } from "./actions";
import { getCreatorChannels } from "@/lib/creator-channels";
import { publishingDestinations } from "@/lib/publishing-destinations";
import { readAutopilot } from "@/lib/autopilot";
import StatsEditor from "./editor";

export async function StatsStudio({ race = false, battle = false }: { battle?: boolean; race?: boolean }) {
  const { active } = await getCreatorChannels();
  const [{ youtube, destinations }, presets] = await Promise.all([publishingDestinations(active.id), listStatsPresets(active.id, battle ? "battle" : race ? "race" : "tower")]);
  const { slots } = readAutopilot(youtube?.autopilotPreset ?? null);
  return <StatsEditor battle={battle} presets={presets} race={race} key={active.id} channel={{ id: active.id, name: active.name, destinations, slots }} />;
}
