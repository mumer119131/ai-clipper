import React from "react";
import { Composition } from "remotion";
import { ClipVideo } from "./ClipVideo";
import { FPS, OUT_HEIGHT, OUT_WIDTH, clipFrames, defaultClipProps, openingFrames } from "./props";

export const RemotionRoot: React.FC = () => {
  return (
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
  );
};
