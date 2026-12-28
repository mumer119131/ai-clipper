import React from "react";
import { StatsFrame } from "./StatsFrame";
import { sampleStats, statsFps, statsFrames, type Stats } from "../src/lib/stats";
import { Composition, Img, useCurrentFrame } from "remotion";
import { ClipVideo, useClipFonts } from "./ClipVideo";
import { FPS, OUT_HEIGHT, OUT_WIDTH, clipFrames, defaultClipProps, openingFrames } from "./props";

function StatsVideo({ data }: { data: Stats }) {
  useClipFonts("inter", "barlow");
  return <StatsFrame data={data} frame={useCurrentFrame()} picture={src =>
    <Img src={src} style={{ width: "100%", height: "100%", objectFit: "cover" }} />} />;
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
