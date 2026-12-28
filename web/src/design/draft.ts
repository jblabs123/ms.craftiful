import type { Product } from '@craftiful/shared';
import type { CartDesign } from '../cart';
import { trim, type Pixels, type Trimmed } from './cutout';
import type { CutoutReply, CutoutRequest } from './cutout.worker';

type CatalogDesign = Extract<CartDesign, { kind: 'catalog' }>;

/** Where the design sits on the pin. */
export interface Frame {
  /** Longest side of the design, in pin widths (1 = as wide as the pin). */
  scale: number;
  /** Offset of the design's centre from the pin's centre, in pin widths. */
  x: number;
  y: number;
}

/** A design the buyer is still adjusting. It becomes a CartDesign when they press Next. */
export interface Draft {
  name: string;
  original: HTMLCanvasElement;
  /** The design without its background; null if it was not (or could not be) removed. */
  cut: HTMLCanvasElement | null;
  /** Where the top left corner of `cut` sits in `original`. */
  cutAt: { x: number; y: number };
  useCut: boolean;
  frame: Frame;
  /** Colour of the pin behind the design. */
  color: string;
  /** Stickers only: white border around the design. */
  border: boolean;
  catalog: CatalogDesign | null;
  /** The buyer changed something, so a catalog design can no longer be ordered as it is. */
  touched: boolean;
}

/** Enough for a 4-inch sticker at 375 dpi. */
const MAX_SIDE = 1500;
const PIN_PIXELS = 1000;
/** Vercel refuses requests over 4.5 MB, and one order can hold several designs. */
const MAX_FILE_BYTES = 1.3 * 1024 * 1024;

export const MIN_SCALE = 0.3;
export const MAX_SCALE = 6;

function newCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

async function readImage(file: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const { canvas, ctx } = newCanvas(img.naturalWidth * k, img.naturalHeight * k);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

let worker: Worker | null = null;
let lastId = 0;

type Cutout = Pick<Draft, 'cutAt'> & { cut: HTMLCanvasElement };

function toCutout(px: Trimmed): Cutout {
  const { canvas, ctx } = newCanvas(px.width, px.height);
  ctx.putImageData(new ImageData(px.data, px.width, px.height), 0, 0);
  return { cut: canvas, cutAt: { x: px.x, y: px.y } };
}

/** Resolves to null when no background could be told apart from the design. */
export function removeBackground(source: HTMLCanvasElement): Promise<Cutout | null> {
  worker ??= new Worker(new URL('./cutout.worker.ts', import.meta.url), { type: 'module' });
  const active = worker;
  const id = ++lastId;
  const { data, width, height } = source.getContext('2d')!.getImageData(0, 0, source.width, source.height);
  return new Promise((resolve, reject) => {
    const stop = () => {
      active.removeEventListener('message', onMessage);
      active.removeEventListener('error', onError);
    };
    const onMessage = ({ data: reply }: MessageEvent<CutoutReply>) => {
      if (reply.id !== id) return;
      stop();
      if ('error' in reply) return reject(new Error(reply.error));
      resolve(reply.pixels && toCutout(reply.pixels));
    };
    const onError = () => {
      stop();
      worker = null;
      reject(new Error('Background removal could not start'));
    };
    active.addEventListener('message', onMessage);
    active.addEventListener('error', onError);
    active.postMessage({ id, pixels: { data, width, height } } satisfies CutoutRequest, [data.buffer]);
  });
}

export const artOf = (d: Draft) => (d.useCut && d.cut ? d.cut : d.original);

const reaches = new WeakMap<HTMLCanvasElement, number>();

/** Distance from the centre of the design to its farthest visible pixel. */
function reachOf(art: HTMLCanvasElement): number {
  let reach = reaches.get(art);
  if (reach === undefined) {
    const { width: w, height: h } = art;
    const { data } = art.getContext('2d')!.getImageData(0, 0, w, h);
    let max = 1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 24) max = Math.max(max, (x - w / 2) ** 2 + (y - h / 2) ** 2);
      }
    }
    reach = Math.sqrt(max);
    reaches.set(art, reach);
  }
  return reach;
}

/** The whole design is visible inside the round pin. */
export function fitWhole(art: HTMLCanvasElement): Frame {
  return limitFrame(art, { scale: Math.max(art.width, art.height) / (2 * reachOf(art)), x: 0, y: 0 });
}

/** The design covers the whole pin; its edges are cropped. */
export function fillPin(art: HTMLCanvasElement): Frame {
  return { scale: Math.min(MAX_SCALE, Math.max(art.width, art.height) / Math.min(art.width, art.height)), x: 0, y: 0 };
}

