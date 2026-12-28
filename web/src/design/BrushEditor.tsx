import { useEffect, useRef, useState } from 'react';
import { applyBrushed, type Draft } from './draft';
import { dab, type BrushMode, type Rgb } from './brush';

const MODES: [BrushMode, string, string][] = [
  ['magic', 'Magic erase', 'Start on the color you want gone, then brush. Only similar colors are removed, so your design is safer.'],
  ['erase', 'Erase', 'Removes everything under the brush.'],
  ['restore', 'Bring back', 'Brush over the faded parts to bring them back.'],
];
const MAX_ZOOM = 6;
const MAX_UNDO = 20;

interface Point {
  x: number;
  y: number;
}
interface Stroke {
  before: Uint8ClampedArray;
  color: Rgb;
  last: Point;
  /** Changed area: left, top, right, bottom. */
  box: [number, number, number, number];
}
interface UndoStep {
  patch: ImageData;
  x: number;
  y: number;
}

/** Lets the buyer touch up the cutout by hand. Every stroke is saved to the draft right away. */
export function BrushEditor({ draft, onChange, onDone }: { draft: Draft; onChange: (patch: Partial<Draft>) => void; onDone: () => void }) {
  const { original } = draft;
  const [mode, setMode] = useState<BrushMode>('magic');
  const [size, setSize] = useState(36);
  const [zoom, setZoom] = useState(1);
  const [undoCount, setUndoCount] = useState(0);
  const [empty, setEmpty] = useState(false);
  const [ring, setRing] = useState<Point | null>(null);

  const view = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ghostRef = useRef<HTMLCanvasElement>(null);
  const pixels = useRef<{ work: ImageData; source: ImageData } | null>(null);
  const stroke = useRef<Stroke | null>(null);
  const undo = useRef<UndoStep[]>([]);
  const pointers = useRef(new Map<number, Point>());
  const zoomRef = useRef(1);

  // Load once: the brush then works on its own full-size copy, so erased parts can be brought back.
  useEffect(() => {
    const { width, height } = original;
    ghostRef.current!.getContext('2d')!.drawImage(original, 0, 0);
    const ctx = canvasRef.current!.getContext('2d', { willReadFrequently: true })!;
    ctx.clearRect(0, 0, width, height);
    if (draft.useCut && draft.cut) ctx.drawImage(draft.cut, draft.cutAt.x, draft.cutAt.y);
    else ctx.drawImage(original, 0, 0);
    pixels.current = {
      work: ctx.getImageData(0, 0, width, height),
      source: original.getContext('2d')!.getImageData(0, 0, width, height),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [original]);

  const save = () => {
    const patch = applyBrushed(draft, pixels.current!.work);
    setEmpty(!patch);
    if (patch) onChange(patch);
  };

  const toImage = (p: Point) => {
    const r = canvasRef.current!.getBoundingClientRect();
    const k = original.width / r.width;
    return { x: (p.x - r.left) * k, y: (p.y - r.top) * k, radius: (size / 2) * k };
  };

  const paintTo = (p: Point) => {
    const s = stroke.current!;
    const { work, source } = pixels.current!;
    const { x, y, radius } = toImage(p);
    const steps = Math.max(1, Math.ceil(Math.hypot(x - s.last.x, y - s.last.y) / Math.max(1, radius / 3)));
    const from = s.last;
    for (let i = 1; i <= steps; i++) {
      const cx = from.x + ((x - from.x) * i) / steps;
      const cy = from.y + ((y - from.y) * i) / steps;
      dab(work, source, s.before, mode, s.color, cx, cy, radius);
    }
    const left = Math.max(0, Math.floor(Math.min(from.x, x) - radius - 1));
    const top = Math.max(0, Math.floor(Math.min(from.y, y) - radius - 1));
    const right = Math.min(work.width, Math.ceil(Math.max(from.x, x) + radius + 1));
    const bottom = Math.min(work.height, Math.ceil(Math.max(from.y, y) + radius + 1));
    s.last = { x, y };
    if (right <= left || bottom <= top) return;
    s.box = [Math.min(s.box[0], left), Math.min(s.box[1], top), Math.max(s.box[2], right), Math.max(s.box[3], bottom)];
    canvasRef.current!.getContext('2d')!.putImageData(work, 0, 0, left, top, right - left, bottom - top);
  };

  /** Takes the changed area as it was before the stroke. */
  const endStroke = (): UndoStep | null => {
    const s = stroke.current;
    stroke.current = null;
    if (!s || s.box[2] <= s.box[0]) return null;
    const [left, top, right, bottom] = s.box;
    const patch = new ImageData(right - left, bottom - top);
    for (let y = top; y < bottom; y++) {
      const start = (y * original.width + left) * 4;
      patch.data.set(s.before.subarray(start, start + patch.width * 4), (y - top) * patch.width * 4);
    }
    return { patch, x: left, y: top };
  };

  const revert = ({ patch, x, y }: UndoStep) => {
    const { work } = pixels.current!;
    for (let row = 0; row < patch.height; row++) {
      work.data.set(patch.data.subarray(row * patch.width * 4, (row + 1) * patch.width * 4), ((y + row) * work.width + x) * 4);
    }
    canvasRef.current!.getContext('2d')!.putImageData(work, 0, 0, x, y, patch.width, patch.height);
  };

  /** Zooms around a point on the screen (the middle of the view by default). */
  const zoomTo = (value: number, around?: Point) => {
    const el = view.current!;
    const next = Math.min(MAX_ZOOM, Math.max(1, value));
    const r = el.getBoundingClientRect();
    const px = around ? around.x - r.left : r.width / 2;
    const py = around ? around.y - r.top : r.height / 2;
    const k = next / zoomRef.current;
    const left = (el.scrollLeft + px) * k - px;
    const top = (el.scrollTop + py) * k - py;
    zoomRef.current = next;
    // Set directly so the scroll position below is measured against the new size.
    el.style.setProperty('--zoom', String(next));
    el.scrollLeft = left;
    el.scrollTop = top;
    setZoom(next);
  };

  const showRing = (p: Point) => {
    const r = view.current!.getBoundingClientRect();
    setRing({ x: p.x - r.left, y: p.y - r.top });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const p = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, p);
    if (pointers.current.size > 1) {
      // A second finger means zooming, so take back what the first finger just brushed.
      const step = endStroke();
      if (step) revert(step);
      setRing(null);
      return;
    }
    const { work, source } = pixels.current!;
    const at = toImage(p);
    const ix = Math.min(work.width - 1, Math.max(0, Math.floor(at.x)));
    const iy = Math.min(work.height - 1, Math.max(0, Math.floor(at.y)));
    const i = (iy * work.width + ix) * 4;
    stroke.current = {
      before: work.data.slice(),
      color: [source.data[i], source.data[i + 1], source.data[i + 2]],
      last: at,
      box: [Infinity, Infinity, 0, 0],
    };
    showRing(p);
    paintTo(p);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = { x: e.clientX, y: e.clientY };
    const prev = pointers.current.get(e.pointerId);
    if (prev && pointers.current.size === 2) {
      const other = [...pointers.current].find(([id]) => id !== e.pointerId)![1];
      const gap = (a: Point) => Math.max(20, Math.hypot(a.x - other.x, a.y - other.y));
      view.current!.scrollLeft -= (p.x - prev.x) / 2;
      view.current!.scrollTop -= (p.y - prev.y) / 2;
      zoomTo((zoomRef.current * gap(p)) / gap(prev), { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 });
      pointers.current.set(e.pointerId, p);
      return;
    }
    if (prev) pointers.current.set(e.pointerId, p);
    if (stroke.current) paintTo(p);
    if (stroke.current || e.pointerType === 'mouse') showRing(p);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointers.current.delete(e.pointerId);
    if (e.pointerType !== 'mouse') setRing(null);
    const step = endStroke();
    if (!step) return;
    undo.current = [...undo.current, step].slice(-MAX_UNDO);
    setUndoCount(undo.current.length);
    save();
  };

  const undoLast = () => {
    const step = undo.current.pop();
    if (!step) return;
    revert(step);
    setUndoCount(undo.current.length);
    save();
  };

  return (
    <div className="editor">
      <div className="brush-frame">
        <div className="brush-view" ref={view}>
          <div
            className="brush-sheet"
            style={{ aspectRatio: `${original.width} / ${original.height}`, width: `calc(min(100%, ${(400 * original.width) / original.height}px) * var(--zoom, 1))` }}
          >
            <canvas ref={ghostRef} width={original.width} height={original.height} style={{ opacity: mode === 'restore' ? 0.35 : 0 }} aria-hidden />
            <canvas
              ref={canvasRef}
              width={original.width}
              height={original.height}
              className="brush-canvas"
              role="img"
              aria-label="Your design. Brush over it to remove or bring back parts."
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onPointerLeave={() => !stroke.current && setRing(null)}
            />
          </div>
        </div>
        {ring && <span className="brush-ring" style={{ left: ring.x, top: ring.y, width: size, height: size }} />}
      </div>

      <div className="editor-controls">
        <div className="tabs brush-modes" role="group" aria-label="Brush">
          {MODES.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={mode === value} className={mode === value ? 'active' : ''} onClick={() => setMode(value)}>
              {label}
            </button>
          ))}
        </div>
        <p className="muted small brush-help">{MODES.find(([value]) => value === mode)![2]}</p>
        <label>
          Brush size
          <input type="range" min={8} max={100} value={size} onChange={(e) => setSize(e.target.valueAsNumber)} />
        </label>
        <label>
          Zoom
          <input type="range" min={1} max={MAX_ZOOM} step={0.1} value={zoom} onChange={(e) => zoomTo(e.target.valueAsNumber)} />
        </label>
        {empty && <p className="warn">Nothing is left of your design. Undo, or bring some of it back.</p>}
        <div className="row">
          <button type="button" className="btn ghost small" disabled={undoCount === 0} onClick={undoLast}>
            Undo
          </button>
          <button type="button" className="btn small" disabled={empty} onClick={onDone}>
            Done brushing
          </button>
        </div>
      </div>
    </div>
  );
}
