import * as m from './motifs';

export type SeasonId = 'original' | 'new-year' | 'valentines' | 'easter' | 'mothers-day' | 'pride' | 'halloween' | 'christmas' | 'birthday';

/** What moves behind the page: falling icons, snow, or fireworks. */
export type Effect =
  | { kind: 'fall'; icons: string[]; size: [number, number]; opacity: number }
  | { kind: 'snow'; icons: string[] }
  | { kind: 'fireworks'; colors: string[]; /** Time between rockets; below 1 is faster. */ pace?: number };

export interface SeasonTheme {
  effect: Effect;
  /** Browser toolbar colour on phones. */
  toolbar: string;
  /** CSS `background` values for the page and the landing hero. The original theme keeps styles.css. */
  page?: string;
  hero?: string;
}

/** January first. Months not in the season plan go back to the original theme. */
const CALENDAR: SeasonId[] = [
  'new-year', 'valentines', 'original', 'easter', 'mothers-day', 'pride',
  'original', 'original', 'original', 'halloween', 'original', 'christmas',
];

/** Uses the shop's own calendar (Philippines), whatever the visitor's time zone is. */
export function seasonFor(date: Date): SeasonId {
  const month = Number(new Intl.DateTimeFormat('en-US', { month: 'numeric', timeZone: 'Asia/Manila' }).format(date));
  return CALENDAR[month - 1];
}

/** Preview any theme with ?season=1 … ?season=12 (the month number). */
export function previewSeason(search: string): SeasonId | null {
  return CALENDAR[Number(new URLSearchParams(search).get('season')) - 1] ?? null;
}

