/** Fit the complete source over a cheap blurred background; never crop foreground. */
export const PORTRAIT_FILTER = "[0:v:0]split=2[bg][fg];[bg]scale=270:480:force_original_aspect_ratio=increase:force_divisible_by=2,crop=270:480,boxblur=12:1,scale=1080:1920:flags=fast_bilinear,setsar=1[back];[fg]scale=1080:1920:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1[front];[back][front]overlay=(W-w)/2:(H-h)/2,setsar=1[portrait]";
export function needsPortraitFrame(video: { width: number; height: number; tags?: { rotate?: string }; side_data_list?: { rotation?: number }[] }) {
  const rotation = Number(video.side_data_list?.find(s => s.rotation !== undefined)?.rotation ?? video.tags?.rotate ?? 0);
  const quarterTurn = Math.abs(Math.sin(rotation * Math.PI / 180)) > .99;
  return quarterTurn ? video.height >= video.width : video.width >= video.height;
}
