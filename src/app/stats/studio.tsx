import { getCreatorChannels } from "@/lib/creator-channels";
import { publishingDestinations } from "@/lib/publishing-destinations";
import { readAutopilot } from "@/lib/autopilot";
import StatsEditor from "./editor";

export async function StatsStudio({ race = false }: { race?: boolean }) {
  const { active } = await getCreatorChannels();
  const { youtube, destinations } = await publishingDestinations(active.id);
  const { slots } = readAutopilot(youtube?.autopilotPreset ?? null);
  return <StatsEditor race={race} key={active.id} channel={{ id: active.id, name: active.name, destinations, slots }} />;
}
