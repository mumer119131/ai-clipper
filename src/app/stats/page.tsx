import { getCreatorChannels } from "@/lib/creator-channels";
import { publishingDestinations } from "@/lib/publishing-destinations";
import { readAutopilot } from "@/lib/autopilot";
import StatsEditor from "./editor";

export default async function StatsPage() {
  const { active } = await getCreatorChannels();
  const { youtube, destinations } = await publishingDestinations(active.id);
  const { slots } = readAutopilot(youtube?.autopilotPreset ?? null);
  return <StatsEditor key={active.id} channel={{ id: active.id, name: active.name, destinations, slots }} />;
}
