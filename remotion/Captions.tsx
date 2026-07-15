import React, { useMemo } from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { CaptionSize, CaptionTemplate, CaptionWord } from "./props";

const MAX_WORDS_PER_PAGE = 4;
const MAX_PAGE_GAP = 0.8; // seconds of silence that forces a new page

const BASE_FONT: Record<CaptionSize, number> = { sm: 54, md: 70, lg: 88 };

type Page = { start: number; end: number; words: CaptionWord[] };

function paginate(words: CaptionWord[]): Page[] {
  const pages: Page[] = [];
  let current: CaptionWord[] = [];

  for (const word of words) {
    const last = current[current.length - 1];
    if (current.length >= MAX_WORDS_PER_PAGE || (last && word.start - last.end > MAX_PAGE_GAP)) {
      pages.push({ start: current[0].start, end: current[current.length - 1].end, words: current });
      current = [];
    }
    current.push(word);
  }
  if (current.length > 0) {
    pages.push({ start: current[0].start, end: current[current.length - 1].end, words: current });
  }
  return pages;
}

export const Captions: React.FC<{
  words: CaptionWord[];
  accent: string;
  template: CaptionTemplate;
  size: CaptionSize;
}> = ({ words, accent, template, size }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const fontSize = BASE_FONT[size];

  const pages = useMemo(() => paginate(words), [words]);
  const page = pages.find((p) => t >= p.start - 0.05 && t <= p.end + 0.35);
  if (!page) return null;

  const pageEnter = spring({
    frame: frame - Math.round(page.start * fps),
    fps,
    config: { damping: 200, stiffness: 400 },
    durationInFrames: 8,
  });

  const wordEls = page.words.map((word, i) => {
    const active = t >= word.start && t < word.end + 0.08;
    const spoken = t >= word.end + 0.08;
    const pop = active
      ? spring({
          frame: frame - Math.round(word.start * fps),
          fps,
          config: { damping: 12, stiffness: 260, mass: 0.6 },
          durationInFrames: 10,
        })
      : 0;

    if (template === "boxed") {
      return (
        <span
          key={`${word.start}-${i}`}
          style={{
            fontSize,
            lineHeight: 1.35,
            fontWeight: 800,
            color: "#ffffff",
            background: active ? accent : "transparent",
            borderRadius: 14,
            padding: "2px 14px",
            transform: `scale(${1 + pop * 0.06})`,
            opacity: spoken || active ? 1 : 0.75,
          }}
        >
          {word.word}
        </span>
      );
    }

    if (template === "minimal") {
      return (
        <span
          key={`${word.start}-${i}`}
          style={{
            fontSize: fontSize * 0.85,
            lineHeight: 1.4,
            fontWeight: 700,
            color: active || spoken ? "#ffffff" : "rgba(255,255,255,0.45)",
            textShadow: "0 2px 16px rgba(0,0,0,0.8)",
            transform: `translateY(${active ? -pop * 4 : 0}px)`,
          }}
        >
          {word.word}
        </span>
      );
    }

    if (template === "pop") {
      // Hormozi-style: heavy uppercase, the active word gets an accent
      // highlight block behind it and a springy pop.
      return (
        <span
          key={`${word.start}-${i}`}
          style={{
            fontSize,
            lineHeight: 1.35,
            fontWeight: 900,
            textTransform: "uppercase",
            letterSpacing: "0.01em",
            color: "#ffffff",
            background: active ? accent : "transparent",
            borderRadius: 12,
            padding: active ? "0 12px" : "0 2px",
            transform: `scale(${1 + pop * 0.16}) rotate(${active ? -2.5 : 0}deg)`,
            WebkitTextStroke: `${Math.max(2, fontSize / 26)}px rgba(0,0,0,0.9)`,
            paintOrder: "stroke fill",
            textShadow: "0 4px 18px rgba(0,0,0,0.55)",
          }}
        >
          {word.word}
        </span>
      );
    }

    if (template === "neon") {
      // Glowing neon karaoke: accent-lit words, the active one flares white.
      const glow = active ? "#ffffff" : accent;
      return (
        <span
          key={`${word.start}-${i}`}
          style={{
            fontSize,
            lineHeight: 1.35,
            fontWeight: 800,
            textTransform: "uppercase",
            letterSpacing: "0.02em",
            color: active ? "#ffffff" : accent,
            opacity: active || spoken ? 1 : 0.55,
            textShadow: `0 0 6px ${glow}, 0 0 16px ${accent}, 0 0 30px ${accent}`,
            transform: `scale(${1 + pop * 0.1})`,
          }}
        >
          {word.word}
        </span>
      );
    }

    if (template === "gradient") {
      // Gradient-filled text; active word brightens toward white.
      return (
        <span
          key={`${word.start}-${i}`}
          style={{
            fontSize,
            lineHeight: 1.25,
            fontWeight: 900,
            textTransform: "uppercase",
            letterSpacing: "0.01em",
            backgroundImage: active
              ? `linear-gradient(180deg, #ffffff 10%, ${accent} 100%)`
              : `linear-gradient(180deg, ${accent} 0%, #2563EB 100%)`,
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
            WebkitTextFillColor: "transparent",
            opacity: active || spoken ? 1 : 0.5,
            transform: `scale(${1 + pop * 0.12})`,
            // text-shadow is invisible on transparent fill; use a drop-shadow filter
            filter: "drop-shadow(0 3px 10px rgba(0,0,0,0.65))",
          }}
        >
          {word.word}
        </span>
      );
    }

    // "bold" — uppercase karaoke with heavy stroke (the default)
    return (
      <span
        key={`${word.start}-${i}`}
        style={{
          fontSize,
          lineHeight: 1.25,
          fontWeight: 900,
          textTransform: "uppercase",
          letterSpacing: "0.01em",
          color: active ? accent : spoken ? "#ffffff" : "rgba(255,255,255,0.55)",
          transform: `scale(${1 + pop * 0.12})`,
          WebkitTextStroke: `${Math.max(2, fontSize / 24)}px rgba(0,0,0,0.85)`,
          paintOrder: "stroke fill",
          textShadow: "0 4px 24px rgba(0,0,0,0.6)",
        }}
      >
        {word.word}
      </span>
    );
  });

  return (
    <div
      style={{
        position: "absolute",
        left: 60,
        right: 60,
        top: "68%",
        display: "flex",
        justifyContent: "center",
        transform: `scale(${0.94 + pageEnter * 0.06})`,
      }}
    >
      {template === "boxed" ? (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: "4px 8px",
            background: "rgba(8, 12, 24, 0.78)",
            borderRadius: 24,
            padding: "18px 28px",
            maxWidth: "100%",
          }}
        >
          {wordEls}
        </div>
      ) : (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            alignContent: "flex-start",
            gap:
              template === "minimal"
                ? "0 12px"
                : template === "pop"
                  ? "12px 12px" // row gap so highlight blocks don't collide
                  : "0 18px",
          }}
        >
          {wordEls}
        </div>
      )}
    </div>
  );
};
