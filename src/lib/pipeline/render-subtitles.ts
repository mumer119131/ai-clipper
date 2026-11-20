import { subscribeSubtitleCues } from "./subscribe-subtitles";
import { CAPTION_FONT_SIZE, CAPTION_LEAD, CAPTION_TRAIL, paginateCaptions, WORD_TRAIL } from "../../../remotion/caption-pages";
import type { ClipProps } from "../../../remotion/props";
import { FPS, OUT_HEIGHT, OUT_WIDTH, openingFrames } from "../../../remotion/props";
import { TITLE_FONT_SIZE, resolveTitlePlacement } from "../generation-settings";
import { CLIP_FONTS } from "../clip-fonts";

function assColor(hex: string) {
  return hex.slice(5, 7) + hex.slice(3, 5) + hex.slice(1, 3);
}

function text(value: string) {
  return value.replace(/[\r\n]/g, " ").replaceAll("\\", "＼").replaceAll("{", "｛").replaceAll("}", "｝");
}

function timestamp(seconds: number) {
  const ticks = Math.round(seconds * 100);
  const minutes = Math.floor(ticks / 6000);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${(ticks % 6000 / 100).toFixed(2).padStart(5, "0")}`;
}

function cue(start: number, end: number, style: string, value: string) {
  if (Math.round(end * 100) <= Math.round(start * 100)) return "";
  return `Dialogue: 0,${timestamp(start)},${timestamp(end)},${style},,0,0,0,,${value}`;
}

type SubtitleOptions = Pick<ClipProps, "words" | "template" | "captionSize" | "hook" | "watermark" |
  "watermarkPosition" | "watermarkSize" | "watermarkOpacity" | "durationSec" |
  "accent" | "captionColor" | "captionFont" | "titleColor" | "titleBackground" | "titleSize" | "titleFont" | "titlePosition" | "subscribeAnimation" | "subscribeDuration" | "subscribeHandle" | "subscribeColor" | "splitScreen" | "narration" | "coldOpen">;

export function renderSubtitles(opts: SubtitleOptions) {
  const { words, template, captionSize, hook, watermark, watermarkPosition, watermarkSize, watermarkOpacity, durationSec } = opts;
  const accent = assColor(opts.accent);
  const captionColor = assColor(opts.captionColor);
  const titleColor = assColor(opts.titleColor);
  const titleBackground = assColor(opts.titleBackground);
  const fontSize = Math.round(CAPTION_FONT_SIZE[captionSize] * (template === "minimal" ? 0.85 : 1));
  const boxed = template === "boxed";
  const stroke = boxed ? 10 : template === "minimal" ? 1 : 3;
  const progressBar = "m 0 0 l 1080 0 1080 14 0 14";
  const intro = openingFrames(opts) / FPS;
  const body = (start: number, end: number, style: string, value: string) =>
    cue(start + intro, end + intro, style, value);
  const cues = [
    body(0, durationSec, "Watermark", `{\\an7\\pos(0,1906)\\bord0\\shad0\\1a&HD9&\\p1}${progressBar}`),
    body(0, durationSec, "Watermark", `{\\an7\\pos(0,1906)\\bord0\\shad0\\1c&H${accent}&\\fscx0\\t(\\fscx100)\\p1}${progressBar}`),
  ];
  if (opts.narration) cues.unshift(cue((opts.coldOpen?.frames ?? 0) / FPS, intro, "Narration", text(opts.narration.text)));
  const tracks = [{ words, duration: durationSec, offset: intro }];
  if (opts.coldOpen) tracks.push({ words: opts.coldOpen.words, duration: opts.coldOpen.frames / FPS, offset: 0 });
  for (const track of tracks) {
    let previousEnd = 0;

    for (const page of paginateCaptions(track.words)) {
      // The older page stays visible during the short overlap between pages.
      const start = Math.max(previousEnd, page.start - CAPTION_LEAD);
      const end = Math.min(track.duration, page.end + CAPTION_TRAIL);
      if (start >= end) continue;
      previousEnd = end;
      const boundaries = [start, end, ...page.words.flatMap((word) => [word.start, word.end + WORD_TRAIL])
        .filter((time) => time > start && time < end)].sort((a, b) => a - b);
      for (let i = 1; i < boundaries.length; i++) {
        const time = boundaries[i - 1];
        const line = page.words.map((word) => {
          const active = time >= word.start && time < word.end + WORD_TRAIL;
          const spoken = time >= word.end + WORD_TRAIL;
          const color = template === "neon" ? active ? captionColor : accent
            : active && template !== "pop" ? accent : captionColor;
          const alpha = !active && !spoken && template !== "pop" ? "68" : "00";
          const label = boxed || template === "minimal" ? word.word : word.word.toUpperCase();
          const effect = active && template === "pop" ? `\\3c&H${accent}&\\bord8` : "";
          return `{\\r\\1c&H${color}&\\1a&H${alpha}&${effect}}${text(label)}`;
        }).join(" ");
        const glow = template === "neon" ? "\\blur4" : "";
        cues.push(cue(time + track.offset, boundaries[i] + track.offset, "Caption", `{\\an8\\pos(540,1306)${glow}}${line}`));
      }
    }
  }
  if (hook) {
    const { percent, an } = resolveTitlePlacement(opts.titlePosition, opts.splitScreen);
    cues.push(body(0, durationSec, "Hook", `{\\an${an}\\pos(${OUT_WIDTH / 2},${Math.round(OUT_HEIGHT * percent / 100)})}${text(hook)}`));
  }
  if (watermark) {
    const top = watermarkPosition.startsWith("top");
    const right = watermarkPosition.endsWith("right");
    const alignment = top ? right ? 9 : 7 : right ? 3 : 1;
    const opacity = Math.round((1 - watermarkOpacity) * 255).toString(16).padStart(2, "0");
    cues.push(body(0, durationSec, "Watermark",
      `{\\an${alignment}\\pos(${right ? OUT_WIDTH - 44 : 44},${top ? 44 : OUT_HEIGHT - 44})\\alpha&H${opacity}&}${text(watermark)}`));
  }
  cues.push(...subscribeSubtitleCues(opts, intro));
  const wmFont = { sm: 28, md: 40, lg: 54 }[watermarkSize];
  const captionOutline = boxed ? "&H38180C08" : template === "neon" ? `&H10${accent}` : "&H18000000";
  const captionFont = CLIP_FONTS[opts.captionFont];
  const titleFont = CLIP_FONTS[opts.titleFont];

  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${OUT_WIDTH}
PlayResY: ${OUT_HEIGHT}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Caption,${captionFont.family},${fontSize},&H00FFFFFF,&H00FFFFFF,${captionOutline},&H80000000,${captionFont.assBold},0,0,0,100,100,0,0,${boxed ? 3 : 1},${stroke},2,8,60,60,0,1
Style: Hook,${titleFont.family},${TITLE_FONT_SIZE[opts.titleSize]},&H00${titleColor},&H00${titleColor},&H30${titleBackground},&H90000000,${titleFont.assBold},0,0,0,100,100,0,0,3,16,2,8,85,85,0,1
Style: Subscribe,Inter,40,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1
Style: Narration,${captionFont.family},${CAPTION_FONT_SIZE[captionSize]},&H00${captionColor},&H00${captionColor},&H30000000,&H90000000,${captionFont.assBold},0,0,0,100,100,0,0,3,12,0,2,85,85,420,1
Style: Watermark,Inter,${wmFont},&H00FFFFFF,&H00FFFFFF,&H90000000,&H90000000,-1,0,0,0,100,100,0.5,0,1,1,2,7,44,44,44,1

[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
${cues.filter(Boolean).join("\n")}
`;
}
