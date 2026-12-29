import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Segment } from "./types";
import type { QualityIssue, QualityReport, RenderSnapshot } from "../quality";
import { verifyClipMedia } from "./clip-media";
import { cleanCaptionText } from "../caption-text";

const exec = promisify(execFile);

export function speechBoundaryIssues(segments: Segment[], start: number, end: number, label: string): QualityIssue[] {
  const words = segments.flatMap((segment) => segment.words).filter((word) => /[\p{L}\p{N}]/u.test(cleanCaptionText(word.word)))
    .sort((a, b) => a.start - b.start);
  const issues: QualityIssue[] = [];
  // Long final-word timestamps in automatic captions often represent silence.
  const crossing = (time: number) => words.some((word) =>
    word.end - word.start < 1.5 && word.start + 0.12 < time && word.end - 0.12 > time);
  if (crossing(start)) issues.push({ code: label + "-start", message: label + " starts inside a spoken word." });
  if (crossing(end)) issues.push({ code: label + "-end", message: label + " ends inside a spoken word." });
  const continuing = segments.some((segment) =>
    segment.start < end - 0.2 && segment.end > end + 0.3 &&
    segment.words.some((word) => word.start > end && /[\p{L}]/u.test(word.word)));
  if (continuing && !issues.some((issue) => issue.code === label + "-end")) {
    issues.push({ code: label + "-sentence", message: label + " may end before the sentence finishes." });
  }
  return issues;
}

export async function inspectExport(opts: {
  stats?: boolean;
  file: string; clip: { start: number; end: number }; segments: Segment[]; snapshot: RenderSnapshot | null;
}): Promise<QualityReport> {
  const { file, clip, segments, snapshot } = opts;
  const report: QualityReport = { checkedAt: new Date().toISOString(), checks: [], issues: [], technicalFailure: null };
  try {
    await verifyClipMedia(file, snapshot?.duration ?? clip.end - clip.start, "Export");
    report.checks.push("Audio and video tracks are aligned");
    const probe = await exec("ffprobe", [
      "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", file,
    ], { timeout: 10_000, maxBuffer: 128 * 1024, windowsHide: true });
    const picture = JSON.parse(probe.stdout).streams?.[0];
    if (!picture?.width || picture.width >= picture.height) throw new Error("Expected a vertical export.");
    if (snapshot && snapshot.duration > 180.1) {
      report.technicalFailure = "This export exceeds the app’s three-minute publishing limit. Shorten the clip or opening and re-render.";
      return report;
    }
    report.checks.push("Vertical export");
    const { stderr } = await exec("ffmpeg", [
      "-hide_banner", "-v", "info", "-xerror", "-threads", "2", "-filter_threads", "1", "-i", file, "-map", "0:v:0", "-map", "0:a:0",
      "-vf", "scale=270:-2,freezedetect=n=-50dB:d=3,blackdetect=d=0.75:pix_th=0.1",
      "-af", "volumedetect",
      "-f", "null", "-",
    ], { timeout: 90_000, maxBuffer: 2 * 1024 * 1024, windowsHide: true });
    report.checks.push("The full export decodes");
    const peak = /max_volume:\s*(-?[\d.]+) dB/.exec(stderr);
    if (!opts.stats && peak && Number(peak[1]) < -60) {
      report.issues.push({ code: "silent-audio", message: "The audio is nearly silent throughout this export. Check that speech is audible." });
    }
    const intro = snapshot?.introDuration ?? 0;
    const freezeEnds = [...stderr.matchAll(/freeze_end:\s*([\d.]+)/g)].map((match) => Number(match[1]));
    const freezes = [...stderr.matchAll(/freeze_start:\s*([\d.]+)/g)].map((match) => Number(match[1]));
    const total = snapshot?.duration ?? clip.end - clip.start;
    if (!opts.stats && freezes.some((start, index) => (freezeEnds[index] ?? total) - Math.max(start, intro + 0.1) >= 3)) {
      report.issues.push({ code: "frozen-picture", message: "Picture stays still for at least three seconds after the opening. Check for an unintended freeze." });
    }
    if ([...stderr.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)]
      .some((match) => Number(match[2]) - Math.max(Number(match[1]), intro) >= 0.75)) {
      report.issues.push({ code: "black-picture", message: "A dark section lasts at least 0.75 seconds. Check the exported picture." });
    }
  } catch {
    report.technicalFailure = "The export could not pass full media validation. Re-render this clip before publishing.";
    return report;
  }
  // Stats intentionally hold still frames and may be silent. There is no source speech.
  if (opts.stats) return report;
  report.issues.push(...speechBoundaryIssues(segments, clip.start, clip.end, "Clip"));
  if (snapshot?.coldOpen) {
    report.issues.push(...speechBoundaryIssues(segments, clip.start + snapshot.coldOpen.start,
      clip.start + snapshot.coldOpen.start + snapshot.coldOpen.length, "Teaser"));
  }
  if (!segments.length) report.issues.push({ code: "no-transcript", message: "Speech boundaries could not be checked because the transcript is unavailable." });
  if (!snapshot) report.issues.push({ code: "legacy-export", message: "This older export has no saved render settings. Review its opening and captions." });
  if (segments.some((segment) => segment.end >= clip.start && segment.start <= clip.end &&
    segment.words.some((word) => word.start >= clip.start && word.start <= clip.end &&
      cleanCaptionText(word.word).split(/\s+/).some((token) => token.length > 28)))) {
    report.issues.push({ code: "long-caption", message: "A long caption word may overflow the frame. Check caption size and wrapping." });
  }
  if (snapshot?.title && snapshot.title.length > 120) {
    report.issues.push({ code: "long-title", message: "The title is long. Check line wrapping and whether it covers the speaker or captions." });
  }
  if (snapshot?.settings.splitScreen &&
    (snapshot.settings.splitScreen.facecam.width < 0.08 || snapshot.settings.splitScreen.facecam.height < 0.08)) {
    report.issues.push({ code: "manual-framing", message: "The facecam crop is very small. Check its framing and sharpness." });
  }
  report.checks.push("Transcript boundaries checked");
  return report;
}
