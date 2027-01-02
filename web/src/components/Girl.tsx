import { useContext, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { SeasonContext } from '../season/context';
import { iconUri } from '../season/motifs';
import { outfitFor, type Outfit } from '../season/outfits';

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

const WAVING_HAND: Part = {
  shape: [[5, 52], [17.5, 52], [19.3, 62], [21.5, 62.5], [22.5, 63.8], [23.8, 67], [25.2, 71], [26.5, 74.2], [27.7, 76], [28.2, 74.2], [28.8, 72.4], [29.8, 71.2], [31, 70.8], [32.2, 71.2], [32.4, 72.5], [31.9, 74.5], [31.2, 76.5], [30.8, 80], [30, 84], [26, 87], [21, 86.5], [17.5, 83.5], [5, 76]],
  hole: [[5, 52], [17.5, 52], [19.3, 62], [21.5, 62.5], [22.5, 63.8], [23.8, 67], [25.2, 71], [26.5, 74.2], [27.7, 76], [28.2, 74.2], [28.8, 72.4], [29.8, 71.2], [31, 70.8], [32.2, 71.2], [32.4, 72.5], [31.9, 74.5], [31.2, 76.5], [30.8, 80], [29, 82], [21, 83], [18.5, 84.5], [15, 81], [5, 76]],
  origin: [24, 87],
  move: 'wave',
};

interface Pose {
  frame: number;
  bun: number;
  head: [number, number, number];
  parts: Part[];
  /** Areas of the picture to leave out. */
  cut?: Point[][];
  /** A piece of the picture repeated as its mirror image around `axis` (in %), behind or in front of her. Its `parts` move. */
  mirror?: { axis: number; shape: Point[]; behind?: boolean; parts: Part[] };
  /** How far she continues below the picture, in %. What is drawn there comes from the outfit's `front`. */
  below?: number;
}

/** `frame` is the pose's place in /ivie-poses.webp, which holds the four pictures side by side. `bun` is where the top of her head is, in %.
 * `head` is where headwear goes: x, y and tilt. */
const POSES: Record<'wave' | 'wink' | 'teach' | 'laugh' | 'cheer' | 'cake', Pose> = {
  wave: {
    frame: 0,
    bun: 51,
    head: [51.5, 21, 0],
    parts: [WAVING_HAND],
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
  /** Both hands up: her waving arm again on the other side. */
  cheer: {
    frame: 0,
    bun: 51,
    head: [51.5, 21, 0],
    parts: [WAVING_HAND],
    mirror: { axis: 51, shape: [[10, 82], [16, 81], [20, 84], [30, 82], [32, 84], [32, 91], [33, 100], [10, 100]], parts: [WAVING_HAND] },
  },
  /** Arms down, so the outfit can draw them holding something: her lowered shoulder and loose hair again on the other side. */
  cake: {
    frame: 0,
    bun: 51,
    head: [51.5, 21, 0],
    parts: [],
    cut: [[[0, 50], [19, 50], [22, 62], [24.6, 64], [27.5, 64.8], [30, 66.2], [31.6, 68.4], [32.5, 70.4], [33.6, 72.3], [34.2, 78.8], [40, 78.8], [47, 79.6], [48.5, 82], [53.6, 84], [53.6, 100], [0, 100]]],
    mirror: { axis: 53.6, shape: [[72, 58], [90, 58], [90, 100], [53.6, 100], [53.6, 78], [68, 78], [72, 72]], behind: true, parts: [] },
    below: 34,
  },
};

const points = (list: Point[]) => list.map(([x, y]) => `${x}% ${y}%`).join(',');

/** The whole picture minus the moving parts and the areas left out. */
const bodyClip = ({ parts, cut = [] }: Pose) =>
  `polygon(evenodd,${['0 0,100% 0,100% 100%,0 100%,0 0', ...[...parts.map(({ hole, shape }) => hole ?? shape), ...cut].map((hole) => `${points([...hole, hole[0]])},0 0`)].join(',')})`;

/** Where each heart (or seasonal icon) flies when she is tapped: sideways and up (in % of its size), turn, and delay. */
const HEARTS = [[-760, -260, -25, 0], [-560, -620, 12, 0.08], [-200, -780, -10, 0.16], [240, -800, 18, 0.04], [600, -600, -14, 0.12], [780, -240, 24, 0.02]];

/**
 * The Ivie character. She rises from the edge she stands on when scrolled into view, says `says`, and reacts to a tap.
 * With `greets`, she says the season's greeting instead when there is one. `wears` replaces the season's outfit.
 * Purely decorative, so screen readers skip her.
 */
export function Girl({ pose, says, greets = false, wears, onTap }: { pose: keyof typeof POSES; says: string; greets?: boolean; wears?: Outfit; onTap?: () => void }) {
  const { frame, bun, head, parts, mirror, below = 0 } = POSES[pose];
  const season = useContext(SeasonContext);
  const outfit = useMemo(() => wears ?? outfitFor(season), [wears, season]);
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

  const moving = (part: Part, i: number) => (
    <i
      key={i}
      className={`girl__${part.move}`}
      style={{ clipPath: `polygon(${points((outfit.prop && part.holding) || part.shape)})`, transformOrigin: `${part.origin[0]}% ${part.origin[1]}%`, animationDelay: `${i * -0.45}s` }}
    />
  );
  const mirrored = mirror && (
    <div className="girl__mirror" style={{ transformOrigin: `${mirror.axis}% 0` }}>
      <i style={{ clipPath: `polygon(${points(mirror.shape)})` }} />
      {mirror.parts.map(moving)}
    </div>
  );

  return (
    <div
      ref={root}
      className={`girl${seen ? ' seen' : ''}`}
      style={{ '--frame': `${(frame * 100) / 3}%`, '--bun': `${bun}%`, '--picture': `url('${outfit.picture}')`, '--tall': `${outfit.tall ?? 0}%`, '--below': below / 100 } as CSSProperties}
      aria-hidden="true"
      onClick={() => {
        setTaps(taps + 1);
        onTap?.();
      }}
    >
      <p className="girl__says">{(greets && outfit.greeting) || says}</p>
      <div className="girl__rise">
        {/* Two identical animations take turns, so every tap starts one from the beginning. */}
        <div className="girl__hop" style={taps ? { animationName: taps % 2 ? 'hop-a' : 'hop-b' } : undefined}>
          <div className="girl__sway">
            {mirror?.behind && mirrored}
            {parts.includes(WAVING_HAND) && <i className="girl__hair" />}
            <i style={{ clipPath: bodyClip(POSES[pose]) }} />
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
            {parts.map(moving)}
            {!mirror?.behind && mirrored}
            {outfit.front && <svg className="girl__drawing" viewBox="0 0 100 100" dangerouslySetInnerHTML={{ __html: outfit.front }} />}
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
