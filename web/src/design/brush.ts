import type { Pixels } from './cutout';

export type BrushMode = 'magic' | 'erase' | 'restore';
export type Rgb = [number, number, number];

/** Magic erase: colours this close to the starting colour go completely, then it fades out. */
const SAME = 44;
const DIFFERENT = 72;

/**
 * One round brush mark on `work`.
 * @param source the untouched picture
 * @param before `work` as it was when the stroke began, so overlapping marks do not eat away soft edges
 */
export function dab(work: Pixels, source: Pixels, before: Uint8ClampedArray, mode: BrushMode, color: Rgb, cx: number, cy: number, radius: number) {
  const { data, width, height } = work;
  const top = Math.max(0, Math.floor(cy - radius));
  const bottom = Math.min(height - 1, Math.ceil(cy + radius));
  const left = Math.max(0, Math.floor(cx - radius));
  const right = Math.min(width - 1, Math.ceil(cx + radius));
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      let strength = Math.min(1, radius - Math.hypot(x + 0.5 - cx, y + 0.5 - cy) + 0.5);
      if (strength <= 0) continue;
      const i = (y * width + x) * 4;
      if (mode === 'restore') {
        const alpha = source.data[i + 3] * strength;
        if (alpha <= data[i + 3]) continue;
        for (let c = 0; c < 3; c++) data[i + c] = source.data[i + c];
        data[i + 3] = alpha;
        continue;
      }
      if (mode === 'magic') {
        const d = Math.hypot(source.data[i] - color[0], source.data[i + 1] - color[1], source.data[i + 2] - color[2]);
        strength *= Math.min(1, Math.max(0, (DIFFERENT - d) / (DIFFERENT - SAME)));
      }
      data[i + 3] = Math.min(data[i + 3], before[i + 3] * (1 - strength));
    }
  }
}
