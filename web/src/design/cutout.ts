// Pixel work for background removal. No DOM here: this runs inside the web worker.

export interface Pixels {
  data: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
}

/** How far (RGB distance) a pixel may be from the background colour and still count as background. */
const TOLERANCE = 36;
/** A background counts as plain when most of the image edge is almost exactly one colour. Dark or leafy photos are not. */
const PLAIN_EDGE = 0.75;
const PLAIN_TOLERANCE = 16;

function edgePixels({ width: w, height: h }: Pixels): number[] {
  const out: number[] = [];
  for (let x = 0; x < w; x++) out.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) out.push(y * w, y * w + w - 1);
  return out;
}

/** True when the design was already saved with a see-through background. */
export function hasTransparency(px: Pixels): boolean {
  const edge = edgePixels(px);
  return edge.filter((p) => px.data[p * 4 + 3] < 128).length > edge.length * 0.05;
}

/** @returns the background colour, and whether practically the whole edge is exactly that colour. */
function plainEdgeColor(px: Pixels): { bg: [number, number, number]; exact: boolean } | null {
  const { data } = px;
  const edge = edgePixels(px);
  const buckets = new Map<number, number[]>();
  for (const p of edge) {
    const key = ((data[p * 4] >> 5) << 6) | ((data[p * 4 + 1] >> 5) << 3) | (data[p * 4 + 2] >> 5);
    const list = buckets.get(key);
    if (list) list.push(p);
    else buckets.set(key, [p]);
  }
  const main = [...buckets.values()].reduce((a, b) => (b.length > a.length ? b : a));
  const avg = [0, 1, 2].map((c) => main.reduce((sum, p) => sum + data[p * 4 + c], 0) / main.length) as [number, number, number];
  const within = (d: number) => edge.filter((p) => distance(data, p, avg) <= d).length / edge.length;
  return within(PLAIN_TOLERANCE) >= PLAIN_EDGE ? { bg: avg, exact: within(8) >= 0.9 } : null;
}

function distance(data: Uint8ClampedArray, p: number, c: readonly number[]): number {
  return Math.hypot(data[p * 4] - c[0], data[p * 4 + 1] - c[1], data[p * 4 + 2] - c[2]);
}

/** Counts leftover bits of only a few pixels. A dark photo background breaks into hundreds of them. */
function countSpecks(cleared: Uint8Array, w: number): number {
  const seen = cleared.slice();
  const limit = Math.max(12, cleared.length * 0.0001);
  let specks = 0;
  for (let start = 0; start < seen.length; start++) {
    if (seen[start]) continue;
    seen[start] = 1;
    const stack = [start];
    let size = 0;
    while (stack.length) {
      const p = stack.pop()!;
      size++;
      const x = p % w;
      for (const n of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (n < 0 || n >= seen.length || seen[n]) continue;
        seen[n] = 1;
        stack.push(n);
      }
    }
    if (size < limit) specks++;
  }
  return specks;
}

/**
 * Clears a plain background by filling inwards from the edges, so the same colour inside the design
 * (white eyes, white text) is kept. Returns false, leaving the pixels alone, if the background is not plain.
 */
export function cutPlainBackground(px: Pixels): boolean {
  const { data, width: w, height: h } = px;
  const plain = plainEdgeColor(px);
  if (!plain) return false;
  const { bg } = plain;

  const total = w * h;
  const cleared = new Uint8Array(total);
  const stack: number[] = [];
  let count = 0;
  const visit = (p: number) => {
    if (cleared[p] || distance(data, p, bg) > TOLERANCE) return;
    cleared[p] = 1;
    count++;
    stack.push(p);
  };
  edgePixels(px).forEach(visit);
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w;
    if (x > 0) visit(p - 1);
    if (x < w - 1) visit(p + 1);
    if (p >= w) visit(p - w);
    if (p < total - w) visit(p + w);
  }
  if (count < total * 0.01 || count > total * 0.985) return false;
  if (!plain.exact && countSpecks(cleared, w) > 60) return false;

  // Soften the outline: edge pixels are a mix of background and design, so work out how much of each.
  const source = data.slice();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (cleared[p]) {
        data[p * 4 + 3] = 0;
        continue;
      }
      let nearCleared = false;
      let far = distance(source, p, bg);
      const own = far;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const n = ny * w + nx;
          if (cleared[n]) nearCleared = true;
          else far = Math.max(far, distance(source, n, bg));
        }
      }
      if (!nearCleared || own >= far) continue;
      const alpha = own / far;
      for (let c = 0; c < 3; c++) data[p * 4 + c] = (source[p * 4 + c] - (1 - alpha) * bg[c]) / alpha;
      data[p * 4 + 3] = source[p * 4 + 3] * alpha;
    }
  }
  return true;
}

