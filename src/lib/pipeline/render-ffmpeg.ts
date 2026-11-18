import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { FPS, OUT_HEIGHT, OUT_WIDTH, clipFrames, openingFrames, splitIntroPlaybackRate, type ClipProps, type CropTrack } from "../../../remotion/props";
import { CLIP_FONTS } from "../clip-fonts";
import { FACECAM_SHARE, gameplayRegion, type CropRegion } from "../split-screen";
import { renderSubtitles } from "./render-subtitles";

const exec = promisify(execFile);
let supported: Promise<boolean> | undefined;

export function canRenderWithFfmpeg(template: ClipProps["template"]) {
  // Keep the CSS gradient text effect on the browser renderer.
  if (process.env.RENDER_ENGINE === "remotion" || template === "gradient") return Promise.resolve(false);
  supported ??= exec("ffmpeg", ["-hide_banner", "-filters"], { timeout: 5000 })
    .then(({ stdout }) => /^\s*[TSC.]+\s+ass\s/m.test(stdout), () => false);
  return supported;
}

function faceFocus(points: CropTrack["track"]): string {
  const number = (value: number) => value.toFixed(6);
  function between(start: number, end: number): string {
    const left = points[start];
    const right = points[end];
    if (end - start === 1) {
      const slope = (right.x - left.x) / (right.t - left.t);
      return `${number(left.x)}+(${number(slope)})*(t-${number(left.t)})`;
    }
    const middle = Math.floor((start + end) / 2);
    return `if(lt(t,${number(points[middle].t)}),${between(start, middle)},${between(middle, end)})`;
  }
  return `if(lt(t,${number(points[0].t)}),${number(points[0].x)},` +
    `if(gte(t,${number(points.at(-1)!.t)}),${number(points.at(-1)!.x)},${between(0, points.length - 1)}))`;
}

function splitPanel(region: CropRegion, height: number, fill: boolean) {
  const crop = `crop='max(2,trunc(iw*${region.width}/2)*2)':'max(2,trunc(ih*${region.height}/2)*2)':iw*${region.x}:ih*${region.y}`;
  const scale = `scale=${OUT_WIDTH}:${height}:force_original_aspect_ratio=${fill ? "increase" : "decrease"}:force_divisible_by=2:flags=bilinear`;
  const size = fill ? `crop=${OUT_WIDTH}:${height}` : `pad=${OUT_WIDTH}:${height}:(ow-iw)/2:(oh-ih)/2`;
  return `${crop},${scale},setsar=1,${size}`;
}

function videoFilters({ cropMode, cropTrack, cropFocus, splitScreen }: Pick<ClipProps, "cropMode" | "cropTrack" | "cropFocus" | "splitScreen">, input = 0) {
  const timeline = `[${input}:v:0]fps=${FPS},scale='if(gt(sar,0),max(2,trunc(iw*sar/2)*2),iw)':ih,setsar=1,setpts=PTS-STARTPTS`;
  const label = (name: string) => `[${name}${input}]`;
  if (splitScreen) {
    const facecamHeight = OUT_HEIGHT * FACECAM_SHARE;
    const order = (splitScreen.gameplayOnTop ? ["gameplay", "facecam"] : ["facecam", "gameplay"]).map(label).join("");
    return `${timeline},split${label("camera")}${label("game")};` +
      `${label("camera")}${splitPanel(splitScreen.facecam, facecamHeight, true)}${label("facecam")};` +
      `${label("game")}${splitPanel(gameplayRegion(splitScreen), OUT_HEIGHT - facecamHeight, splitScreen.fillGameplay)}${label("gameplay")};` +
      `${order}vstack`;
  }
  const ratio = OUT_WIDTH / OUT_HEIGHT;
  const cropWidth = `trunc(min(iw,ih*${ratio})/2)*2`;
  const cropHeight = `trunc(min(ih,iw/${ratio})/2)*2`;
  const points = cropMode === "face" ? cropTrack?.track : null;
  if (cropMode === "blur" || (cropMode === "face" && (!points || points.length < 2))) {
    // Blur a quarter-size background before scaling it up to avoid blurring 2M pixels per frame.
    return `${timeline},split${label("background")}${label("foreground")};` +
      `${label("background")}crop='${cropWidth}':'${cropHeight}',scale=270:480:flags=fast_bilinear,` +
      `gblur=sigma=9,eq=brightness=-0.18,scale=${OUT_WIDTH}:${OUT_HEIGHT}:flags=bilinear${label("blur")};` +
      `${label("foreground")}scale=${OUT_WIDTH}:${OUT_HEIGHT}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=bilinear${label("fit")};` +
      `${label("blur")}${label("fit")}overlay=(W-w)/2:(H-h)/2`;
  }
  const x = points && points.length >= 2
    ? `max(0,min(iw-ow,iw*(${faceFocus(points)})-ow/2))`
    : `(iw-ow)*${cropMode === "manual" ? cropFocus : 0.5}`;
  return `${timeline},crop='${cropWidth}':'${cropHeight}':'${x}':(ih-oh)/2,` +
    `scale=${OUT_WIDTH}:${OUT_HEIGHT}:flags=bilinear`;
}

