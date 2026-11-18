import { execFile } from "node:child_process";
import { promisify } from "node:util";

const exec = promisify(execFile);
const MAX_TRACK_GAP = 0.4;

export class IncompleteClipMedia extends Error {}

export async function probeClipDuration(file: string) {
  const { stdout } = await exec("ffprobe", [
    "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file,
  ], { timeout: 15_000, maxBuffer: 128 * 1024, windowsHide: true });
  const seconds = Number(stdout.trim());
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error("The export has no valid duration.");
  return seconds;
}

type Stream = {
  codec_type: string;
  start_time?: string;
  duration?: string;
  tags?: { DURATION?: string };
};

function duration(stream: Stream) {
  const value = Number(stream.duration);
  if (Number.isFinite(value)) return value;
  // Matroska and WebM can store track duration as a tag instead.
  const match = /^(\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(stream.tags?.DURATION ?? "");
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : NaN;
}

/** An MP4 can be playable even when its picture ends well before its audio. */
export async function verifyClipMedia(file: string, expected: number, label: "Downloaded clip" | "Export") {
  let streams: Stream[];
  try {
    const { stdout } = await exec("ffprobe", [
      "-v", "error", "-show_entries", "stream=codec_type,start_time,duration:stream_tags=DURATION", "-of", "json", file,
    ], { timeout: 15_000, maxBuffer: 128 * 1024, windowsHide: true });
    streams = JSON.parse(stdout).streams ?? [];
  } catch {
    throw new IncompleteClipMedia(`${label} could not be verified by FFprobe.`);
  }
  const video = streams.find((stream) => stream.codec_type === "video");
  const audio = streams.find((stream) => stream.codec_type === "audio");
  if (!video || !audio) throw new IncompleteClipMedia(`${label} is missing its video or audio track.`);
  const picture = duration(video);
  const sound = duration(audio);
  if (!Number.isFinite(picture) || !Number.isFinite(sound) || picture <= 0 || sound <= 0) {
    throw new IncompleteClipMedia(`${label} is missing a valid video or audio duration.`);
  }
  const videoStart = Number(video.start_time) || 0;
  const audioStart = Number(audio.start_time) || 0;
  if (picture < expected - MAX_TRACK_GAP || sound < expected - MAX_TRACK_GAP ||
    Math.abs(videoStart - audioStart) > MAX_TRACK_GAP ||
    Math.abs(videoStart + picture - audioStart - sound) > MAX_TRACK_GAP) {
    throw new IncompleteClipMedia(
      `${label} has incomplete or mismatched tracks: ${picture.toFixed(2)}s video, ${sound.toFixed(2)}s audio, ${expected.toFixed(2)}s requested.`,
    );
  }
}
