import React, { useEffect, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  Freeze,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useDelayRender,
  useVideoConfig,
} from "remotion";
import { SubscribeArtwork } from "../src/components/subscribe-artwork";
import { subscribeWindow, subscribeMotion, subscribeTop } from "../src/lib/subscribe-animation";
import { Captions } from "./Captions";
import { clipFrames, openingFrames, splitIntroPlaybackRate, type ClipProps, type CropTrack, type WatermarkPosition } from "./props";
import { TITLE_FONT_SIZE, resolveTitlePlacement } from "../src/lib/generation-settings";
import { CLIP_FONTS, type ClipFont } from "../src/lib/clip-fonts";
import { CAPTION_FONT_SIZE } from "./caption-pages";
import { SplitScreenLayout } from "../src/components/split-screen-layout";

const loadedFonts = new Map<ClipFont, Promise<FontFace>>();

function clipFontFamily(font: ClipFont) {
  return `"Clip ${CLIP_FONTS[font].family}", sans-serif`;
}

export function useClipFonts(captionFont: ClipFont, titleFont: ClipFont) {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const [handle] = useState(() => delayRender("Loading clip fonts"));
  useEffect(() => {
    let active = true;
    const fonts = new Set<ClipFont>(["inter", captionFont, titleFont]);
    Promise.all(Array.from(fonts, (font) => {
      const existing = loadedFonts.get(font);
      if (existing) return existing;
      const { family, file, weight } = CLIP_FONTS[font];
      const loaded = new FontFace(`Clip ${family}`, `url("${staticFile(`fonts/${file}`)}")`, { weight })
        .load().then((face) => {
          document.fonts.add(face);
          return face;
        });
      loadedFonts.set(font, loaded);
      return loaded;
    })).then(() => {
      if (active) continueRender(handle);
    }, (error) => {
      if (active) cancelRender(error);
    });
    return () => {
      active = false;
      continueRender(handle);
    };
  }, [captionFont, titleFont, handle, continueRender, cancelRender]);
}

/**
 * The source is landscape (16:9); the output is 9:16. Cover-fitting fills the
 * height and overflows the width, giving us room to pan horizontally. This
 * follows the face track so the speaker stays framed instead of being
 * center-cropped out.
 */
