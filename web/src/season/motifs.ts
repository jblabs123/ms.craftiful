/**
 * Hand-drawn vector motifs for the seasonal themes. Each one is SVG markup centred on 0,0 inside a
 * 100 x 100 box, so the same drawing works as a falling icon and inside a background pattern.
 */
export type Motif = string;

const INK = '#2b1a1f';

const around = (n: number, draw: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => `<g transform="rotate(${(360 / n) * i})">${draw(i)}</g>`).join('');

const stroke = (d: string, color: string, width: number, extra = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;

const HEART = 'M0 40C-54 4 -44 -36 -21 -36C-9 -36 0 -26 0 -17C0 -26 9 -36 21 -36C44 -36 54 4 0 40Z';
export const heart = (fill: string, edge = 'none') =>
  `<path d="${HEART}" fill="${fill}" stroke="${edge}" stroke-width="5" stroke-linejoin="round"/>` +
  stroke('M-31 -10C-31 -20 -26 -25 -19 -25', '#fff', 5, 'opacity=".6"');
export const heartLine = (color: string, width = 6) => stroke(HEART, color, width);

export const dot = (color: string) => `<circle r="40" fill="${color}"/>`;

export const star = (color: string) => {
  const points = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 19 : 44;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    return `${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}`;
  });
  return `<polygon points="${points.join(' ')}" fill="${color}" stroke="${color}" stroke-width="5" stroke-linejoin="round"/>`;
};

/* ---------- New Year ---------- */
export const burst = (a: string, b: string) =>
  around(16, (i) =>
    i % 2
      ? stroke('M0 -12V-32', b, 3) + `<circle cy="-41" r="2.5" fill="${b}"/>`
      : stroke('M0 -10V-44', a, 3.4),
  );
export const streamer = (color: string) =>
  stroke('M-12 -44C22 -38 20 -24 -6 -20C-30 -15 -22 0 4 2C30 5 24 20 0 22C-20 25 -16 38 8 44', color, 7);
export const sparkler = () =>
  stroke('M0 -14V46', '#6d5b4b', 4) + `<g transform="translate(0 -20)scale(.62)">${burst('#e9b23c', '#f5cf6b')}</g>`;

/* ---------- Easter and spring ---------- */
export const EGG_COLORS: [string, string, string][] = [
  ['#f7a8bd', '#fff4d6', '#d9587f'],
  ['#a9d8c2', '#fffbe8', '#4d9a7c'],
  ['#fbd876', '#ffffff', '#e58b57'],
  ['#c3b1ea', '#fdeaf3', '#7d5fc0'],
  ['#9fd0ee', '#fff7dc', '#3f86b8'],
];
export const egg = ([base, band, accent]: [string, string, string]) => {
  const id = `egg${base.slice(1)}`;
  const d = 'M0 -44C22 -44 34 -8 34 12C34 32 19 44 0 44C-19 44 -34 32 -34 12C-34 -8 -22 -44 0 -44Z';
  const dots = [-24, -8, 8, 24].map((x) => `<circle cx="${x}" cy="-18" r="4" fill="${accent}"/>`).join('');
  return (
    `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${base}"/><g clip-path="url(#${id})">` +
    `<path d="M-40 -6H40V18H-40Z" fill="${band}"/>` +
    stroke('M-40 12L-30 0L-20 12L-10 0L0 12L10 0L20 12L30 0L40 12', accent, 5) +
    `${dots}${stroke('M-40 30Q-30 24 -20 30T0 30T20 30T40 30', band, 5)}</g>` +
    `<path d="${d}" fill="none" stroke="${accent}" stroke-width="3"/>`
  );
};
export const rosebud = () =>
  stroke('M2 44C-4 26 0 14 0 0', '#6f7f4f', 4) +
  '<path d="M-1 28C-22 28 -30 16 -32 4C-16 4 -4 12 -1 28Z" fill="#7d8f5b"/><path d="M0 18C6 2 18 -2 30 -2C30 12 18 20 0 18Z" fill="#93a56d"/>' +
  '<path d="M0 -42C16 -38 20 -22 15 -10C10 0 -10 0 -15 -10C-20 -22 -16 -38 0 -42Z" fill="#cf6c81"/>' +
  '<path d="M-15 -26C-4 -30 6 -22 4 -2C-10 0 -18 -8 -15 -26Z" fill="#e58fa0"/>' +
  stroke('M2 -34C10 -30 12 -20 8 -12', '#a94560', 3);