// ---------- AI model (U2-Net) for photos and busy backgrounds ----------
export const MODEL_SIZE = 320;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

/** Shrinks the image to the model's input: 3 x 320 x 320, averaged and normalised. */
export function toModelInput({ data, width: w, height: h }: Pixels): Float32Array {
  const n = MODEL_SIZE;
  const out = new Float32Array(3 * n * n);
  let max = 1;
  for (let i = 0; i < data.length; i += 4) max = Math.max(max, data[i], data[i + 1], data[i + 2]);
  for (let y = 0; y < n; y++) {
    const y0 = Math.floor((y * h) / n);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / n));
    for (let x = 0; x < n; x++) {
      const x0 = Math.floor((x * w) / n);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / n));
      const sum = [0, 0, 0];
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const p = (sy * w + sx) * 4;
          for (let c = 0; c < 3; c++) sum[c] += data[p + c];
        }
      }
      const count = (y1 - y0) * (x1 - x0);
      for (let c = 0; c < 3; c++) out[c * n * n + y * n + x] = (sum[c] / count / max - MEAN[c]) / STD[c];
    }
  }
  return out;
}

/** Applies the model's 320 x 320 mask. Returns false, leaving the pixels alone, if it found no clear subject. */
export function applyMask({ data, width: w, height: h }: Pixels, mask: Float32Array): boolean {
  const n = MODEL_SIZE;
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of mask) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  if (hi < 0.5) return false;
  const alpha = new Float32Array(w * h);
  let kept = 0;
  for (let y = 0; y < h; y++) {
    const fy = Math.min(n - 1, Math.max(0, ((y + 0.5) * n) / h - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(n - 1, y0 + 1);
    for (let x = 0; x < w; x++) {
      const fx = Math.min(n - 1, Math.max(0, ((x + 0.5) * n) / w - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(n - 1, x0 + 1);
      const top = mask[y0 * n + x0] * (1 - fx + x0) + mask[y0 * n + x1] * (fx - x0);
      const bottom = mask[y1 * n + x0] * (1 - fx + x0) + mask[y1 * n + x1] * (fx - x0);
      const v = (top * (1 - fy + y0) + bottom * (fy - y0) - lo) / (hi - lo);
      // The mask is blurry when enlarged; tighten it so the sticker gets a clean outline.
      const t = Math.min(1, Math.max(0, (v - 0.35) / 0.4));
      const a = t * t * (3 - 2 * t);
      alpha[y * w + x] = a;
      if (a > 0.5) kept++;
    }
  }
  if (kept < w * h * 0.01 || kept > w * h * 0.985) return false;
  for (let p = 0; p < w * h; p++) data[p * 4 + 3] *= alpha[p];
  return true;
}

/** A trimmed design and where its top left corner was in the full picture. */
export interface Trimmed extends Pixels {
  x: number;
  y: number;
}

/** Cuts away the empty space around the design. Returns null if nothing is visible. */
export function trim(px: Pixels): Trimmed | null {
  const { data, width: w, height: h } = px;
  let left = w;
  let right = -1;
  let top = h;
  let bottom = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < 24) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  if (right < 0) return null;
  const width = right - left + 1;
  const height = bottom - top + 1;
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const from = ((top + y) * w + left) * 4;
    out.set(data.subarray(from, from + width * 4), y * width * 4);
  }
  return { data: out, width, height, x: left, y: top };
}
