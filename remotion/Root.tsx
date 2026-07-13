import React from "react";
import { Composition } from "remotion";
import { ClipVideo } from "./ClipVideo";
import { FPS, OUT_HEIGHT, OUT_WIDTH, defaultClipProps } from "./props";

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
        durationInFrames: Math.max(FPS, Math.round(props.durationSec * FPS)),
      })}
    />
  );
};