/* ---------- Mother's Day ---------- */
export const flower = (petal: string, centre: string, vein: string) =>
  around(6, () => `<ellipse cy="-27" rx="13.5" ry="19" fill="${petal}"/>${stroke('M0 -18V-32', vein, 2.5)}`) +
  `<circle r="12" fill="${centre}"/>`;
export const tulip = (petal: string, light: string) =>
  stroke('M0 46V4', '#5f9484', 5) +
  '<path d="M0 40C-20 36 -26 22 -26 10C-10 14 -1 24 0 40Z" fill="#79ab9b"/><path d="M0 34C16 30 24 20 24 8C10 10 1 20 0 34Z" fill="#94c0b1"/>' +
  `<path d="M-24 -38C-14 -34 -8 -28 0 -44C8 -28 14 -34 24 -38C30 -10 18 8 0 8C-18 8 -30 -10 -24 -38Z" fill="${petal}"/>` +
  `<path d="M0 -44C12 -28 12 -6 0 8C-12 -6 -12 -28 0 -44Z" fill="${light}"/>`;
/** "love you mom", lettered as strokes so it needs no font. Wider than the usual box (about 130 x 110). */
export const loveYouMom = () => {
  const letters: [string, number, number, string][] = [
    ['M0 0V24H13', -58, -50, '#a593cf'],
    ['M9 6A8 9 0 1 0 9.1 6', -34, -48, '#93cfcd'],
    ['M0 0L8 23L17 0', -8, -49, '#7fc3a5'],
    ['M1 14H17C17 3 1 3 1 14C1 26 13 26 17 21', 19, -50, '#ef817c'],
    ['M0 0L8 12M17 0L4 28', -40, -10, '#f0935c'],
    ['M9 3A8 9 0 1 0 9.1 3', -14, -8, '#f3bd2e'],
    ['M0 2V14C0 24 14 24 15 14V2V21', 14, -9, '#a9cbdc'],
    ['M0 24L3 0L12 14L21 0L24 24', -56, 28, '#7fc3a5'],
    ['M9 5A8 9 0 1 0 9.1 5', -18, 28, '#a593cf'],
    ['M0 24L3 0L12 14L21 0L24 24', 10, 28, '#ef817c'],
  ];
  return letters.map(([d, x, y, c]) => `<g transform="translate(${x} ${y})">${stroke(d, c, 5.5)}</g>`).join('');
};

/* ---------- Pride ---------- */
export const RAINBOW = ['#f0524f', '#f98e3c', '#fbcf3f', '#5cbf72', '#3f9fe0', '#9a62d3'];
export const rainbowFlower = () =>
  around(6, (i) => `<ellipse cy="-26" rx="14.5" ry="20" fill="${RAINBOW[i]}" stroke="#fff" stroke-width="2.5"/>`) +
  '<circle r="12" fill="#fff6d8" stroke="#fff" stroke-width="2"/><circle r="7" fill="#fbcf3f"/>';

