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
  /** Drawn in front of her, in % of the picture. */
  front?: string;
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

/** A striped party hat, tilted to one side of her bun. */
const partyHat = (base: string, edge: string, wide: string, thin: string, pompom: m.Motif) => {
  const cone = 'M-9 0Q0 3.5 9 0L0 -25Z';
  return (
    `<g transform="translate(17 3)rotate(24)"><clipPath id="party"><path d="${cone}"/></clipPath>${shape(cone, base, edge)}` +
    `<g clip-path="url(#party)">${line('M-12 -1L12 -7M-12 -9L12 -15M-12 -17L12 -23', wide, 2.6)}${line('M-12 -5L12 -11M-12 -13L12 -19', thin, 1.6)}</g>` +
    `${put(pompom, 0, -26, 15)}<circle cy="-26" r="2.6" fill="#fff"/>${line('M-9 0Q0 3.5 9 0', '#fff', 2.2)}</g>`
  );
};

const HEADWEAR: Partial<Record<SeasonId, () => Omit<Outfit, 'picture'>>> = {
  'new-year': () => {
    const [red, blue, gold] = ['#d2453f', '#2b5fb0', '#f3c44f'];
    return {
      tall: 6,
      greeting: 'Happy New Year!',
      confetti: [m.star(gold), m.burst(red, blue), m.star(red), m.streamer(blue), m.star(blue), m.burst(blue, gold)],
      prop: put(m.sparkler(), 1, -18, 42, 6),
      headwear: partyHat(gold, '#8a5a12', red, blue, m.burst(red, gold)),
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

/* ---------- Ivie's birthday page: every girl has her own outfit ---------- */

const balloon = (x: number, y: number, color: string, turn: number) =>
  line(`M0 0Q${x * 0.9} ${y * 0.45} ${x} ${y + 13}`, '#a06a7c', 0.5) + put(m.balloon(color), x, y, 30, turn);

/** One half, and its mirror image around `axis`. */
const both = (axis: number, half: string) => `${half}<g transform="translate(${2 * axis} 0)scale(-1 1)">${half}</g>`;

/** Her hand in its cuff, holding the left side of something. */
const HAND =
  shape('M31 121C34 119.800 38 120.500 39.300 122.300C40.300 123.800 39.800 125 38.600 125.400C39.400 126.800 38.400 128.300 36.900 128.300C36.400 129.700 34.500 130.200 32.500 129.600L29 128Z', '#fdd3b0', '#9c5138') +
  line('M38.600 125.400C37.500 125.700 36.400 125.600 35.400 125.200M36.900 128.300C36 128.400 35.200 128.200 34.500 127.800', '#9c5138', 0.5) +
  shape('M25.500 118.500C27 117 30.500 117.500 32 119.500C33.800 122.500 33.800 127.500 32 131C30.500 133 27.500 133.300 26 132C28 127.500 27.800 122.500 25.500 118.500Z', '#fff4f2', '#c58a98') +
  line('M28.200 119.500C30 123 30 128 28.600 131.500M30.400 119.800C31.900 123 31.900 127.600 30.600 130.800', '#e6c3cb', 0.5);

/** The cake, her sleeves and her hands. It continues below the picture, where the `cake` pose makes room for it. */
const holdingCake = () => {
  const [pink, edge] = ['#e96a8d', '#6b2a33'];
  const heartsOn = (list: [number, number, boolean][]) => list.map(([x, y, dark]) => put(m.heart(dark ? '#b32347' : '#fff'), x, y, 2.6)).join('');
  const drips = (left: number, right: number, y: number, n: number) => {
    const w = (right - left) / n;
    return `M${left} ${y}V${y + 3}` + Array.from({ length: n }, (_, i) => `q${w / 2} ${i % 2 ? 3.4 : 5.6} ${w} 0`).join('') + `V${y}Z`;
  };
  const candle = (x: number, color: string) =>
    `<rect x="${x - 1}" y="87" width="2" height="9" rx=".6" fill="${color}"/>${line(`M${x - 1} 91.5L${x + 1} 90M${x - 1} 94.5L${x + 1} 93`, '#fff', 0.6)}${line(`M${x} 87V85.8`, '#5a3a2a', 0.4)}` +
    `<g class="flame" style="transform-origin:${x}px 86px"><circle cx="${x}" cy="84" r="3.4" fill="#ffd76a" opacity=".35"/><path d="M${x} 80.500C${x + 2.4} 83.500 ${x + 1.7} 86 ${x} 86C${x - 1.7} 86 ${x - 2.4} 83.500 ${x} 80.500Z" fill="#ffb02e"/><path d="M${x} 83C${x + 1.1} 84.500 ${x + 0.8} 86 ${x} 86C${x - 0.8} 86 ${x - 1.1} 84.500 ${x} 83Z" fill="#fff3b8"/></g>` +
    `<path class="smoke" d="M${x} 85C${x - 2} 82 ${x + 2} 80 ${x} 77C${x - 1.5} 75 ${x + 1} 73.500 ${x} 72" fill="none" stroke="#a99aa8" stroke-width=".9" stroke-linecap="round"/>`;
  return (
    // Her body below the picture
    `<path d="M28.300 97H78.700V135H28.300Z" fill="${pink}"/>` +
    // The cake
    `<ellipse cx="53" cy="125.500" rx="27" ry="3.600" fill="#fff" stroke="#d9a0b0" stroke-width=".7"/>` +
    shape('M34 109V123Q53 127.500 72 123V109Z', '#ffd9e5', '#c9708c') + shape(drips(34, 72, 108.500, 7), '#fff', '#e0a3b5') +
    shape('M34 109Q53 104.500 72 109Q53 113 34 109Z', '#fff', '#e0a3b5') +
    shape('M41 97V109Q53 112 65 109V97Z', '#fff0c9', '#cf9d4e') + shape(drips(41, 65, 96.800, 5), '#f58fb1', '#c9557c') +
    shape('M41 97Q53 93.500 65 97Q53 100 41 97Z', '#f58fb1', '#c9557c') +
    [47, 53, 59].map((x, i) => candle(x, ['#8a6fd1', '#e9569c', '#4aa6d8'][i])).join('') +
    `<text x="53" y="121.300" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="7.200" letter-spacing=".6" fill="#c2367f">IVIE</text>` +
    [36, 41.7, 47.4, 53, 58.6, 64.300, 70].map((x, i) => `<circle cx="${x}" cy="${124 + 1.6 * (1 - ((x - 53) / 17) ** 2)}" r="1.700" fill="${i % 2 ? '#fff' : '#f58fb1'}" stroke="#d9819c" stroke-width=".35"/>`).join('') +
    // Her arms, with her hands on the plate
    both(
      53,
      shape('M27.500 97C20 99 14.500 108 14 118C13.700 127 18 132 24 132C28 132 31 130 33 127L28.500 118.500C29.500 112 29.500 105 30 98Z', pink, edge) +
      heartsOn([[22, 107, false], [18.500, 117, true], [25.500, 115, true], [22.500, 125, false]]) +
      HAND,
    )
  );
};

const giftBox = () =>
  shape('M37 91H71V101H37Z', '#9fd8e8', '#3f86a0') + shape('M35 86H73V92H35Z', '#bfe8f2', '#3f86a0') + '<path d="M51 86H57V101H51Z" fill="#e9569c"/>' +
  shape('M54 86C49 77 38 78 41 83.500C43 86.500 49 86.500 54 86ZM54 86C59 77 70 78 67 83.500C65 86.500 59 86.500 54 86Z', '#f07fb0', '#b3336f') + '<circle cx="54" cy="85.500" r="2.300" fill="#e9569c" stroke="#b3336f" stroke-width=".6"/>' +
  both(54, `<g transform="translate(3.500 -30)">${HAND}</g>`);

const crown = () =>
  shape('M-15 3L-18 -13L-8 -6L0 -19L8 -6L18 -13L15 3Q0 -2 -15 3Z', '#f9cf57', '#a8741a') + line('M-14.500 0Q0 -5 14.500 0', '#fff0b3', 1.2) +
  [[-18, -14, '#e9569c'], [0, -20, '#e9569c'], [18, -14, '#e9569c']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="2.200" fill="${c}" stroke="#a8741a" stroke-width=".5"/>`).join('') +
  put(m.heart('#e9569c'), 0, -7, 6) + put(m.dot('#8a6fd1'), -9, -3.5, 3) + put(m.dot('#8a6fd1'), 9, -3.5, 3);

const confetti = [m.heart('#e9569c', '#fff'), m.balloon('#8a6fd1'), m.star('#f9c43f'), m.balloon('#e9569c'), m.cupcake(), m.star('#4aa6d8')];

export const BIRTHDAY = {
  cake: { picture: '/ivie-valentines.webp', tall: 10, confetti, headwear: `<g transform="translate(0 -12)">${crown()}</g>`, front: holdingCake() },
  cheer: { picture: '/ivie-mothers-day.webp', tall: 6, confetti, headwear: partyHat('#f9cf57', '#8a5a12', '#e9569c', '#8a6fd1', m.burst('#e9569c', '#f9cf57')) },
  gift: { picture: '/ivie-pride.webp', tall: 6, confetti, headwear: partyHat('#7cc9e6', '#2f6f8c', '#fff', '#e9569c', m.burst('#4aa6d8', '#e9569c')), front: giftBox() },
  balloons: {
    picture: '/ivie-pride.webp', tall: 6, confetti,
    headwear: partyHat('#f58fb1', '#9c3a5d', '#fff', '#f9cf57', m.burst('#e9569c', '#f9cf57')),
    prop: balloon(2, -50, '#4aa6d8', -8) + balloon(21, -47, '#f9c43f', 12) + balloon(12, -62, '#e9569c', 2),
  },
  joy: { picture: '/ivie-mothers-day.webp', tall: 6, confetti, headwear: partyHat('#b79ae8', '#553a93', '#fff', '#f9cf57', m.burst('#8a6fd1', '#f9cf57')) },
} satisfies Record<string, Outfit>;

export const outfitFor = (season: SeasonId): Outfit => {
  if (season === 'original') return { picture: '/ivie-poses.webp' };
  if (season === 'birthday') return BIRTHDAY.cheer;
  return { picture: `/ivie-${season}.webp`, ...HEADWEAR[season]?.() };
};
