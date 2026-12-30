import { useContext, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { SeasonContext } from '../season/context';
import { iconUri } from '../season/motifs';
import { outfitFor } from '../season/outfits';

type Point = [x: number, y: number];
interface Part {
  /** Outline of the moving part, in % of the picture. */
  shape: Point[];
  /** Area to erase from the still body. Smaller than `shape` at a wrist, so no gap opens while the hand turns. */
  hole?: Point[];
  /** Outline while she holds something: leaves out the little lines by her fingertip. */
  holding?: Point[];
  origin: Point;
  move: 'wave' | 'point' | 'twinkle';
}

const twinkle = (left: number, top: number, right: number, bottom: number, shape?: Point[]): Part => ({
  // A custom outline is for the ones that sit right next to loose hair.
  shape: shape ?? [[left, top], [right, top], [right, bottom], [left, bottom]],
  origin: [(left + right) / 2, (top + bottom) / 2],
  move: 'twinkle',
});

/** `frame` is the pose's place in /ivie-poses.webp, which holds the four pictures side by side. `bun` is where the top of her head is, in %.
 * `head` is where headwear goes: x, y and tilt. */
const POSES: Record<'wave' | 'wink' | 'teach' | 'laugh', { frame: number; bun: number; head: [number, number, number]; parts: Part[] }> = {
  wave: {
    frame: 0,
    bun: 51,
    head: [51.5, 21, 0],
    parts: [{
      shape: [[5, 52], [17.5, 52], [19.3, 62], [21.5, 62.5], [22.5, 63.8], [23.8, 67], [25.2, 71], [26.5, 74.2], [27.7, 76], [28.2, 74.2], [28.8, 72.4], [29.8, 71.2], [31, 70.8], [32.2, 71.2], [32.4, 72.5], [31.9, 74.5], [31.2, 76.5], [30.8, 80], [30, 84], [26, 87], [21, 86.5], [17.5, 83.5], [5, 76]],
      hole: [[5, 52], [17.5, 52], [19.3, 62], [21.5, 62.5], [22.5, 63.8], [23.8, 67], [25.2, 71], [26.5, 74.2], [27.7, 76], [28.2, 74.2], [28.8, 72.4], [29.8, 71.2], [31, 70.8], [32.2, 71.2], [32.4, 72.5], [31.9, 74.5], [31.2, 76.5], [30.8, 80], [29, 82], [21, 83], [18.5, 84.5], [15, 81], [5, 76]],
      origin: [24, 87],
      move: 'wave',
    }],
  },
  wink: {
    frame: 1,
    bun: 43,
    head: [44.5, 21.5, -9],
    parts: [twinkle(71, 15, 92, 31, [[71.5, 15], [92, 15], [92, 31], [79, 31], [79, 28.5], [74, 27.2], [72, 25.5], [71.5, 24]]), twinkle(82, 31, 94, 43.5), twinkle(82, 44, 96, 57), twinkle(80, 60, 89, 71), twinkle(9, 65.5, 16.8, 74.8), twinkle(14, 75, 23, 85.5, [[15.5, 75], [18.5, 75], [23, 78.5], [23, 80.5], [20, 85.3], [18, 85.3], [13.8, 81.5], [13.8, 79.5]])],
  },
  teach: {
    frame: 2,
    bun: 41,
    head: [42.5, 21.5, -7],
    parts: [{
      shape: [[76, 76], [78, 68], [88, 64], [87.5, 57], [98, 57], [98, 70], [92, 75], [91, 82], [86.5, 86], [82, 86.5], [77, 83.5]],
      hole: [[76, 76], [78, 68], [88, 64], [87.5, 57], [98, 57], [98, 70], [92, 75], [91.5, 83], [87.5, 84.5], [84, 81], [76.5, 80]],
      holding: [[76, 76], [78, 68], [85, 70.5], [92.5, 66.6], [96, 66.8], [98, 70], [92, 75], [91, 82], [86.5, 86], [82, 86.5], [77, 83.5]],
      origin: [81, 87],
      move: 'point',
    }],
  },
  laugh: {
    frame: 3,
    bun: 43,
    head: [44.5, 21.5, -9],
    parts: [twinkle(71, 15, 93, 31.5, [[72, 14.5], [93, 14.5], [93, 31.5], [80, 31.5], [80, 29], [74.5, 27.2], [72.4, 26], [72, 24]]), twinkle(82, 31.5, 95, 44), twinkle(83, 44, 97, 57.5), twinkle(81, 61, 90, 72), twinkle(8.5, 66, 16.8, 74.5), twinkle(13, 76.3, 23, 86, [[15.5, 74.8], [17.8, 74.8], [22.3, 78], [22.3, 79.6], [20, 85.4], [18, 85.4], [12.9, 81.8], [12.9, 80]])],
  },
};

const points = (list: Point[]) => list.map(([x, y]) => `${x}% ${y}%`).join(',');

/** The whole picture minus the moving parts. */
const bodyClip = (parts: Part[]) =>
  `polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${parts.map(({ hole, shape }) => `${points([...(hole ?? shape), (hole ?? shape)[0]])},0 0`).join(',')})`;

/** Where each heart (or seasonal icon) flies when she is tapped: sideways and up (in % of its size), turn, and delay. */
const HEARTS = [[-760, -260, -25, 0], [-560, -620, 12, 0.08], [-200, -780, -10, 0.16], [240, -800, 18, 0.04], [600, -600, -14, 0.12], [780, -240, 24, 0.02]];

/**
 * The Ivie character. She rises from the edge she stands on when scrolled into view, says `says`, and reacts to a tap.
 * With `greets`, she says the season's greeting instead when there is one.
 * Purely decorative, so screen readers skip her.
 */
export function Girl({ pose, says, greets = false }: { pose: keyof typeof POSES; says: string; greets?: boolean }) {
  const { frame, bun, head, parts } = POSES[pose];
  const season = useContext(SeasonContext);
  const outfit = useMemo(() => outfitFor(season), [season]);
  const confetti = useMemo(() => outfit.confetti?.map(iconUri), [outfit]);
  const root = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [taps, setTaps] = useState(0);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setSeen(true);
        observer.disconnect();
      },
      { threshold: 0.35 },
    );
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={root}
      className={`girl${seen ? ' seen' : ''}`}
      style={{ '--frame': `${(frame * 100) / 3}%`, '--bun': `${bun}%`, '--picture': `url('${outfit.picture}')`, '--tall': `${outfit.tall ?? 0}%` } as CSSProperties}
      aria-hidden="true"
      onClick={() => setTaps(taps + 1)}
    >
      <p className="girl__says">{(greets && outfit.greeting) || says}</p>
      <div className="girl__rise">
        {/* Two identical animations take turns, so every tap starts one from the beginning. */}
        <div className="girl__hop" style={taps ? { animationName: taps % 2 ? 'hop-a' : 'hop-b' } : undefined}>
          <div className="girl__sway">
            {pose === 'wave' && <i className="girl__hair" />}
            <i style={{ clipPath: bodyClip(parts) }} />
            {outfit.headwear && (
              <svg
                className="girl__drawing"
                viewBox="0 0 100 100"
                dangerouslySetInnerHTML={{ __html: `<g transform="translate(${head[0]} ${head[1]})rotate(${head[2]})">${outfit.headwear}</g>` }}
              />
            )}
            {pose === 'teach' && outfit.prop && (
              <svg
                className="girl__drawing girl__point"
                viewBox="0 0 100 100"
                style={{ transformOrigin: `${parts[0].origin[0]}% ${parts[0].origin[1]}%` }}
                dangerouslySetInnerHTML={{ __html: `<g transform="translate(83 78)">${outfit.prop}</g>` }}
              />
            )}
            {parts.map((part, i) => (
              <i
                key={i}
                className={`girl__${part.move}`}
                style={{ clipPath: `polygon(${points((outfit.prop && part.holding) || part.shape)})`, transformOrigin: `${part.origin[0]}% ${part.origin[1]}%`, animationDelay: `${i * -0.45}s` }}
              />
            ))}
          </div>
        </div>
      </div>
      {taps > 0 && (
        <div key={taps} className="girl__hearts">
          {HEARTS.map(([x, y, turn, delay], i) => {
            const style = { '--x': `${x}%`, '--y': `${y}%`, '--turn': `${turn}deg`, animationDelay: `${delay}s` } as CSSProperties;
            return confetti ? (
              <img key={x} src={confetti[i % confetti.length]} alt="" style={style} />
            ) : (
              <svg key={x} viewBox="0 0 24 22" style={style}>
                <path d="M12 21C5 15 1 11 1 6.5A5.5 5.5 0 0 1 12 4.5 5.5 5.5 0 0 1 23 6.5C23 11 19 15 12 21Z" fill="var(--pink)" stroke="#fff" strokeWidth="1.5" />
              </svg>
            );
          })}
        </div>
      )}
    </div>
  );
}