/* ---------- Halloween ---------- */
export const ghost = (body: string, edge: string) =>
  `<path d="M0 -45C22 -45 28 -26 29 -6C30 14 34 28 42 42C32 46 28 36 20 38C13 40 12 47 3 46C-5 45 -7 37 -15 39C-23 41 -26 47 -36 42C-29 26 -30 10 -29 -6C-28 -26 -22 -45 0 -45Z" fill="${body}" stroke="${edge}" stroke-width="3" stroke-linejoin="round"/>` +
  `<ellipse cx="-9" cy="-21" rx="4" ry="6.5" fill="${INK}"/><ellipse cx="10" cy="-21" rx="4" ry="6.5" fill="${INK}"/>` +
  `<path d="M-6 -9H8C7 1 -5 1 -6 -9Z" fill="${INK}"/><circle cx="-18" cy="-10" r="4.5" fill="#f08fa6" opacity=".75"/><circle cx="19" cy="-10" r="4.5" fill="#f08fa6" opacity=".75"/>`;
export const jackOLantern = () =>
  stroke('M0 -26C-1 -36 4 -42 10 -44', '#6b4a2e', 9) +
  '<ellipse cx="-24" cy="6" rx="20" ry="29" fill="#e5762a"/><ellipse cx="24" cy="6" rx="20" ry="29" fill="#e5762a"/>' +
  '<ellipse cx="-11" cy="6" rx="19" ry="32" fill="#f0883a"/><ellipse cx="11" cy="6" rx="19" ry="32" fill="#f0883a"/><ellipse cy="6" rx="12" ry="33" fill="#f79a4b"/>' +
  `<path d="M-26 2L-17 -13L-9 2ZM26 2L17 -13L9 2ZM-4 9L0 2L4 9ZM-28 12C-20 17 20 17 28 12C24 31 12 33 7 32V26H0V33C-14 33 -25 28 -28 12Z" fill="${INK}"/>`;
export const bat = (color: string) =>
  `<path d="M-6 -12L-3 -5H3L6 -12L10 -2C20 -18 34 -20 47 -16C40 -8 41 0 42 8C34 3 28 4 24 11C17 5 11 8 0 20C-11 8 -17 5 -24 11C-28 4 -34 3 -42 8C-41 0 -40 -8 -47 -16C-34 -20 -20 -18 -10 -2Z" fill="${color}"/>`;

/* ---------- Christmas ---------- */
export const snowflake = (color: string, width = 6) =>
  around(6, () => stroke('M0 0V-42M0 -24L-11 -34M0 -24L11 -34', color, width));
export const bow = () =>
  '<path d="M-3 2C-14 16 -20 28 -32 38L-19 37L-14 45C-6 32 0 18 3 4ZM3 2C14 16 20 28 32 38L19 37L14 45C6 32 0 18 -3 4Z" fill="#a51f26"/>' +
  '<path d="M0 -4C-12 -24 -32 -30 -44 -26C-47 -12 -44 6 -38 12C-24 12 -10 6 0 -4ZM0 -4C12 -24 32 -30 44 -26C47 -12 44 6 38 12C24 12 10 6 0 -4Z" fill="#c9303a"/>' +
  stroke('M-10 -6L-32 -14M10 -6L32 -14', '#8a161d', 3) +
  '<rect x="-9" y="-13" width="18" height="19" rx="6" fill="#a51f26"/>';
export const holly = () =>
  ['rotate(-62)', 'rotate(62) scale(-1 1)']
    .map(
      (t) =>
        `<g transform="${t}"><path d="M0 0C-8 -6 -14 -8 -11 -15C-18 -20 -15 -25 -10 -28C-13 -37 -6 -38 0 -48C6 -38 13 -37 10 -28C15 -25 18 -20 11 -15C14 -8 8 -6 0 0Z" fill="#5f8a55"/>${stroke('M0 -4V-38', '#a9c795', 2.5)}</g>`,
    )
    .join('') + '<circle cx="-9" cy="6" r="10" fill="#c9303a"/><circle cx="10" cy="5" r="10" fill="#d8434b"/><circle cx="1" cy="19" r="10" fill="#b3242d"/>';
