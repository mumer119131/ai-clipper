export type CropRegion = { x: number; y: number; width: number; height: number };

export type SplitScreen = {
  facecam: CropRegion;
  gameplay: CropRegion | null;
  sourceAspect: number;
  gameplayOnTop: boolean;
  fillGameplay: boolean;
};

export const FULL_FRAME: CropRegion = { x: 0, y: 0, width: 1, height: 1 };
export const MIN_REGION_SIZE = 0.03;
export const FACECAM_SHARE = 1 / 3;
export const DEFAULT_SPLIT_SCREEN: SplitScreen = {
  facecam: { x: 0, y: 0, width: 0.25, height: 0.3 }, gameplay: null,
  sourceAspect: 16 / 9, gameplayOnTop: false, fillGameplay: false,
};

export function parseCropRegion(value: unknown): CropRegion | null {
  if (!value || typeof value !== "object") return null;
  const { x, y, width, height } = value as Partial<CropRegion>;
  if (typeof x !== "number" || typeof y !== "number" || typeof width !== "number" || typeof height !== "number" ||
    ![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 ||
    width < MIN_REGION_SIZE || height < MIN_REGION_SIZE || x + width > 1.000001 || y + height > 1.000001) return null;
  return { x, y, width: Math.min(width, 1 - x), height: Math.min(height, 1 - y) };
}

export function parseSplitScreen(value: unknown): SplitScreen | null {
  if (!value || typeof value !== "object") return null;
  const { facecam, gameplay, sourceAspect, gameplayOnTop, fillGameplay } = value as Partial<SplitScreen>;
  const camera = parseCropRegion(facecam);
  if (!camera || typeof sourceAspect !== "number" || !Number.isFinite(sourceAspect) ||
    sourceAspect < 0.2 || sourceAspect > 8) return null;
  return { facecam: camera, gameplay: parseCropRegion(gameplay), sourceAspect,
    gameplayOnTop: gameplayOnTop === true, fillGameplay: fillGameplay === true };
}

/** Use the largest rectangle that excludes the facecam when no gameplay crop was selected. */
export function gameplayRegion({ gameplay, facecam: { x, y, width, height } }: SplitScreen): CropRegion {
  if (gameplay) return gameplay;
  const right = x + width;
  const bottom = y + height;
  const regions = [
    { ...FULL_FRAME, height: y },
    { ...FULL_FRAME, y: bottom, height: 1 - bottom },
    { ...FULL_FRAME, width: x },
    { ...FULL_FRAME, x: right, width: 1 - right },
  ];
  return regions.filter((rect) => rect.width >= MIN_REGION_SIZE && rect.height >= MIN_REGION_SIZE)
    .sort((a, b) => b.width * b.height - a.width * a.height)[0] ?? FULL_FRAME;
}