/** Keeps the zoom in range and part of the design always on the pin. */
export function limitFrame(art: HTMLCanvasElement, f: Frame): Frame {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, f.scale));
  const longest = Math.max(art.width, art.height);
  const maxX = Math.max(0.1, (scale * art.width) / longest / 2 + 0.25);
  const maxY = Math.max(0.1, (scale * art.height) / longest / 2 + 0.25);
  return { scale, x: Math.min(maxX, Math.max(-maxX, f.x)), y: Math.min(maxY, Math.max(-maxY, f.y)) };
}

export function drawArt(ctx: CanvasRenderingContext2D, art: HTMLCanvasElement, f: Frame, cx: number, cy: number, pin: number) {
  const k = (f.scale * pin) / Math.max(art.width, art.height);
  const w = art.width * k;
  const h = art.height * k;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(art, cx + f.x * pin - w / 2, cy + f.y * pin - h / 2, w, h);
}

/** Saves hand brushing as the new cutout, without the design moving on the pin. Returns null if nothing is left. */
export function applyBrushed(d: Draft, work: Pixels): Partial<Draft> | null {
  const trimmed = trim(work);
  if (!trimmed) return null;
  const next = toCutout(trimmed);
  const old = artOf(d);
  const at = d.useCut && d.cut ? d.cutAt : { x: 0, y: 0 };
  const k = d.frame.scale / Math.max(old.width, old.height); // pin widths per picture pixel
  const frame = {
    scale: k * Math.max(next.cut.width, next.cut.height),
    x: d.frame.x + (next.cutAt.x + next.cut.width / 2 - at.x - old.width / 2) * k,
    y: d.frame.y + (next.cutAt.y + next.cut.height / 2 - at.y - old.height / 2) * k,
  };
  return { ...next, useCut: true, touched: true, frame: limitFrame(next.cut, frame) };
}

export async function draftFromFile(file: File): Promise<Draft> {
  const original = await readImage(file);
  return {
    name: file.name, original, cut: null, cutAt: { x: 0, y: 0 }, useCut: false, frame: fillPin(original),
    color: '#ffffff', border: false, catalog: null, touched: true,
  };
}

export async function draftFromCatalog(design: CatalogDesign): Promise<Draft> {
  const res = await fetch(design.image_url);
  if (!res.ok) throw new Error('Could not load this design.');
  const original = await readImage(await res.blob());
  return {
    name: design.title, original, cut: null, cutAt: { x: 0, y: 0 }, useCut: false, frame: fillPin(original),
    color: '#ffffff', border: false, catalog: design, touched: false,
  };
}

/** The sticker exactly as ordered: the design, plus the white border if the buyer asked for one. */
export function renderSticker(d: Draft): HTMLCanvasElement {
  const art = artOf(d);
  if (!d.border) return art;
  const r = Math.max(art.width, art.height) * 0.035;
  const { canvas: shape, ctx: sctx } = newCanvas(art.width, art.height);
  sctx.drawImage(art, 0, 0);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = '#fff';
  sctx.fillRect(0, 0, shape.width, shape.height);
  const { canvas, ctx } = newCanvas(art.width + r * 2, art.height + r * 2);
  for (const radius of [r, r / 2]) {
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      ctx.drawImage(shape, r + Math.cos(a) * radius, r + Math.sin(a) * radius);
    }
  }
  ctx.drawImage(art, r, r);
  return canvas;
}

/** A square exactly as wide as the pin; the pin is the circle that touches its sides. */
function renderPin(d: Draft): HTMLCanvasElement {
  const { canvas, ctx } = newCanvas(PIN_PIXELS, PIN_PIXELS);
  ctx.fillStyle = d.color;
  ctx.fillRect(0, 0, PIN_PIXELS, PIN_PIXELS);
  drawArt(ctx, artOf(d), d.frame, PIN_PIXELS / 2, PIN_PIXELS / 2, PIN_PIXELS);
  return canvas;
}

async function toFile(source: HTMLCanvasElement): Promise<Blob> {
  let canvas = source;
  for (;;) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Could not save the design. Please try again.');
    if (blob.size <= MAX_FILE_BYTES) return blob;
    const k = Math.min(0.9, Math.sqrt(MAX_FILE_BYTES / blob.size));
    const smaller = newCanvas(canvas.width * k, canvas.height * k);
    smaller.ctx.drawImage(source, 0, 0, smaller.canvas.width, smaller.canvas.height);
    canvas = smaller.canvas;
  }
}

export async function finishDraft(d: Draft, product: Product): Promise<CartDesign> {
  if (d.catalog && !d.touched) return d.catalog;
  const file = await toFile(product === 'pin' ? renderPin(d) : renderSticker(d));
  const name = `${d.name.replace(/\.[a-z0-9]+$/i, '')}.png`;
  return { kind: 'upload', file, name, type: 'image/png', catalogTitle: d.catalog?.title };
}
