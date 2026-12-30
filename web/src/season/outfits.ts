import * as m from './motifs';
import type { SeasonId } from './themes';

/**
 * What the Ivie character wears each season. Her sweater is part of the picture (/ivie-<season>.webp, the same four
 * poses as /ivie-poses.webp). Her headwear is drawn here, in % of the picture's size, with 0,0 where her bun meets her head.
 */
export interface Outfit {
  picture: string;
  headwear?: string;
  /** How far the headwear reaches above the picture, so the speech bubble moves up. In % of the picture. */
  tall?: number;
  /** Replaces her welcome at the top of the landing page. */
  greeting?: string;
  /** What flies out when she is tapped. Hearts if not set. */
  confetti?: m.Motif[];
  /** What she holds while she explains the steps, in % of the picture, with 0,0 in her fist. It is drawn behind her fingers. */
  prop?: string;
}

const put = (motif: m.Motif, x: number, y: number, size: number, turn = 0) =>
  `<g transform="translate(${x} ${y})rotate(${turn})scale(${size / 100})">${motif}</g>`;
const line = (d: string, color: string, width: number) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d: string, fill: string, edge: string) =>
  `<path d="${d}" fill="${fill}" stroke="${edge}" stroke-width=".7" stroke-linejoin="round"/>`;

/** A headband that follows the top of her hair. `drop` moves it down. */
const band = (color: string, width: number, drop = 0) => line(`M-24 ${14 + drop}Q0 ${-10 + drop} 24 ${14 + drop}`, color, width);
/** Points along that headband, from her left to her right: -1 to 1. */
const onBand = (t: number): [number, number] => [24 * t, 2 + 12 * t * t];