export const candyCane = () => {
  const d = 'M-12 44V-18C-12 -44 26 -44 26 -18V-10';
  return stroke(d, '#fbf1e2', 14) + `<path d="${d}" fill="none" stroke="#c9303a" stroke-width="14" stroke-dasharray="8 10"/>`;
};
export const tree = () =>
  '<rect x="-6" y="32" width="12" height="13" fill="#a36a3c"/><path d="M0 -36L15 -12H8L23 11H14L31 34H-31L-14 11H-23L-8 -12H-15Z" fill="#5f8a55"/>' +
  stroke('M-9 -12Q4 -4 13 -12M-15 11Q4 20 20 9M-24 31Q4 36 26 28', '#f3e3bd', 3) +
  `<g transform="translate(0 -38)scale(.24)">${star('#e3b565')}</g>`;
export const ornament = () =>
  stroke('M0 -34V-45', '#e3b565', 3) +
  '<rect x="-7" y="-36" width="14" height="10" rx="2" fill="#e3b565"/><circle cy="8" r="34" fill="#b3242d"/><path d="M-33 0H33V16H-33Z" fill="#fbf1e2"/>' +
  stroke('M-30 11L-20 4L-10 11L0 4L10 11L20 4L30 11', '#2f6a42', 4);
export const gift = () =>
  '<rect x="-34" y="-12" width="68" height="54" rx="3" fill="#f4e6cb"/><rect x="-38" y="-22" width="76" height="16" rx="3" fill="#fbf1e2"/>' +
  '<rect x="-7" y="-22" width="14" height="64" fill="#c9303a"/><path d="M0 -22C-10 -44 -32 -44 -28 -30C-26 -22 -12 -21 0 -22ZM0 -22C10 -44 32 -44 28 -30C26 -22 12 -21 0 -22Z" fill="#c9303a"/>';
export const poinsettia = () =>
  around(6, () => '<path d="M0 0C-17 -16 -13 -34 0 -47C13 -34 17 -16 0 0Z" fill="#a51f26"/>') +
  `<g transform="rotate(30)scale(.68)">${around(6, () => '<path d="M0 0C-17 -16 -13 -34 0 -47C13 -34 17 -16 0 0Z" fill="#d3434a"/>')}</g>` +
  '<circle r="7" fill="#e3b565"/><circle cx="-6" cy="-5" r="3" fill="#8aa35b"/><circle cx="6" cy="5" r="3" fill="#8aa35b"/>';

/* ---------- Birthday ---------- */
export const balloon = (color: string) =>
  `<path d="M0 30L-6 41H6Z" fill="${color}"/><path d="M0 -45C22 -45 32 -28 32 -10C32 12 14 32 0 32C-14 32 -32 12 -32 -10C-32 -28 -22 -45 0 -45Z" fill="${color}"/>` +
  '<path d="M0 -45C22 -45 32 -28 32 -10C32 12 14 32 0 32C22 10 22 -28 0 -45Z" fill="#000" opacity=".07"/>' +
  stroke('M-20 -12C-20 -24 -14 -32 -7 -34', '#fff', 5, 'opacity=".7"');
export const cupcake = () =>
  '<path d="M-26 6H26L18 44H-18Z" fill="#8a6fd1"/>' + stroke('M-13 10L-9 41M0 10V41M13 10L9 41', '#b7a3e6', 4) +
  '<path d="M-32 8C-38 -6 -26 -14 -20 -14C-20 -28 -6 -34 0 -34C6 -34 20 -28 20 -14C26 -14 38 -6 32 8C20 14 -20 14 -32 8Z" fill="#f9a8c4"/>' +
  stroke('M-22 -4C-8 2 8 2 20 -12', '#fff', 4, 'opacity=".7"') + '<circle cy="-36" r="8" fill="#e0405a"/>';
