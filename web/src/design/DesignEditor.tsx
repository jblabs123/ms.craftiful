import { useEffect, useRef, useState } from 'react';
import type { Product } from '@craftiful/shared';
import { BrushEditor } from './BrushEditor';
import { MAX_SCALE, MIN_SCALE, artOf, drawArt, fillPin, fitWhole, limitFrame, renderSticker, type Draft, type Frame } from './draft';

interface Props {
  product: Product;
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
}

export function DesignEditor({ product, draft, onChange }: Props) {
  const [brushing, setBrushing] = useState(false);
  // Pins keep a sensible starting position when the background is switched on or off.
  const toggleCut = (useCut: boolean) => {
    const art = useCut && draft.cut ? draft.cut : draft.original;
    onChange({ useCut, frame: useCut ? fitWhole(art) : fillPin(art) });
  };

  if (brushing) return <BrushEditor draft={draft} onChange={onChange} onDone={() => setBrushing(false)} />;

  return (
    <div className="editor">
      {product === 'pin' ? <PinStage draft={draft} onChange={onChange} /> : <StickerStage draft={draft} />}
      <div className="editor-controls">
        {draft.cut && (
          <label className="inline">
            <input type="checkbox" checked={draft.useCut} onChange={(e) => toggleCut(e.target.checked)} />
            Remove the background
          </label>
        )}
        <div>
          <button type="button" className="btn ghost small" onClick={() => setBrushing(true)}>
            Magic brush
          </button>
          <p className="muted small brush-help">Brush out anything you do not want, or bring parts back.</p>
        </div>
        {product === 'pin' ? (
          <PinControls draft={draft} onChange={onChange} />
        ) : (
          !draft.catalog && (
            <label className="inline">
              <input type="checkbox" checked={draft.border} onChange={(e) => onChange({ border: e.target.checked })} />
              Add a white border
            </label>
          )
        )}
      </div>
    </div>
  );
}

function StickerStage({ draft }: { draft: Draft }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const art = renderSticker(draft);
    canvas.width = art.width;
    canvas.height = art.height;
    canvas.getContext('2d')!.drawImage(art, 0, 0);
  }, [draft]);
  return (
    <div className="sticker-stage">
      <canvas ref={ref} role="img" aria-label="Preview of your sticker" />
    </div>
  );
}

/** Canvas pixels; CSS scales the stage to the screen. */
const STAGE = 720;
const PIN = 540;