/** `birthday` is not in the calendar: only the birthday page asks for it. */
const THEMES: Record<SeasonId, () => SeasonTheme> = {
  original: () => ({
    toolbar: '#F4A94E',
    effect: { kind: 'fall', icons: ['/logo.png'], size: [34, 58], opacity: 0.5 },
  }),

  'new-year': () => {
    const [red, blue, gold] = ['#d2453f', '#3f74c4', '#e9b23c'];
    const items: m.Placed[] = [
      [m.burst(blue, red), 80, 90, 120], [m.sparkler(), 205, 80, 96, 14], [m.streamer(red), 320, 70, 70, 20],
      [m.burst(red, blue), 300, 215, 130], [m.streamer(blue), 170, 215, 72, -24], [m.sparkler(), 50, 260, 96, -18],
      [m.burst(blue, gold), 150, 345, 110], [m.streamer(red), 265, 350, 66, 62], [m.streamer(blue), 25, 370, 60, 10],
      [m.star(blue), 145, 30, 15, 10], [m.star(red), 255, 130, 16], [m.star(gold), 105, 180, 14, 20], [m.star(blue), 345, 310, 15],
      [m.star(red), 90, 320, 13], [m.star(gold), 215, 290, 13, 12], [m.dot(red), 20, 160, 6], [m.dot(blue), 235, 170, 6],
      [m.dot(gold), 340, 140, 7], [m.dot(red), 205, 380, 6], [m.dot(blue), 120, 260, 6], [m.dot(gold), 260, 20, 6],
    ];
    // Printed softly, so the live fireworks stand out against it.
    const pattern = m.tile(360, 400, items, '', 0.42);
    return {
      toolbar: '#f2c14e',
      page: `${pattern}, #fffbf0`,
      hero:
        `radial-gradient(circle at 12% 30%, rgba(250, 190, 150, 0.55), transparent 26%), radial-gradient(circle at 88% 75%, rgba(250, 190, 150, 0.6), transparent 30%), ` +
        `${pattern}, #fff8e6`,
      effect: { kind: 'fireworks', colors: [red, blue, gold, '#2f8a5b', '#e8743b'] },
    };
  },

  valentines: () => ({
    toolbar: '#7a171d',
    page: `${m.tile(180, 128, [
      [m.heartLine('#f8dfe0'), 45, 32, 28], [m.heartLine('#f8dfe0'), 135, 96, 28],
      [m.dot('#fff'), 135, 32, 7], [m.dot('#fff'), 45, 96, 7], [m.dot('#fff'), 0, 0, 7], [m.dot('#fff'), 90, 0, 7],
      [m.dot('#fff'), 0, 64, 7], [m.dot('#fff'), 90, 64, 7],
    ])}, #7a171d`,
    hero: `${m.tile(210, 210, [], m.tartan(210, [
      [105, 74, '#a8202e', 0.35], [0, 34, '#d13a49', 0.55], [0, 5, '#7a171d', 0.8], [-24, 4, '#e0626c', 0.6], [24, 4, '#e0626c', 0.6],
    ]))}, #74131a`,
    effect: {
      kind: 'fall',
      icons: [m.heart('#e0405a', '#fff'), m.heart('#f58ba0', '#fff'), m.heart('#c22640', '#ffd9de')].map(m.iconUri),
      size: [24, 50],
      opacity: 0.92,
    },
  }),

  easter: () => ({
    toolbar: '#e3a9b0',
    page: `${m.tile(192, 192, [], m.gingham(192, 48, ['#dba0ab'], 0.45))}, #f6f3ea`,
    hero: `${m.tile(288, 288, [
      [m.rosebud(), 36, 36, 44, -20], [m.rosebud(), 132, 84, 48, 25], [m.rosebud(), 228, 36, 42, 8], [m.rosebud(), 84, 180, 46, 40],
      [m.rosebud(), 180, 156, 42, -30], [m.rosebud(), 252, 204, 48, 15], [m.rosebud(), 36, 264, 42, 10], [m.rosebud(), 156, 252, 46, -12],
    ], m.gingham(288, 72, ['#cf7480'], 0.48))}, #f9ead6`,
    effect: { kind: 'fall', icons: m.EGG_COLORS.map((c) => m.iconUri(m.egg(c))), size: [30, 52], opacity: 0.95 },
  }),

  'mothers-day': () => ({
    toolbar: '#f79aa9',
    page: `${m.tile(300, 300, [
      [m.loveYouMom(), 78, 78, 100], [m.loveYouMom(), 228, 228, 100],
      [m.heartLine('#a9cbdc', 8), 186, 40, 30, -8], [m.heart('#ef817c'), 252, 62, 28, 8], [m.heartLine('#f3bd2e', 10), 210, 112, 34],
      [m.heart('#a593cf'), 270, 128, 20], [m.heart('#7fc3a5'), 40, 180, 24, -8], [m.heartLine('#f0935c', 8), 106, 196, 30, 6],
      [m.heart('#ef817c'), 62, 246, 28], [m.heart('#a593cf'), 128, 262, 20, 10], [m.heartLine('#a9cbdc', 8), 22, 284, 26],
    ])}, #eeebf7`,
    hero:
      `${m.clouds('top', [['#fbc3cb', 128], ['#f98f9f', 98], ['#fde3e6', 62]])}, ` +
      `${m.clouds('bottom', [['#fbc3cb', 128], ['#f98f9f', 98], ['#fff4f4', 62]])}, #f9e9f1`,
    effect: {
      kind: 'fall',
      icons: [
        m.flower('#f58b8b', '#fbd36b', '#d95c63'), m.flower('#fff', '#f3bd2e', '#f3c6cf'), m.flower('#b8a5e0', '#fbe08a', '#8a72c4'),
        m.tulip('#f28a94', '#f9b6b6'), m.tulip('#f3bd2e', '#fbdc82'),
      ].map(m.iconUri),
      size: [30, 52],
      opacity: 0.95,
    },
  }),

  pride: () => {
    const puff = (x: number, y: number, s: number, color: string) =>
      `<g transform="translate(${x} ${y})scale(${s})" fill="${color}"><circle cx="-90" cy="20" r="60"/><circle cx="-20" cy="-20" r="85"/><circle cx="70" cy="0" r="70"/><circle cx="140" cy="35" r="50"/><rect x="-150" y="20" width="340" height="400" rx="60"/></g>`;
    const sparkles = [[120, 90], [380, 60], [640, 40], [1010, 110], [1290, 70], [1190, 260], [220, 270], [760, 330]]
      .map(([x, y]) => `<path d="M${x} ${y - 11}Q${x} ${y} ${x + 11} ${y}Q${x} ${y} ${x} ${y + 11}Q${x} ${y} ${x - 11} ${y}Q${x} ${y} ${x} ${y - 11}Z" fill="#fff"/>`)
      .join('');
    const arcs = m.RAINBOW.map((c, i) => `<circle cx="700" cy="640" r="${540 - i * 34}" fill="none" stroke="${c}" stroke-width="35" opacity=".85"/>`).join('');
    const sky = '<linearGradient id="s" x2="0" y2="1"><stop stop-color="#6fa6dc"/><stop offset=".35" stop-color="#a5dbe6"/><stop offset=".65" stop-color="#fbc9a4"/><stop offset="1" stop-color="#fcd978"/></linearGradient>';
    return {
      toolbar: '#6fa6dc',
      page: `linear-gradient(#a5dbe6, #fdebb4 28%, #fcd0b0 52%, #f9c2d4 76%, #cdbcf0)`,
      hero: m.scene(
        1400, 640,
        `${sky}<rect width="1400" height="640" fill="url(#s)"/>${arcs}${sparkles}` +
          puff(60, 520, 1.2, '#fbe3a0') + puff(1300, 470, 1.3, '#fbd3dd') + puff(330, 600, 1, '#fbd3dd') + puff(1040, 610, 1.1, '#fdeec2') + puff(690, 640, 1, '#fff1f3'),
        'center top',
      ),
      effect: { kind: 'fall', icons: [m.iconUri(m.rainbowFlower())], size: [28, 54], opacity: 0.95 },
    };
  },

  halloween: () => {
    const white = m.ghost('#fffaf0', '#ecd9cf');
    const purple = '#8d6bb5';
    return {
      toolbar: '#f3a25a',
      page: `${m.tile(320, 340, [
        [white, 60, 70, 84, -8], [white, 225, 160, 92, 10], [white, 75, 250, 78, 6], [m.star('#d3a345'), 150, 40, 20, 12],
        [m.star('#e0557f'), 285, 60, 17], [m.star('#d3a345'), 135, 175, 17, -10], [m.star('#e0557f'), 165, 290, 18, 14], [m.star('#d3a345'), 285, 285, 21],
        [m.dot('#c39a4a'), 215, 60, 8], [m.dot('#c39a4a'), 25, 165, 8], [m.dot('#c39a4a'), 220, 325, 8],
      ])}, #f9d8d7`,
      hero: `${m.tile(320, 320, [
        [m.bat(purple), 60, 60, 54, -8], [m.bat(purple), 220, 100, 54, 10], [m.bat(purple), 120, 200, 54, 6], [m.bat(purple), 280, 260, 54, -10],
        [m.star('#f0914a'), 140, 60, 14], [m.star(purple), 300, 60, 13], [m.star('#f0914a'), 60, 140, 14], [m.star(purple), 140, 300, 13],
        [m.star('#f0914a'), 220, 220, 14], [m.star(purple), 60, 260, 13], [m.star('#f0914a'), 300, 180, 13],
      ], m.gingham(320, 80, ['#b795dc', '#f7a45c'], 0.55))}, #fdf3e4`,
      effect: {
        kind: 'fall',
        icons: [m.jackOLantern(), m.ghost('#fffdf8', '#c9a9b4'), m.jackOLantern(), m.ghost('#f7a8bd', '#c76a86')].map(m.iconUri),
        size: [36, 60],
        opacity: 0.95,
      },
    };
  },

  christmas: () => {
    const gold = '#d9ab62';
    const items: m.Placed[] = [
      [m.bow(), 75, 60, 62], [m.holly(), 215, 55, 58], [m.tree(), 330, 95, 74], [m.candyCane(), 145, 155, 60, 12], [m.ornament(), 250, 170, 50],
      [m.poinsettia(), 60, 225, 78], [m.bow(), 335, 235, 58, 8], [m.gift(), 190, 270, 64, -6], [m.holly(), 65, 345, 56, 10], [m.candyCane(), 300, 340, 60, -16],
      [m.tree(), 165, 380, 66], [m.star(gold), 145, 30, 16, 10], [m.star(gold), 285, 25, 13], [m.star(gold), 30, 140, 15], [m.star(gold), 205, 115, 12, 14],
      [m.star(gold), 130, 230, 14], [m.star(gold), 265, 265, 14, 8], [m.star(gold), 235, 345, 13], [m.star(gold), 110, 295, 12], [m.star(gold), 350, 165, 13],
      [m.dot('#f3e8cf'), 100, 115, 5], [m.dot('#f3e8cf'), 300, 170, 5], [m.dot('#f3e8cf'), 15, 290, 5], [m.dot('#f3e8cf'), 245, 400, 5], [m.dot('#f3e8cf'), 350, 300, 5],
    ];
    return {
      toolbar: '#1c3a26',
      page: `${m.tile(370, 420, items)}, #1c3a26`,
      hero: `${m.tile(370, 420, items)}, #1c3a26`,
      effect: { kind: 'snow', icons: [m.iconUri(m.snowflake('#8fb4cd', 12) + m.snowflake('#f4fafd', 6))] },
    };
  },

  birthday: () => {
    const colors = ['#e9569c', '#f9c43f', '#4aa6d8', '#8a6fd1', '#6cc08b'];
    return {
      toolbar: '#f9b8d0',
      page:
        `${m.bunting(colors)}, ` +
        `${m.tile(240, 240, [
          [m.dot('#fff'), 30, 40, 9], [m.dot('#fff'), 150, 100, 9], [m.dot('#fff'), 90, 190, 9], [m.star('#fff'), 100, 60, 20, 10], [m.heart('#fff'), 200, 30, 20, -8],
          [m.star('#fff'), 210, 170, 18, -12], [m.heart('#fff'), 40, 140, 20, 12], [m.dot('#fff'), 160, 220, 7],
        ], '', 0.65)}, linear-gradient(#ffe3ee, #ffd0e0)`,
      effect: {
        kind: 'fall',
        icons: [...colors.flatMap((c) => [m.streamer(c), m.star(c)]), m.balloon(colors[0]), m.balloon(colors[2]), m.balloon(colors[3]), m.cupcake()].map(m.iconUri),
        size: [20, 44],
        opacity: 0.9,
      },
    };
  },
};

export const themeOf = (id: SeasonId) => THEMES[id]();
