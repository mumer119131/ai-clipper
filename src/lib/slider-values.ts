/** Base UI's Slider returns a number for a single thumb, an array for a range. */
export function sliderValues(v: number | readonly number[]): number[] {
  return Array.isArray(v) ? [...v] : [v as number];
}