const FaceAwareVideo: React.FC<{ videoSrc: string; crop: CropTrack; muted?: boolean }> = ({ videoSrc, crop, muted }) => {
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
        muted={muted}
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
        muted={muted}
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
const BlurFitVideo: React.FC<{ videoSrc: string; muted?: boolean }> = ({ videoSrc, muted }) => {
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
          muted={muted}
          style={{ width: "100%", height: "100%", objectFit: "contain" }}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const HookCard: React.FC<Pick<ClipProps, "titleColor" | "titleBackground" | "titleSize" | "titleFont" | "titlePosition" | "splitScreen"> & { hook: string }> = ({
  hook, titleColor, titleBackground, titleSize, titleFont, titlePosition = "top", splitScreen,
}) => {
  const placement = resolveTitlePlacement(titlePosition, splitScreen);
  return (
    <div
      style={{
        position: "absolute",
        top: `${placement.percent}%`,
        transform: `translateY(${placement.offset}%)`,
        left: 60,
        right: 60,
        display: "flex",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          background: `${titleBackground}d1`,
          border: `3px solid ${titleColor}40`,
          borderRadius: 28,
          padding: "28px 40px",
          maxWidth: "100%",
          boxShadow: "0 12px 48px rgba(0,0,0,0.5)",
        }}
      >
        <p
          style={{
            margin: 0,
            fontSize: TITLE_FONT_SIZE[titleSize],
            fontFamily: clipFontFamily(titleFont),
            lineHeight: 1.2,
            fontWeight: 800,
            color: titleColor,
            textAlign: "center",
            textWrap: "balance",
            overflowWrap: "anywhere",
          }}
        >
          {hook}
        </p>
      </div>
    </div>
  );
};

const ProgressBar: React.FC<{ accent: string; durationInFrames: number }> = ({ accent, durationInFrames }) => {
  const frame = useCurrentFrame();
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
  cropFocus,
  splitScreen,
  muted,
  playbackRate,
}: Pick<ClipProps, "videoSrc" | "cropMode" | "cropTrack" | "cropFocus" | "splitScreen"> & {
  muted?: boolean;
  playbackRate?: number;
}) {
  if (!videoSrc) return null;
  if (splitScreen) {
    return <SplitScreenLayout layout={splitScreen} renderSource={(style, pane) => (
      <OffthreadVideo src={videoSrc} style={style} muted={muted || pane === "facecam"} playbackRate={playbackRate} />
    )} />;
  }
  if (cropMode === "blur") return <BlurFitVideo videoSrc={videoSrc} muted={muted} />;
  // Fit the whole scene when face detection couldn't pick a reliable subject.
  if (cropMode === "face") {
    return cropTrack && cropTrack.track.length >= 2
      ? <FaceAwareVideo videoSrc={videoSrc} crop={cropTrack} muted={muted} />
      : <BlurFitVideo videoSrc={videoSrc} muted={muted} />;
  }
  return (
    <OffthreadVideo
      src={videoSrc}
      muted={muted}
      style={{
        width: "100%", height: "100%", objectFit: "cover",
        objectPosition: cropMode === "manual" ? `${cropFocus * 100}% center` : undefined,
      }}
    />
  );
}

const SubscribeOverlay: React.FC<Pick<ClipProps,"subscribeAnimation"|"subscribeDuration"|"subscribeHandle"|"subscribeColor"|"durationSec"|"titlePosition"|"hook">> = ({subscribeAnimation="none",subscribeDuration=3,subscribeHandle="",subscribeColor="#99E8C7",durationSec,titlePosition,hook}) => {
  const frame=useCurrentFrame(); const {fps}=useVideoConfig();
  const window=subscribeWindow(durationSec,subscribeDuration);
  const time=frame/fps;
  if (subscribeAnimation==="none" || window.duration<=0 || time<window.start || time>=durationSec) return null;
  const progress=(time-window.start)/window.duration;
  const motion=subscribeMotion(progress);
  return <div style={{position:"absolute",left:80,right:80,top:subscribeTop(titlePosition,Boolean(hook)),height:180,opacity:motion.opacity,transform:subscribeAnimation==="buttons"?`scale(${motion.scale})`:`translateY(${motion.lift}px)`,clipPath:subscribeAnimation==="minimal"?`inset(0 ${Math.max(0,100-progress/0.25*100)}% 0 0)`:undefined}}>
    <SubscribeArtwork style={subscribeAnimation} handle={subscribeHandle} color={subscribeColor} tapped={motion.tapped} />
  </div>;
};

export const ClipVideo: React.FC<ClipProps> = ({
  videoSrc,
  durationSec,
  hook,
  narration,
  coldOpen,
  splitScreen,
  words,
  accent,
  captionColor,
  captionFont,
  titleColor,
  titleBackground,
  titleSize,
  titlePosition,
  titleFont,
  showProgressBar,
  subscribeAnimation, subscribeDuration, subscribeHandle, subscribeColor,
  template,
  captionSize,
  cropTrack,
  cropMode,
  cropFocus,
  watermark,
  watermarkPosition,
  watermarkSize,
  watermarkOpacity,
}) => {
  useClipFonts(captionFont, titleFont);
  const source = videoSrc && !/^(?:https?:|\/)/i.test(videoSrc) ? staticFile(videoSrc) : videoSrc;
  const video = { videoSrc: source, cropMode, cropTrack, cropFocus, splitScreen };
  const playbackFrames = clipFrames(durationSec);
  const slowIntro = Boolean(narration && splitScreen);
  return (
    <AbsoluteFill style={{ background: "#000", fontFamily: clipFontFamily("inter"), fontSynthesis: "none" }}>
      {narration && (
        <Sequence from={coldOpen?.frames ?? 0} durationInFrames={narration.frames}>
          <Freeze frame={0} active={!slowIntro}>
            <AbsoluteFill style={{ filter: `grayscale(1) brightness(${slowIntro ? 0.78 : 0.65})` }}>
              <VideoLayer {...video} muted playbackRate={slowIntro ? splitIntroPlaybackRate(durationSec, narration.frames) : undefined} />
            </AbsoluteFill>
          </Freeze>
          <Audio src={staticFile(narration.audioSrc)} />
          <div style={{ position: "absolute", left: 85, right: 85, bottom: 420, textAlign: "center",
            fontFamily: clipFontFamily(captionFont), fontWeight: 800, fontSize: CAPTION_FONT_SIZE[captionSize],
            color: captionColor, textWrap: "balance", overflowWrap: "anywhere" }}>
            <span style={{ background: "#000c", borderRadius: 12, padding: "5px 12px", boxDecorationBreak: "clone" }}>
              {narration.text}
            </span>
          </div>
        </Sequence>
      )}
      {coldOpen && (
        <Sequence durationInFrames={coldOpen.frames}>
          <VideoLayer {...video} videoSrc={staticFile(coldOpen.videoSrc)} cropTrack={coldOpen.cropTrack} />
          <AbsoluteFill style={{ fontFamily: clipFontFamily(captionFont) }}>
            <Captions words={coldOpen.words} accent={accent} color={captionColor} template={template} size={captionSize} />
          </AbsoluteFill>
        </Sequence>
      )}
      <Sequence from={openingFrames({ narration, coldOpen })} durationInFrames={playbackFrames}>
        <VideoLayer {...video} />

        {/* Soft gradients so text stays readable on any footage */}
        <AbsoluteFill
          style={{
            background:
              "linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 58%, rgba(0,0,0,0.55) 100%)",
          }}
        />

        {hook && <HookCard hook={hook} titleColor={titleColor} titleBackground={titleBackground} titleSize={titleSize}
          titleFont={titleFont} titlePosition={titlePosition} splitScreen={splitScreen} />}
        <AbsoluteFill style={{ fontFamily: clipFontFamily(captionFont) }}>
          <Captions words={words} accent={accent} color={captionColor} template={template} size={captionSize} />
        </AbsoluteFill>
        <SubscribeOverlay subscribeAnimation={subscribeAnimation} subscribeDuration={subscribeDuration} subscribeHandle={subscribeHandle} subscribeColor={subscribeColor} durationSec={durationSec} titlePosition={titlePosition} hook={hook} />
        {showProgressBar && <ProgressBar accent={accent} durationInFrames={playbackFrames} />}
        {watermark ? (
          <Watermark
            text={watermark}
            position={watermarkPosition}
            size={watermarkSize}
            opacity={watermarkOpacity}
          />
        ) : null}
      </Sequence>
    </AbsoluteFill>
  );
};