/** A string of little flags along the top edge. */
export const bunting = (colors: string[]) => {
  const w = 60 * colors.length;
  const at = (x: number) => 8 + 30 * (1 - ((2 * x) / w - 1) ** 2);
  const flags = colors.map((color, i) => {
    const [a, b] = [60 * i + 7, 60 * i + 53];
    return `<path d="M${a} ${at(a)}L${b} ${at(b)}L${(a + b) / 2} ${(at(a) + at(b)) / 2 + 46}Z" fill="${color}"/>`;
  });
  const string = Array.from({ length: 25 }, (_, i) => `${(w * i) / 24} ${at((w * i) / 24)}`).join('L');
  return `${cssUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="90">${stroke(`M${string}`, '#a06a7c', 3)}${flags.join('')}</svg>`)} 50% 0 / ${w}px 90px repeat-x`;
};

/* ---------- Building blocks ---------- */
const uri = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;
const cssUrl = (svg: string) => `url("${uri(svg)}")`;

export const iconUri = (motif: Motif) =>
  uri(`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="-50 -50 100 100">${motif}</svg>`);

/** [motif, x, y, size in px, rotation] */
export type Placed = [Motif, number, number, number, number?];

/** A repeating tile. Items crossing an edge are repeated on the other side so the seam never shows. */
export function tile(w: number, h: number, items: Placed[], under = '', opacity = 1) {
  const body = items
    .flatMap(([motif, x, y, size, rot = 0]) => {
      const r = size * 0.75;
      const xs = [x, ...(x < r ? [x + w] : []), ...(x > w - r ? [x - w] : [])];
      const ys = [y, ...(y < r ? [y + h] : []), ...(y > h - r ? [y - h] : [])];
      return xs.flatMap((px) =>
        ys.map((py) => `<g transform="translate(${px} ${py})rotate(${rot})scale(${size / 100})">${motif}</g>`),
      );
    })
    .join('');
  return `${cssUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${under}<g opacity="${opacity}">${body}</g></svg>`)} 0 0 / ${w}px ${h}px`;
}

/** Woven check: a half-cell stripe each way per cell, cycling through the colours; darker where they cross. */
export function gingham(size: number, cell: number, colors: string[], opacity: number) {
  let out = '';
  for (let i = 0; i * cell < size; i++) {
    const paint = `fill="${colors[i % colors.length]}" opacity="${opacity}"`;
    out += `<rect x="${i * cell}" width="${cell / 2}" height="${size}" ${paint}/><rect y="${i * cell}" width="${size}" height="${cell / 2}" ${paint}/>`;
  }
  return out;
}

/** Diagonal tartan. bands: [offset, width, colour, opacity] */
export function tartan(size: number, bands: [number, number, string, number][]) {
  let out = '';
  for (const [offset, width, color, opacity] of bands) {
    for (const k of [-2, -1, 0, 1]) {
      const a = k * size + offset;
      const line = (d: string) => `<path d="${d}" stroke="${color}" stroke-width="${width}" opacity="${opacity}"/>`;
      out += line(`M${a - size} ${-size}L${a + 2 * size} ${2 * size}`);
      out += line(`M${a + 2 * size} ${-size}L${a - size} ${2 * size}`);
    }
  }
  return out;
}

/** A full picture that fills its box (used for heroes). */
export const scene = (w: number, h: number, body: string, position = 'center') =>
  `${cssUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)} ${position} / cover no-repeat`;

/** A strip of paper-cut clouds along the top or bottom edge. */
export function clouds(edge: 'top' | 'bottom', layers: [string, number][]) {
  const w = 480;
  const h = 130;
  const bumps = [[0, 46], [70, 58], [150, 44], [225, 62], [310, 48], [390, 60], [480, 46]];
  const body = layers
    .map(([color, depth], i) => {
      const shift = i * 55;
      const circles = [-w, 0, w]
        .flatMap((o) => bumps.map(([x, r]) => `<circle cx="${x + o + shift}" cy="${depth - r}" r="${r}"/>`))
        .join('');
      return `<g fill="${color}">${circles}</g>`;
    })
    .join('');
  const flip = edge === 'bottom' ? ` transform="translate(0 ${h})scale(1 -1)"` : '';
  return `${cssUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g${flip}>${body}</g></svg>`)} 0 ${edge === 'top' ? '0' : '100%'} / ${w}px ${h}px repeat-x`;
}
