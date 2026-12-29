import React from "react";
import { StatsFrame } from "./StatsFrame";
import { backgroundGain, sampleStats, statsFps, statsFrames, statsSounds, type StudioData } from "../src/lib/stats";
import { Audio, Composition, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { ClipVideo, useClipFonts } from "./ClipVideo";
import { FPS, OUT_HEIGHT, OUT_WIDTH, clipFrames, defaultClipProps, openingFrames } from "./props";

type Speech = { frame: number; duration: number; rate: number; src: string };
function StatsVideo({ data, track, speech = [] }: { data: StudioData; track: string; speech?: Speech[] }) {
  useClipFonts("inter", "barlow");
  const frame = useCurrentFrame();
  return <>
    <StatsFrame data={data} frame={frame} picture={src =>
      <Img src={src} style={{ width: "100%", height: "100%", objectFit: "cover" }} />} />
    {track && <Audio src={staticFile(track)} loop volume={f => backgroundGain(data, f)} loopVolumeCurveBehavior="extend" />}
    {speech.map(line => <Sequence key={"voice-" + line.frame} from={line.frame} durationInFrames={line.duration} layout="none">
      <Audio playbackRate={line.rate} src={staticFile(line.src)} />
    </Sequence>)}
    {statsSounds(data).map(cue => (
      <Sequence key={cue.frame} from={cue.frame} durationInFrames={cue.duration} layout="none">
        <Audio volume={data.effectsVolume} src={staticFile("stats/" + cue.file)} />
      </Sequence>
    ))}
  </>;
}

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="Stats" component={StatsVideo} width={1080} height={1920} fps={statsFps}
        durationInFrames={statsFrames(sampleStats)} defaultProps={{ data: sampleStats, track: "" }}
        calculateMetadata={({ props }) => ({ durationInFrames: statsFrames(props.data) })} />
      <Composition
        id="Clip"
        component={ClipVideo}
        width={OUT_WIDTH}
        height={OUT_HEIGHT}
        fps={FPS}
        durationInFrames={FPS * 10}
        defaultProps={defaultClipProps}
        calculateMetadata={({ props }) => ({
          durationInFrames: clipFrames(props.durationSec) + openingFrames(props),
        })}
      />
    </>
  );
};
