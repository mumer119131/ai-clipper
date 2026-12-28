import React from "react";
import { StatsFrame } from "./StatsFrame";
import { sampleStats, statsFps, statsFrames, statsSounds, type Stats } from "../src/lib/stats";
import { Audio, Composition, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { ClipVideo, useClipFonts } from "./ClipVideo";
import { FPS, OUT_HEIGHT, OUT_WIDTH, clipFrames, defaultClipProps, openingFrames } from "./props";

function StatsVideo({ data }: { data: Stats }) {
  useClipFonts("inter", "barlow");
  const frame = useCurrentFrame();
  return <>
    <StatsFrame data={data} frame={frame} picture={src =>
      <Img src={src} style={{ width: "100%", height: "100%", objectFit: "cover" }} />} />
    {statsSounds(data).map(cue => (
      <Sequence key={cue.frame} from={cue.frame} durationInFrames={statsFps} layout="none">
        <Audio src={staticFile("stats/" + cue.file)} />
      </Sequence>
    ))}
  </>;
}

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="Stats" component={StatsVideo} width={1080} height={1920} fps={statsFps}
        durationInFrames={statsFrames(sampleStats)} defaultProps={{ data: sampleStats }}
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