const HEADWEAR: Partial<Record<SeasonId, () => Omit<Outfit, 'picture'>>> = {
  'new-year': () => {
    const [red, blue, gold] = ['#d2453f', '#2b5fb0', '#f3c44f'];
    const cone = 'M-9 0Q0 3.5 9 0L0 -25Z';
    return {
      tall: 6,
      greeting: 'Happy New Year!',
      confetti: [m.star(gold), m.burst(red, blue), m.star(red), m.streamer(blue), m.star(blue), m.burst(blue, gold)],
      prop: put(m.sparkler(), 1, -18, 42, 6),
      headwear:
        `<g transform="translate(17 3)rotate(24)"><clipPath id="party"><path d="${cone}"/></clipPath>${shape(cone, gold, '#8a5a12')}` +
        `<g clip-path="url(#party)">${line('M-12 -1L12 -7M-12 -9L12 -15M-12 -17L12 -23', red, 2.6)}${line('M-12 -5L12 -11M-12 -13L12 -19', blue, 1.6)}</g>` +
        `${put(m.burst(red, gold), 0, -26, 15)}<circle cy="-26" r="2.6" fill="#fff"/>${line('M-9 0Q0 3.5 9 0', '#fff', 2.2)}</g>`,
    };
  },
  valentines: () => ({
    tall: 4,
    greeting: 'Happy Valentine’s Day!',
    confetti: [m.heart('#e0405a', '#fff'), m.heart('#f58ba0', '#fff'), m.heart('#c22640', '#ffd9de')],
    prop: line('M0 0Q3 -10 2 -21', '#a9434f', 0.9) + put(m.heart('#e0405a', '#fff'), 2, -32, 25, 6),
    headwear:
      band('#c22640', 2.4) +
      line('M-14 6L-16 1L-14.5 -2L-18 -5L-17 -9L-21 -12', '#c22640', 1.1) + line('M14 6L16 1L14.5 -2L18 -5L17 -9L21 -12', '#c22640', 1.1) +
      put(m.heart('#e0405a', '#fff'), -22, -17, 17, -16) + put(m.heart('#e0405a', '#fff'), 22, -17, 17, 16),
  }),
  easter: () => {
    const ear = 'M-5 6C-9 -8 -7 -24 0 -30C7 -24 9 -8 5 6Z';
    const inner = 'M-2.4 2C-5 -8 -3.6 -19 0 -24C3.6 -19 5 -8 2.4 2Z';
    const fold = 'M-5 6C-9 -5 -7 -14 -2 -19C6 -20 13 -14 15 -4C10 -6 7 -5 5 6Z';
    return {
      tall: 13,
      greeting: 'Happy Easter!',
      confetti: m.EGG_COLORS.map((c) => m.egg(c)),
      prop:
        '<g transform="translate(1 -11)rotate(8)">' +
        shape('M0 -11C-3 -17 -7 -18 -9 -23C-4 -22 -1 -19 0 -14C-1 -20 0 -25 3 -28C5 -23 4 -18 1 -13C3 -18 7 -20 11 -20C9 -15 5 -13 0 -11Z', '#6fae5c', '#477a3b') +
        shape('M-6 -9C-4 -13 4 -13 6 -9C7 -2 3 9 0 15C-3 9 -7 -2 -6 -9Z', '#f58f3c', '#b85f1d') +
        line('M-5.500 -5H-1.500M5.800 -2H2.500M-4.500 1H-1', '#c96a22', 0.8) + '</g>',
      headwear:
        `<g transform="translate(-16 2)rotate(-15)">${shape(ear, '#fffaf5', '#c79aa4')}<path d="${inner}" fill="#f7b3c2"/></g>` +
        `<g transform="translate(16 2)rotate(10)">${shape(fold, '#fffaf5', '#c79aa4')}<path d="M-2.4 2C-5 -5 -3.6 -11 -1 -14C3 -14 5 -11 6 -8C3 -7 2.6 -4 2.4 2Z" fill="#f7b3c2"/></g>` +
        band('#fff', 2.8) + put(m.flower('#f7a8bd', '#fbd876', '#d9587f'), 20, 9, 11, 10),
    };
  },
  'mothers-day': () => {
    const petals: [string, string, string][] = [
      ['#fbc3cb', '#fff3c4', '#ef8fa0'], ['#fff', '#f3bd2e', '#f3c6cf'], ['#f58b8b', '#fbd36b', '#d95c63'], ['#fff', '#f3bd2e', '#f3c6cf'],
      ['#b8a5e0', '#fbe08a', '#8a72c4'], ['#fff', '#f3bd2e', '#f3c6cf'], ['#fbc3cb', '#fff3c4', '#ef8fa0'],
    ];
    const leaves = [-0.82, -0.5, -0.17, 0.17, 0.5, 0.82]
      .map((t) => { const [x, y] = onBand(t); return `<ellipse cx="${x}" cy="${y}" rx="4.6" ry="2" transform="rotate(${50 * t + 25} ${x} ${y})" fill="#79ab6b"/><ellipse cx="${x}" cy="${y}" rx="4.6" ry="2" transform="rotate(${50 * t - 35} ${x} ${y})" fill="#94c07f"/>`; })
      .join('');
    return {
      greeting: 'Happy Mother’s Day!',
      confetti: [...petals.slice(0, 3).map((p) => m.flower(...p)), m.tulip('#f28a94', '#f9b6b6'), m.flower(...petals[4]), m.tulip('#f3bd2e', '#fbdc82')],
      prop: put(m.tulip('#f3bd2e', '#fbdc82'), -4, -14, 32, -16) + put(m.tulip('#b8a5e0', '#d9ccf3'), 7, -14, 32, 18) + put(m.tulip('#f28a94', '#f9b6b6'), 1, -17, 36, 2),
      headwear: band('#5f9454', 1.6) + leaves + petals.map((p, i) => { const t = (i - 3) / 3; const [x, y] = onBand(t); return put(m.flower(...p), x, y, i % 2 ? 11 : 13.5, 40 * t); }).join(''),
    };
  },
  pride: () => ({
    greeting: 'Happy Pride Month!',
    confetti: [m.rainbowFlower(), ...m.RAINBOW.map((color) => m.heart(color, '#fff'))],
    prop:
      line('M0 2L3 -35', '#8a6a4a', 1.5) +
      m.RAINBOW.map((color, i) => { const y = -34 + i * 2.4; return `<path d="M3 ${y}Q8 ${y - 3} 13 ${y}T23 ${y}V${y + 2.6}Q18 ${y + 5.6} 13 ${y + 2.6}T2.800 ${y + 2.6}Z" fill="${color}"/>`; }).join(''),
    headwear: m.RAINBOW.map((color, i) => band(color, 1.5, i * 1.15 - 3)).join('') + put(m.rainbowFlower(), 20, 8, 20, 12),
  }),
  halloween: () => ({
    tall: 16,
    greeting: 'Happy Halloween!',
    confetti: [m.jackOLantern(), m.bat('#5a2f8c'), m.ghost('#fffdf8', '#c9a9b4'), m.star('#f0914a')],
    prop: line('M0 2L2 -22', '#fff6e8', 2) + line('M0 2L2 -22', '#d9b9a0', 0.5) + put(m.jackOLantern(), 2.5, -28, 25, 5),
    headwear:
      shape('M-31 5C-24 -3 24 -3 31 5C22 12 -22 12 -31 5Z', '#3c2160', '#22123a') +
      shape('M-17 3C-13 -10 -9 -22 -2 -31C3 -36 12 -35 17 -29C12 -30 8 -28 8 -24C10 -14 14 -6 17 3C8 7 -8 7 -17 3Z', '#4b2a78', '#22123a') +
      '<path d="M-17 3C-15.700 -1 -14.500 -4.500 -13.200 -8C-5 -5 6 -5 13 -8C14 -4 15.600 -1 17 3C8 7 -8 7 -17 3Z" fill="#f58f35"/>' +
      '<rect x="-4" y="-5.200" width="8" height="8.600" rx="1.200" fill="none" stroke="#f9d56b" stroke-width="1.700"/>' + put(m.star('#f9c46b'), 1, -18, 7, 10) + put(m.star('#f9c46b'), -5, -12, 4),
  }),
  christmas: () => ({
    tall: 13,
    greeting: 'Merry Christmas!',
    confetti: [m.snowflake('#8fb4cd', 12) + m.snowflake('#f4fafd', 6), m.candyCane(), m.ornament(), m.star('#e3b565')],
    prop: put(m.candyCane(), 5, -17, 38, 4),
    headwear:
      shape('M-20 3C-17 -14 -8 -30 6 -31C19 -31 27 -20 28 -9C23 -14 19 -15 16 -13C18 -8 19 -3 20 3C8 -2 -8 -2 -20 3Z', '#c4212d', '#7d1119') +
      line('M8 -24C12 -22 15 -18 16 -13M-10 -13C-6 -18 -1 -21 4 -22', '#96141e', 1) +
      '<circle cx="28" cy="-7" r="5.500" fill="#fffaf0" stroke="#d8cbb8" stroke-width=".7"/>' +
      line('M-21 5Q0 -5 21 5', '#d8cbb8', 9.4) + line('M-21 5Q0 -5 21 5', '#fffaf0', 8) + put(m.holly(), -13, 0, 13, -10),
  }),
};

export const outfitFor = (season: SeasonId): Outfit =>
  season === 'original' ? { picture: '/ivie-poses.webp' } : { picture: `/ivie-${season}.webp`, ...HEADWEAR[season]?.() };
