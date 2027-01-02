import type { Effect } from './themes';

const TAU = Math.PI * 2;
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

interface Animation {
  resize(w: number, h: number): void;
  /** dt is in seconds. */
  frame(ctx: CanvasRenderingContext2D, dt: number): void;
}

function loadIcons(sources: string[]) {
  return sources.map((src) => {
    const img = new Image();
    img.src = src;
    return img;
  });
}

interface Drop {
  x: number; y: number; size: number; speed: number; sway: number; phase: number; angle: number; spin: number;
  icon: HTMLImageElement | null;
}

/** Icons (or snow) drifting down. The number of drops follows the screen size, so phones stay light. */
function falling(makeDrop: () => Omit<Drop, 'x' | 'y' | 'phase'>, areaPerDrop: number, limits: [number, number], opacity: number): Animation {
  let w = 0;
  let h = 0;
  let drops: Drop[] = [];
  const spawn = (y: number): Drop => ({ ...makeDrop(), x: rand(0, w), y, phase: rand(0, TAU) });

  return {
    resize(nw, nh) {
      const scale = w ? nw / w : 1;
      w = nw;
      h = nh;
      const count = Math.round(Math.min(limits[1], Math.max(limits[0], (w * h) / areaPerDrop)));
      drops = drops.slice(0, count).map((d) => ({ ...d, x: d.x * scale }));
      while (drops.length < count) drops.push(spawn(rand(-h * 0.2, h)));
    },
    frame(ctx, dt) {
      drops.forEach((d, i) => {
        d.y += d.speed * dt;
        d.phase += dt * 0.9;
        d.angle += d.spin * dt;
        if (d.y > h + d.size) drops[i] = d = spawn(-d.size);
        const x = d.x + Math.sin(d.phase) * d.sway;
        ctx.globalAlpha = opacity;
        if (!d.icon) {
          ctx.beginPath();
          ctx.arc(x, d.y, d.size / 2, 0, TAU);
          ctx.fill();
          ctx.stroke();
        } else if (d.icon.complete && d.icon.naturalWidth) {
          ctx.save();
          ctx.translate(x, d.y);
          ctx.rotate(d.angle);
          ctx.drawImage(d.icon, -d.size / 2, -d.size / 2, d.size, d.size);
          ctx.restore();
        }
      });
    },
  };
}

interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; color: string; width: number }
interface Rocket { x: number; y: number; vy: number; top: number; color: string }

function fireworks(colors: string[], pace = 1): Animation {
  let w = 0;
  let h = 0;
  let next = 0;
  let rockets: Rocket[] = [];
  let sparks: Spark[] = [];

  const explode = (r: Rocket) => {
    const second = pick(colors);
    const power = rand(0.75, 1.15) * Math.min(230, 130 + w * 0.08);
    for (const [count, reach, color] of [[26, 1, r.color], [16, 0.6, second]] as const) {
      const turn = rand(0, TAU);
      for (let i = 0; i < count; i++) {
        const a = turn + (TAU * i) / count;
        const v = power * reach * rand(0.88, 1.08);
        sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: rand(1.3, 1.9), color, width: rand(2, 3.4) });
      }
    }
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
    },
    frame(ctx, dt) {
      next -= dt;
      if (next <= 0) {
        next = pace * rand(0.6, 1.5) * (w < 700 ? 1.4 : 1);
        rockets.push({ x: rand(w * 0.06, w * 0.94), y: h + 10, vy: -h * rand(0.75, 0.95), top: h * rand(0.12, 0.55), color: pick(colors) });
      }
      ctx.lineCap = 'round';
      rockets = rockets.filter((r) => {
        r.y += r.vy * dt;
        if (r.y <= r.top) {
          explode(r);
          return false;
        }
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x, r.y + 26);
        ctx.stroke();
        return true;
      });
      const drag = Math.exp(-1.7 * dt);
      sparks = sparks.filter((s) => {
        s.age += dt;
        if (s.age >= s.life) return false;
        s.vx *= drag;
        s.vy = s.vy * drag + 42 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        // The streak shortens as the spark slows, like the brush strokes in the pattern.
        ctx.globalAlpha = Math.min(1, (1 - s.age / s.life) * 1.6);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.width;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.vx * 0.16, s.y - s.vy * 0.16);
        ctx.stroke();
        return true;
      });
    },
  };
}

function createAnimation(effect: Effect): Animation {
  if (effect.kind === 'fireworks') return fireworks(effect.colors, effect.pace);
  const icons = loadIcons(effect.icons);
  if (effect.kind === 'snow') {
    return falling(
      () => {
        const flake = Math.random() < 0.3;
        const size = flake ? rand(14, 28) : rand(4, 10);
        return { size, speed: 22 + size * 2.2, sway: rand(8, 30), angle: rand(0, TAU), spin: rand(-0.5, 0.5), icon: flake ? pick(icons) : null };
      },
      9000, [45, 150], 0.95,
    );
  }
  const [min, max] = effect.size;
  return falling(
    () => ({ size: rand(min, max), speed: rand(32, 70), sway: rand(10, 34), angle: rand(-0.5, 0.5), spin: rand(-0.35, 0.35), icon: pick(icons) }),
    42000, [10, 34], effect.opacity,
  );
}

/** Runs the effect on the canvas until the returned function is called. */
export function startEffect(canvas: HTMLCanvasElement, effect: Effect): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const animation = createAnimation(effect);
  let w = 0;
  let h = 0;

  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    animation.resize(w, h);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  let last = performance.now();
  let id = requestAnimationFrame(function loop(now) {
    // After a hidden tab, continue from where it was instead of jumping ahead.
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
    last = now;
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f4fafd';
    ctx.strokeStyle = '#a9c6d8';
    ctx.lineWidth = 1;
    animation.frame(ctx, dt);
    id = requestAnimationFrame(loop);
  });

  return () => {
    cancelAnimationFrame(id);
    observer.disconnect();
    ctx.clearRect(0, 0, w, h);
  };
}