function narrationVideo({ narration, splitScreen, durationSec }: ClipProps) {
  if (!narration) return "";
  const { frames } = narration;
  if (!splitScreen) {
    return `,tpad=start_mode=clone:start=${frames},hue=s=0:enable='lt(n,${frames})',eq=brightness=-0.17:enable='lt(n,${frames})'`;
  }
  const rate = splitIntroPlaybackRate(durationSec, frames);
  const sourceFrames = Math.ceil(frames * rate);
  // Keep the original clip, including its opening dialogue, after the silent teaser.
  return `,split[teaser][main];[teaser]trim=end_frame=${sourceFrames},setpts=(PTS-STARTPTS)/${rate},` +
    `fps=${FPS},tpad=stop_mode=clone:stop=${frames},trim=end_frame=${frames},hue=s=0,eq=brightness=-0.12[slow];` +
    `[slow][main]concat=n=2:v=1:a=0,fps=${FPS}`;
}

export async function renderWithFfmpeg(
  props: ClipProps,
  rawPath: string,
  outPath: string,
  threads: number,
  onProgress?: (progress: number) => void,
  previewSeconds?: number,
  signal?: AbortSignal,
) {
  const workingDir = await mkdtemp(path.join(tmpdir(), "ai-clipper-render-"));
  try {
    const fonts = path.join(workingDir, "fonts");
    await mkdir(fonts);
    await Promise.all([
      writeFile(path.join(workingDir, "overlays.ass"), renderSubtitles(props)),
      ...Array.from(new Set(["inter" as const, props.captionFont, props.titleFont]), (font) => {
        const file = CLIP_FONTS[font].file;
        return copyFile(path.join(process.cwd(), "public", "fonts", file), path.join(fonts, file));
      }),
    ]);
    const introSeconds = openingFrames(props) / FPS;
    const duration = Math.min(clipFrames(props.durationSec) / FPS + introSeconds, previewSeconds ?? Infinity);
    const inputs = [props.coldOpen?.videoSrc, props.narration?.audioSrc].filter((file): file is string => Boolean(file));
    const audioInputs: { input: number; seconds: number; label: string }[] = [];
    if (props.coldOpen) audioInputs.push({ input: 1, seconds: props.coldOpen.frames / FPS, label: "coldAudio" });
    if (props.narration) audioInputs.push({ input: inputs.length, seconds: props.narration.frames / FPS, label: "narrationAudio" });
    const audioFilters = audioInputs.map(({ input, seconds, label }) =>
      `[${input}:a]aformat=sample_rates=48000:channel_layouts=stereo,apad,atrim=duration=${seconds},asetpts=PTS-STARTPTS[${label}]`);
    if (audioInputs.length) {
      audioFilters.push("[0:a:0]aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[bodyAudio]");
      const order = audioInputs.map(({ label }) => `[${label}]`).join("") + "[bodyAudio]";
      audioFilters.push(`${order}concat=n=${audioInputs.length + 1}:v=0:a=1[audio]`);
    }
    const main = videoFilters(props);
    const picture = props.coldOpen
      ? `${main}${narrationVideo(props)}[main];${videoFilters({ ...props, cropTrack: props.coldOpen.cropTrack }, 1)},` +
        `trim=end_frame=${props.coldOpen.frames}[cold];[cold][main]concat=n=2:v=1:a=0,fps=${FPS}`
      : `${main}${narrationVideo(props)}`;
    const resize = previewSeconds ? ",scale=540:960" : "";
    const filters = `${picture},setsar=1,ass=overlays.ass:fontsdir=fonts${resize}[out]` +
      (audioFilters.length ? `;${audioFilters.join(";")}` : "");
    let lastProgress = -1;
    // Resolve paths before entering the temp directory used by the ASS filter.
    const command = exec("ffmpeg", [
      "-y", "-hide_banner", "-loglevel", "error", "-xerror", "-nostats", "-progress", "pipe:1",
      "-filter_complex_threads", String(threads), "-threads", String(threads),
      "-i", path.resolve(rawPath),
      ...inputs.flatMap((file) => ["-i", path.resolve(file)]),
      "-filter_complex", filters, "-map", "[out]", "-map", inputs.length ? "[audio]" : "0:a:0?",
      "-t", String(duration),
      "-c:v", "libx264", "-preset", process.env.RENDER_X264_PRESET || "veryfast",
      "-crf", "21", "-threads:v", String(threads), "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", path.resolve(outPath),
    ], { cwd: workingDir, signal, timeout: previewSeconds ? 60_000 : 12 * 60_000, maxBuffer: 1024 * 1024, windowsHide: true });
    const lines = command.child.stdout && createInterface({ input: command.child.stdout });
    lines?.on("line", (line) => {
      if (!line.startsWith("out_time_us=")) return;
      const progress = Math.min(0.99, Number(line.slice(12)) / (duration * 1_000_000));
      const step = Math.floor(progress * 20);
      if (step > lastProgress) {
        lastProgress = step;
        onProgress?.(progress);
      }
    });
    try {
      await command;
    } finally {
      lines?.close();
    }
  } finally {
    await rm(workingDir, { recursive: true, force: true });
  }
}
