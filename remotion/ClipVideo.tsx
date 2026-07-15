import React from "react";
import {
  AbsoluteFill,
  OffthreadVideo,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont } from "@remotion/google-fonts/Inter";
import { Captions } from "./Captions";
import type { ClipProps, CropTrack, WatermarkPosition } from "./props";

const { fontFamily } = loadFont("normal", { weights: ["700", "800", "900"] });

const HOOK_SECONDS = 3.2;

/**
 * The source is landscape (16:9); the output is 9:16. Cover-fitting fills the
 * height and overflows the width, giving us room to pan horizontally. This
 * follows the face track so the speaker stays framed instead of being
 * center-cropped out.
 */
const FaceAwareVideo: React.FC<{ videoSrc: string; crop: CropTrack }> = ({ videoSrc, crop }) => {
  const frame = useCurrentFrame();
  const { fps, width: outW, height: outH } = useVideoConfig();
  const t = frame / fps;

  const scale = outH / crop.height;
  const scaledWidth = crop.width * scale;
  const maxShift = scaledWidth - outW; // horizontal overflow available to pan

  // No overflow (already portrait-ish) → nothing to pan, just center it.
  if (maxShift <= 0) {
    return (
      <OffthreadVideo
        src={videoSrc}
        style={{ width: "100%", height: "100%", objectFit: "cover" }}
      />
    );
  }

  const times = crop.track.map((p) => p.t);
  const xs = crop.track.map((p) => p.x);
  const fx =
    times.length >= 2
      ? interpolate(t, times, xs, { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
      : (xs[0] ?? 0.5);

  // Put the face (fx of source width) at the output's horizontal center.
  const translateX = Math.max(-maxShift, Math.min(0, outW / 2 - fx * scaledWidth));

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
      <OffthreadVideo
        src={videoSrc}
        style={{
          position: "absolute",
          height: outH,
          width: scaledWidth,
          left: 0,
          top: 0,
          transform: `translateX(${translateX}px)`,
        }}
      />
    </div>
  );
};

/**
 * Blurred-background fill: the whole source width is fit into the frame
 * (objectFit contain), and the empty top/bottom is filled with a heavily
 * blurred, zoomed copy of the same video. The background copy is muted so the
 * audio isn't doubled.
 */
const BlurFitVideo: React.FC<{ videoSrc: string }> = ({ videoSrc }) => {
  // Each layer gets its own AbsoluteFill so they overlay — AbsoluteFill is a
  // flex column, so bare siblings would stack vertically instead of overlapping.
  return (
    <AbsoluteFill>
      <AbsoluteFill>
        <OffthreadVideo
          src={videoSrc}
          muted
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: "scale(1.2)", // overscan so the blur has no transparent edges
            filter: "blur(38px) brightness(0.55)",
          }}
        />
      </AbsoluteFill>
      <AbsoluteFill>
        <OffthreadVideo
          src={videoSrc}
          style={{ width: "100%", height: "100%", objectFit: "contain" }}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const HookCard: React.FC<{ hook: string; accent: string }> = ({ hook, accent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 180, mass: 0.8 } });
  const exit = interpolate(
    frame,
    [Math.round((HOOK_SECONDS - 0.4) * fps), Math.round(HOOK_SECONDS * fps)],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  if (exit <= 0) return null;

  return (
    <div
      style={{
        position: "absolute",
        top: "12%",
        left: 60,
        right: 60,
        display: "flex",
        justifyContent: "center",
        opacity: Math.min(enter, exit),
        transform: `translateY(${(1 - enter) * -40}px) scale(${0.9 + enter * 0.1})`,
      }}
    >
      <div
        style={{
          background: "rgba(8, 12, 24, 0.82)",
          border: `3px solid ${accent}`,
          borderRadius: 28,
          padding: "28px 40px",
          maxWidth: "100%",
          boxShadow: `0 12px 48px rgba(0,0,0,0.5), 0 0 0 6px ${accent}22`,
        }}
      >
        <p
          style={{
            margin: 0,
            fontSize: 56,
            lineHeight: 1.2,
            fontWeight: 800,
            color: "#ffffff",
            textAlign: "center",
            textWrap: "balance",
          }}
        >
          {hook}
        </p>
      </div>
    </div>
  );
};

const ProgressBar: React.FC<{ accent: string }> = ({ accent }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const progress = frame / Math.max(1, durationInFrames - 1);
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        height: 14,
        background: "rgba(255,255,255,0.15)",
      }}
    >
      <div
        style={{
          width: `${progress * 100}%`,
          height: "100%",
          background: `linear-gradient(90deg, ${accent}, #2563EB)`,
        }}
      />
    </div>
  );
};

// px relative to the 1080-wide frame — deliberately small so it deters
// re-uploaders without covering the content.
const WATERMARK_PX: Record<ClipProps["watermarkSize"], number> = { sm: 28, md: 40, lg: 54 };
const WM_MARGIN = 44;

const Watermark: React.FC<{
  text: string;
  position: WatermarkPosition;
  size: ClipProps["watermarkSize"];
  opacity: number;
}> = ({ text, position, size, opacity }) => {
  const isTop = position.startsWith("top");
  const isRight = position.endsWith("right");
  return (
    <div
      style={{
        position: "absolute",
        // keep bottom watermarks clear of the progress bar
        ...(isTop ? { top: WM_MARGIN } : { bottom: WM_MARGIN }),
        ...(isRight ? { right: WM_MARGIN } : { left: WM_MARGIN }),
        fontSize: WATERMARK_PX[size],
        fontWeight: 800,
        color: "#fff",
        opacity,
        letterSpacing: 0.5,
        textShadow: "0 2px 8px rgba(0,0,0,0.6)",
        pointerEvents: "none",
        userSelect: "none",
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </div>
  );
};

function VideoLayer({
  videoSrc,
  cropMode,
  cropTrack,
}: Pick<ClipProps, "videoSrc" | "cropMode" | "cropTrack">) {
  if (!videoSrc) return null;
  if (cropMode === "blur") return <BlurFitVideo videoSrc={videoSrc} />;
  // Face pan needs a usable track; otherwise fall back to a center crop.
  if (cropMode === "face" && cropTrack && cropTrack.track.length >= 2) {
    return <FaceAwareVideo videoSrc={videoSrc} crop={cropTrack} />;
  }
  return (
    <OffthreadVideo
      src={videoSrc}
      style={{ width: "100%", height: "100%", objectFit: "cover" }}
    />
  );
}

export const ClipVideo: React.FC<ClipProps> = ({
  videoSrc,
  hook,
  words,
  accent,
  showProgressBar,
  template,
  captionSize,
  cropTrack,
  cropMode,
  watermark,
  watermarkPosition,
  watermarkSize,
  watermarkOpacity,
}) => {
  return (
    <AbsoluteFill style={{ background: "#000", fontFamily }}>
      <VideoLayer videoSrc={videoSrc} cropMode={cropMode} cropTrack={cropTrack} />

      {/* Soft gradients so text stays readable on any footage */}
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 58%, rgba(0,0,0,0.55) 100%)",
        }}
      />

      {hook && <HookCard hook={hook} accent={accent} />}
      <Captions words={words} accent={accent} template={template} size={captionSize} />
      {showProgressBar && <ProgressBar accent={accent} />}
      {watermark ? (
        <Watermark
          text={watermark}
          position={watermarkPosition}
          size={watermarkSize}
          opacity={watermarkOpacity}
        />
      ) : null}
    </AbsoluteFill>
  );
};
