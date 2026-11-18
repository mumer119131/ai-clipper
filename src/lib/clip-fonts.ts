export const CLIP_FONTS = {
  inter: { family: "Inter", file: "Inter.ttf", weight: "100 900", assBold: -1 },
  barlow: { family: "Barlow Condensed", file: "BarlowCondensed-ExtraBold.ttf", weight: "800", assBold: 0 },
  archivo: { family: "Archivo Black", file: "ArchivoBlack-Regular.ttf", weight: "400", assBold: 0 },
  serif: { family: "DM Serif Text", file: "DMSerifText-Regular.ttf", weight: "400", assBold: 0 },
} as const;

export type ClipFont = keyof typeof CLIP_FONTS;

export function parseClipFont(value: unknown): ClipFont {
  return typeof value === "string" && Object.hasOwn(CLIP_FONTS, value) ? value as ClipFont : "inter";
}