function PinStage({ draft, onChange }: Omit<Props, 'product'>) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const art = artOf(draft);

  // Several pointer events can arrive before React re-renders, so moves build on the latest frame.
  const frame = useRef(draft.frame);
  frame.current = draft.frame;
  const setFrame = (next: Frame) => {
    frame.current = limitFrame(art, next);
    onChange({ frame: frame.current, touched: true });
  };
  const zoomBy = (factor: number) => {
    const f = frame.current;
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, f.scale * factor));
    const k = scale / f.scale;
    setFrame({ scale, x: f.x * k, y: f.y * k });
  };
  const zoomRef = useRef(zoomBy);
  zoomRef.current = zoomBy;

  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    const c = STAGE / 2;
    const circle = (r: number) => {
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
    };
    ctx.clearRect(0, 0, STAGE, STAGE);
    // The part that will not be on the pin stays faintly visible.
    ctx.globalAlpha = 0.25;
    drawArt(ctx, art, draft.frame, c, c, PIN);
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.shadowColor = 'rgba(60, 20, 0, 0.4)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 16;
    circle(PIN / 2);
    ctx.fillStyle = draft.color;
    ctx.fill();
    ctx.restore();

    ctx.save();
    circle(PIN / 2);
    ctx.clip();
    drawArt(ctx, art, draft.frame, c, c, PIN);
    const shine = ctx.createRadialGradient(c - PIN * 0.2, c - PIN * 0.27, 0, c, c, PIN / 2);
    shine.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
    shine.addColorStop(0.4, 'rgba(255, 255, 255, 0)');
    shine.addColorStop(0.85, 'rgba(40, 20, 50, 0)');
    shine.addColorStop(1, 'rgba(40, 20, 50, 0.28)');
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, STAGE, STAGE);
    ctx.restore();
  }, [draft, art]);

  // React attaches wheel listeners as passive, which cannot stop the page from scrolling.
  useEffect(() => {
    const canvas = ref.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomRef.current(Math.exp(-e.deltaY * 0.0015));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const map = pointers.current;
    const prev = map.get(e.pointerId);
    if (!prev) return;
    const next = { x: e.clientX, y: e.clientY };
    const others = [...map].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    const pinWidth = (e.currentTarget.getBoundingClientRect().width * PIN) / STAGE;
    // With two fingers each one moves the design by half, which follows the middle of the pinch.
    const share = pinWidth * (others.length + 1);
    const f = frame.current;
    setFrame({ ...f, x: f.x + (next.x - prev.x) / share, y: f.y + (next.y - prev.y) / share });
    if (others.length === 1) {
      const gap = (p: { x: number; y: number }) => Math.max(20, Math.hypot(p.x - others[0].x, p.y - others[0].y));
      zoomBy(gap(next) / gap(prev));
    }
    map.set(e.pointerId, next);
  };
  const release = (e: React.PointerEvent) => pointers.current.delete(e.pointerId);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const f = frame.current;
    const step = 0.02;
    if (e.key === 'ArrowLeft') setFrame({ ...f, x: f.x - step });
    else if (e.key === 'ArrowRight') setFrame({ ...f, x: f.x + step });
    else if (e.key === 'ArrowUp') setFrame({ ...f, y: f.y - step });
    else if (e.key === 'ArrowDown') setFrame({ ...f, y: f.y + step });
    else if (e.key === '+' || e.key === '=') zoomBy(1.08);
    else if (e.key === '-') zoomBy(1 / 1.08);
    else return;
    e.preventDefault();
  };

  return (
    <div className="pin-stage">
      <canvas
        ref={ref}
        width={STAGE}
        height={STAGE}
        tabIndex={0}
        role="application"
        aria-label="Preview of your pin. Use the arrow keys to move the design, plus and minus to resize it."
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={onKeyDown}
      />
      <p className="muted small">Drag to move. The faded part will not be on the pin.</p>
    </div>
  );
}

const COLORS: [string, string][] = [
  ['White', '#ffffff'],
  ['Black', '#1f1a1c'],
  ['Pink', '#fbd3e4'],
  ['Yellow', '#ffe08a'],
  ['Blue', '#bfe3f7'],
  ['Purple', '#d9c8f2'],
];

function PinControls({ draft, onChange }: Omit<Props, 'product'>) {
  const art = artOf(draft);
  const { frame } = draft;
  const place = (f: Frame) => onChange({ frame: limitFrame(art, f), touched: true });
  // The slider is logarithmic, so each step feels like the same amount of zoom.
  const toSlider = (scale: number) => (Math.log(scale / MIN_SCALE) / Math.log(MAX_SCALE / MIN_SCALE)) * 100;
  const fromSlider = (v: number) => MIN_SCALE * (MAX_SCALE / MIN_SCALE) ** (v / 100);

  return (
    <>
      <label>
        Design size
        <input
          type="range"
          min={0}
          max={100}
          step={0.5}
          value={toSlider(frame.scale)}
          onChange={(e) => {
            const scale = fromSlider(e.target.valueAsNumber);
            const k = scale / frame.scale;
            place({ scale, x: frame.x * k, y: frame.y * k });
          }}
        />
      </label>
      <div className="row">
        <button type="button" className="btn ghost small" onClick={() => place(fitWhole(art))}>
          Show whole design
        </button>
        <button type="button" className="btn ghost small" onClick={() => place(fillPin(art))}>
          Fill the pin
        </button>
        <button type="button" className="btn ghost small" onClick={() => place({ ...frame, x: 0, y: 0 })}>
          Center
        </button>
      </div>
      <fieldset className="swatches">
        <legend>Pin background color</legend>
        {COLORS.map(([name, value]) => (
          <button
            key={value}
            type="button"
            aria-label={name}
            aria-pressed={draft.color === value}
            style={{ background: value }}
            onClick={() => onChange({ color: value, touched: true })}
          />
        ))}
        <input
          type="color"
          aria-label="Choose another color"
          title="Choose another color"
          value={draft.color}
          onChange={(e) => onChange({ color: e.target.value, touched: true })}
        />
      </fieldset>
    </>
  );
}
