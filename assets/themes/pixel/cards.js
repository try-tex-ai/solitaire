// Pixel Quest theme card artwork, returned as SVG strings.
//
// All artwork in this folder is original work made for this project.
// No third-party art, images, or fonts are used.
//
// Everything is drawn on a 50 x 70 logical pixel grid (each pixel is five SVG
// units), with neighbouring pixels merged into runs so the markup stays small.
// Nothing here touches the page or uses ids, fonts, images or external files.

const WIDTH = 250;
const HEIGHT = 350;
const CELL = 5;

const RANK_NAMES = [
  'Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King',
];

const NAVY = '#182443';
const NAVY_DEEP = '#0d1630';
const GOLD = '#ffd048';
const GOLD_DARK = '#c9861d';
const PARCHMENT = '#fff6d8';

const SUIT_RED = '#d6283d';
const SUIT_RED_LIGHT = '#e57582';
const SUIT_RED_DARK = '#891a27';
const SUIT_DARK = '#111b31';
const SUIT_DARK_LIGHT = '#2d4781';
const SUIT_DARK_DARK = '#090f1b';

const SUITS = {
  hearts: {
    color: SUIT_RED,
    light: SUIT_RED_LIGHT,
    dark: SUIT_RED_DARK,
    bitmap: [
      '........',
      '..XX.XX.',
      '.XX.XXXX',
      'XXXXXXXX',
      'XXXXXXXX',
      '.XXXXXX.',
      '..XXXX..',
      '...XX...',
    ],
  },
  diamonds: {
    color: SUIT_RED,
    light: SUIT_RED_LIGHT,
    dark: SUIT_RED_DARK,
    bitmap: [
      '...XX...',
      '..XXXX..',
      '.XX.XXX.',
      'XXX.XXXX',
      'XXXXXXXX',
      '.XXXXXX.',
      '..XXXX..',
      '...XX...',
    ],
  },
  clubs: {
    color: SUIT_DARK,
    light: SUIT_DARK_LIGHT,
    dark: SUIT_DARK_DARK,
    bitmap: [
      '..XXXX..',
      '.XXXXXX.',
      '.XX.XXX.',
      'XX.XX.XX',
      'XXXXXXXX',
      '.XXXXXX.',
      '..XXXX..',
      '...XX...',
    ],
  },
  spades: {
    color: SUIT_DARK,
    light: SUIT_DARK_LIGHT,
    dark: SUIT_DARK_DARK,
    bitmap: [
      '...XX...',
      '..XXXX..',
      '.XX.XXX.',
      'XXX.XXXX',
      'XXXXXXXX',
      '.XXXXXX.',
      '...XX...',
      '..XXXX..',
    ],
  },
};

const RANK_GLYPHS = {
  1: [
    '...XX...',
    '..XXXX..',
    '.XXXXXX.',
    'XX...XX.',
    'XX...XX.',
    'XXXXXXX.',
    'XX...XX.',
    'XX...XX.',
    'XX...XX.',
    '........',
  ],
  2: [
    '.XXXXX..',
    'XX...XX.',
    '.....XX.',
    '....XX..',
    '...XX...',
    '..XX....',
    '.XX.....',
    'XX......',
    'XXXXXXX.',
    '........',
  ],
  3: [
    '.XXXXX..',
    'XX...XX.',
    '.....XX.',
    '..XXXX..',
    '.....XX.',
    '.....XX.',
    '.....XX.',
    'XX...XX.',
    '.XXXXX..',
    '........',
  ],
  4: [
    '....XX..',
    '...XXX..',
    '..XXXX..',
    '.XX.XX..',
    'XX..XX..',
    'XXXXXXX.',
    '....XX..',
    '....XX..',
    '....XX..',
    '........',
  ],
  5: [
    'XXXXXXX.',
    'XX......',
    'XX......',
    'XXXXXX..',
    '.....XX.',
    '.....XX.',
    '.....XX.',
    'XX...XX.',
    '.XXXXX..',
    '........',
  ],
  6: [
    '..XXXX..',
    '.XX.....',
    'XX......',
    'XXXXXX..',
    'XX...XX.',
    'XX...XX.',
    'XX...XX.',
    'XX...XX.',
    '.XXXXX..',
    '........',
  ],
  7: [
    'XXXXXXX.',
    '.....XX.',
    '....XX..',
    '....XX..',
    '...XX...',
    '...XX...',
    '..XX....',
    '..XX....',
    '..XX....',
    '........',
  ],
  8: [
    '.XXXXX..',
    'XX...XX.',
    'XX...XX.',
    '.XXXXX..',
    'XX...XX.',
    'XX...XX.',
    'XX...XX.',
    'XX...XX.',
    '.XXXXX..',
    '........',
  ],
  9: [
    '.XXXXX..',
    'XX...XX.',
    'XX...XX.',
    'XX...XX.',
    '.XXXXXX.',
    '.....XX.',
    '.....XX.',
    '....XX..',
    '.XXXX...',
    '........',
  ],
  10: [
    '.X...XX.',
    'XX..X..X',
    '.X..X..X',
    '.X..X..X',
    '.X..X..X',
    '.X..X..X',
    '.X..X..X',
    '.X..X..X',
    'XXX..XX.',
    '........',
  ],
  11: [
    '....XXXX',
    '....XX..',
    '....XX..',
    '....XX..',
    '....XX..',
    '....XX..',
    '....XX..',
    'XX..XX..',
    '.XXXX...',
    '........',
  ],
  12: [
    '..XXXX..',
    '.XX..XX.',
    'XX....XX',
    'XX....XX',
    'XX....XX',
    'XX....XX',
    'XX..XXXX',
    '.XX..XX.',
    '..XXXX.X',
    '........',
  ],
  13: [
    'XX...XX.',
    'XX..XX..',
    'XX.XX...',
    'XXXX....',
    'XXXX....',
    'XX.XX...',
    'XX..XX..',
    'XX...XX.',
    'XX...XX.',
    '........',
  ],
};

// Court heroes use a shared 25 x 34 pixel canvas. Letters select a palette.
const c = (line) => {
  if (line.length > 25) throw new Error(`Pixel row is ${line.length} wide: ${line}`);
  const pad = 25 - line.length;
  const left = Math.floor(pad / 2);
  return `${'.'.repeat(left)}${line}${'.'.repeat(pad - left)}`;
};

const KING = [
  c('G.G.G.G'),
  c('GGGGGGG'),
  c('GGYGYGYGG'),
  c('GGGGGGGGG'),
  c('ggGGGGGgg'),
  c('OOOOOOOOOOO'),
  c('OHHHSSSSSHHHO'),
  c('OHHSSSSSSSHHO'),
  c('OSSESSSSESSO'),
  c('OSSSSSSSSSSSO'),
  c('OSSSDDSSSSO'),
  c('OSDDDDDDDSO'),
  c('ODDDDDDDDDO'),
  c('OQQQQQQQQQQQQQQQQQO'),
  c('OQQQRRRRRRRRRRRRRQQQO'),
  c('OQQRRRRRGGGGGRRRRRQQO'),
  c('OQRRRRRRGGGGGRRRRRRRQO'),
  c('OQRRRRRGGGGGGGRRRRRQO'),
  c('OQRRRRRGGYGYGGRRRRRQO'),
  c('OQRRRRRRGGGGGRRRRRRQO'),
  c('OQRRRRRRRRRRRRRRRRRQO'),
  c('OQRRRRRRRRRRRRRRRQO'),
  c('OQQRRRRRRRRRRRRRQQO'),
  c('OQQRRRRRRRRRRRQQO'),
  c('OQQRRRRRRRRRQQO'),
  c('OQQRRRRRRRQQO'),
  c('OQQRRRRRQQO'),
  c('OQRRRRRQO'),
  c('OObbbbbbbbbOO'),
  c('OObbbGGGGGbbbOO'),
  c('ObbbGGGGGGGGbbbO'),
  c('ObbbGGGGGGGGGGbbbO'),
  c('ObbGGGGGGGGGGGGbbO'),
  c('OOOOOOOOOOOOOOOO'),
];

const QUEEN = [
  c('Y'),
  c('PPP'),
  c('PLPPP'),
  c('PPYPP'),
  c('PPPPPPP'),
  c('PPLPPPP'),
  c('PPPPPPPPP'),
  c('PPPPPPPPPPP'),
  c('OOOOOOOOOOOOO'),
  c('GGGGGGGGGGGGG'),
  c('OHHHSSSSSHHHO'),
  c('OHHSSSSSSSHHO'),
  c('OHSSESSSSESSHO'),
  c('OSSSSSSSSSSSO'),
  c('OHSSSSSSSSSHO'),
  c('OHHSSSSSHHO'),
  c('OOQQQQQQQQQOO'),
  c('OQQLLRRRLLQQO'),
  c('OQRLRRRRRLRQO'),
  c('OQRLRRRRRLRQO'),
  c('OQRLRRRRRLRQO'),
  c('OQRLRRRRRRRLRQO'),
  c('OQRLRRRRRRRLRQO'),
  c('OQQRLRRRRRLRQQO'),
  c('OQQRLRRRRRLRQQO'),
  c('OQQRLLRRRRRLLRQQO'),
  c('OQQRLLRRRRRLLRQQO'),
  c('OQQRRLLRRRLLRRQQO'),
  c('OQQRRRLLLLLLLRRQQO'),
  c('OQQRRRRLLLLLRRRRQQO'),
  c('OQQRRRRRGGGRRRRRQQO'),
  c('OQQRRRRRRRRRRRRRQQO'),
  c('OQQQRRRRRRRRRRRRRQQQO'),
  c('OOOOOOOOOOOOOOOOOOOOO'),
];

const JACK = [
  c('LL'),
  c('LLLL'),
  c('LLLLLL'),
  c('OOOOOOOO'),
  c('OMMMMMMMMO'),
  c('OMWWWWWWMO'),
  c('OMMMMMMMMO'),
  c('OMKKKKKKMO'),
  c('OMMMMMMMMO'),
  c('OmMMMMMMMMO'),
  c('OOOOOOOO'),
  c('OMMSSSSWMMO'),
  c('OOOWWWWWWOOO'),
  c('OOMMRRRRRRRRMMOO'),
  c('OMMMRRRRRRRRRRRMMMO'),
  c('OMMRRRRRGGGRRRRRMMO'),
  c('OMMRRRRGYYYGRRRRMMO'),
  c('OMMRRRRRGGGRRRRRMMO'),
  c('OMMRRRRRRRRRRRRRMMO'),
  c('OMMRRRRRRRRRRRRRMMO'),
  c('OOMMRRRRRRRRRRRMMOO'),
  c('OMMRRRRRRRRRRRMMO'),
  c('OOMRRRRRRRRRRRMOO'),
  c('OMMRRRRRRRRRMMO'),
  c('OOMMRRRRRRRMMOO'),
  c('OMMRRRRRRRMMO'),
  c('OOMMRRRRRMMOO'),
  c('OMMRRRRRMMO'),
  c('OOMMMMMMMOO'),
  c('OObbbbbbbbbOO'),
  c('OObbbbGGGbbbbOO'),
  c('ObbbbGGGGGbbbbO'),
  c('OOOOOOOOOOOO'),
  c('OOOOOOOOOOOO'),
];

const HEROES = { 11: JACK, 12: QUEEN, 13: KING };

const HERO_PALETTE = {
  O: NAVY_DEEP,
  K: '#0b1226',
  S: '#f7c98b',
  D: '#c58a52',
  W: '#fffdf2',
  M: '#bac8d8',
  m: '#70839a',
  G: GOLD,
  g: GOLD_DARK,
  H: '#8a4d29',
  h: '#5e2f1c',
  B: '#91522c',
  b: '#5d321f',
  C: '#6aeaf2',
  P: '#7545b7',
  p: '#492b7d',
  Y: '#ffe56f',
  E: '#182443',
};

const SCENE_PALETTE = {
  O: NAVY_DEEP, // shared portrait outline
  A: '#a8e7f5',
  I: '#82d7ee',
  Q: '#ffffff',
  q: '#d9f5fb',
  Y: '#ffe36a',
  U: '#8fd47c',
  V: '#62bd69',
  J: '#3d9555',
  T: '#276d48',
  F: '#fff9e8',
  j: '#e95b60',
  z: '#f2a6cf',
  Z: '#276d48',
  k: '#8a4d29',
};

const BACK_PALETTE = {
  n: NAVY,
  o: GOLD,
  x: GOLD_DARK,
  D: NAVY_DEEP,
  G: GOLD,
  g: GOLD_DARK,
  B: '#264b8d',
  b: '#193568',
  C: '#64eaf3',
  L: '#3c70bf',
  O: NAVY_DEEP,
  W: '#fffdf2',
  R: '#8d4d25',
  r: '#5f3118',
  T: '#b96d32',
};

/** Validate the hand-drawn bitmaps once at import, so a typo cannot ship broken art. */
function checkMap(rows, width, height, name) {
  if (rows.length !== height) throw new Error(`${name}: expected ${height} rows, got ${rows.length}`);
  rows.forEach((row, i) => {
    if (row.length !== width) throw new Error(`${name} row ${i}: expected ${width}, got ${row.length}`);
  });
  return rows;
}

for (const [suit, data] of Object.entries(SUITS)) checkMap(data.bitmap, 8, 8, suit);
for (const [rank, rows] of Object.entries(RANK_GLYPHS)) checkMap(rows, 8, 10, `rank ${rank}`);
for (const [rank, rows] of Object.entries(HEROES)) checkMap(rows, 25, 34, `hero ${rank}`);

const makeGrid = (w, h, fill = '.') =>
  Array.from({ length: h }, () => Array.from({ length: w }, () => fill));

const fillRect = (grid, x, y, w, h, ch) => {
  for (let yy = Math.max(0, y); yy < Math.min(grid.length, y + h); yy += 1) {
    for (let xx = Math.max(0, x); xx < Math.min(grid[0].length, x + w); xx += 1) {
      grid[yy][xx] = ch;
    }
  }
};

const putMap = (grid, rows, x, y) => {
  rows.forEach((row, yy) => {
    [...row].forEach((ch, xx) => {
      if (ch !== '.') {
        const gy = y + yy;
        const gx = x + xx;
        if (gy >= 0 && gy < grid.length && gx >= 0 && gx < grid[0].length) grid[gy][gx] = ch;
      }
    });
  });
};

/**
 * Convert pixel rows into merged rectangles, extending equal horizontal runs
 * down through consecutive rows of the same colour.
 */
function mergedRects(rows) {
  const rects = [];
  let active = new Map();
  rows.forEach((row, y) => {
    const now = new Map();
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let w = 1;
      while (x + w < row.length && row[x + w] === ch) w += 1;
      if (ch !== '.') {
        const key = `${ch}:${x}:${w}`;
        if (active.has(key)) {
          const rect = active.get(key);
          rect.h += 1;
          now.set(key, rect);
          active.delete(key);
        } else {
          const rect = { x, y, w, h: 1, ch };
          rects.push(rect);
          now.set(key, rect);
        }
      }
      x += w;
    }
    active = now;
  });
  return rects;
}

const rectPath = (rects) =>
  rects.map(({ x, y, w, h }) => `M${x} ${y}h${w}v${h}h-${w}z`).join('');

function singlePath(rows) {
  const rects = mergedRects(rows);
  return rectPath(rects);
}

function colourPaths(rows, palette) {
  const byColour = new Map();
  for (const rect of mergedRects(rows)) {
    if (!byColour.has(rect.ch)) byColour.set(rect.ch, []);
    byColour.get(rect.ch).push(rect);
  }
  return [...byColour]
    .map(([ch, rects]) => {
      const fill = palette[ch];
      if (!fill) throw new Error(`Missing pixel palette colour: ${ch}`);
      return `<path fill="${fill}" d="${rectPath(rects)}"/>`;
    })
    .join('');
}

/** The stepped frame shared by faces and backs: two cells of navy, one of gold. */
function frameGrid(interior) {
  const grid = makeGrid(50, 70);
  for (let y = 0; y < 70; y += 1) {
    for (let x = 0; x < 50; x += 1) {
      const edge = Math.min(x, 49 - x, y, 69 - y);
      const corner = Math.min(
        x + y,
        (49 - x) + y,
        x + (69 - y),
        (49 - x) + (69 - y),
      );
      if (corner < 3) continue;
      if (edge < 2) grid[y][x] = 'n';
      else if (edge === 2) grid[y][x] = 'o';
      else grid[y][x] = interior;
    }
  }
  return grid;
}

function buildScene() {
  const grid = makeGrid(34, 44, 'A');
  fillRect(grid, 0, 0, 34, 6, 'I');
  // A stepped cloud and a square sun keep the little portrait calm but bright.
  fillRect(grid, 3, 5, 8, 2, 'Q');
  fillRect(grid, 4, 4, 5, 1, 'Q');
  fillRect(grid, 2, 6, 10, 1, 'Q');
  fillRect(grid, 4, 7, 6, 1, 'q');
  fillRect(grid, 26, 3, 4, 4, 'Y');
  grid[2][27] = 'Y';
  grid[2][28] = 'Y';
  grid[3][25] = 'Y';
  grid[3][30] = 'Y';
  grid[6][27] = 'Y';
  grid[6][28] = 'Y';

  // Blocky green hills and a darker foreground.
  fillRect(grid, 1, 29, 12, 14, 'U');
  fillRect(grid, 2, 28, 8, 1, 'U');
  fillRect(grid, 3, 27, 6, 1, 'U');
  fillRect(grid, 17, 31, 16, 12, 'U');
  fillRect(grid, 19, 30, 9, 1, 'U');
  fillRect(grid, 21, 29, 5, 1, 'U');
  fillRect(grid, 1, 35, 32, 8, 'V');
  fillRect(grid, 1, 39, 32, 4, 'J');
  fillRect(grid, 1, 41, 32, 2, 'T');
  // Wildflowers and a tiny distant tree.
  grid[40][5] = 'F';
  grid[40][13] = 'j';
  grid[41][21] = 'F';
  grid[40][27] = 'z';
  fillRect(grid, 30, 31, 2, 5, 'k');
  fillRect(grid, 29, 29, 4, 3, 'Z');

  // One-pixel outline around the portrait window.
  fillRect(grid, 0, 0, 34, 1, 'O');
  fillRect(grid, 0, 43, 34, 1, 'O');
  fillRect(grid, 0, 0, 1, 44, 'O');
  fillRect(grid, 33, 0, 1, 44, 'O');
  return grid;
}

function buildFrameGrid(rank) {
  const grid = frameGrid('c');

  // A few hand-placed glints make the ace emblem read as a special item.
  if (rank === 1) {
    const glints = [
      [9, 20], [39, 20], [9, 49], [39, 49],
      [24, 18], [24, 51],
    ];
    for (const [x, y] of glints) {
      grid[y][x] = 'o';
      grid[y][x + 1] = 'o';
      grid[y + 1][x] = 'x';
    }
  }
  return grid;
}

function buildHeroGrid(rank) {
  const grid = makeGrid(50, 70);
  putMap(grid, buildScene(), 8, 18);
  const hero = HEROES[rank];
  hero.forEach((row, yy) => {
    [...row].forEach((ch, xx) => {
      if (ch === '.') return;
      const colourChar =
        ch === 'R' ? '1' : ch === 'L' ? '2' : ch === 'X' ? '3' : ch;
      grid[23 + yy][13 + xx] = colourChar;
    });
  });
  if (rank === 12) {
    // The sorceress's gold star staff, standing beside her robe inside the portrait.
    fillRect(grid, 38, 32, 1, 23, 'G');
    fillRect(grid, 36, 29, 3, 1, 'C');
    grid[30][36] = 'C';
    grid[30][38] = 'C';
    grid[30][37] = 'W';
    grid[31][37] = 'C';
    grid[31][38] = 'C';
    grid[55][37] = 'G';
    grid[55][38] = 'g';
  }
  return grid;
}

const PIP_ROWS = {
  2: [[1, 0], [1, 4]],
  3: [[1, 0], [1, 2], [1, 4]],
  4: [[0, 0], [2, 0], [0, 4], [2, 4]],
  5: [[0, 0], [2, 0], [1, 2], [0, 4], [2, 4]],
  6: [[0, 0], [2, 0], [0, 2], [2, 2], [0, 4], [2, 4]],
  7: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [0, 4], [2, 4]],
  8: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [1, 3], [0, 4], [2, 4]],
  9: [[0, 0], [2, 0], [0, 1], [2, 1], [1, 2], [0, 3], [2, 3], [0, 4], [2, 4]],
  10: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2], [0, 3], [2, 3], [0, 4], [2, 4]],
};

const PIP_X = [8, 21, 34];
const PIP_Y = [18, 27, 36, 45, 54];

function faceSvg({ suit: suitName, rank }) {
  if (!Number.isInteger(rank) || rank < 1 || rank > 13) throw new RangeError(`Bad rank: ${rank}`);
  if (!Object.hasOwn(SUITS, suitName)) throw new RangeError(`Bad suit: ${suitName}`);
  const suit = SUITS[suitName];

  const isCourt = rank >= 11;
  const frameRows = buildFrameGrid(rank).map((row) => row.join(''));
  const frameArt = colourPaths(frameRows, {
    n: NAVY,
    o: GOLD,
    x: GOLD_DARK,
    c: PARCHMENT,
  });
  const rankPath = singlePath(RANK_GLYPHS[rank]);
  const suitPath = singlePath(suit.bitmap);
  const label = `${RANK_NAMES[rank - 1]} of ${suitName}`;

  let body = `<g data-part="frame" transform="scale(5)">${frameArt}</g>`;
  if (isCourt) {
    const heroRows = buildHeroGrid(rank).map((row) => row.join(''));
    const heroArt = colourPaths(heroRows, {
      ...SCENE_PALETTE,
      ...HERO_PALETTE,
      1: suit.color,
      2: suit.light,
      3: suit.dark,
    });
    body += `<g data-part="hero-art" transform="scale(5)">${heroArt}</g>`;
  }
  body += `<path data-part="rank" transform="translate(25 25) scale(5)" fill="${suit.color}" d="${rankPath}"/>`;
  body += `<path data-part="corner-suit" transform="translate(75 25) scale(5)" fill="${suit.color}" d="${suitPath}"/>`;

  if (rank === 1) {
    body += `<path data-part="pip" transform="translate(65 115) scale(15)" fill="${suit.color}" d="${suitPath}"/>`;
  } else if (rank <= 10) {
    for (const [col, row] of PIP_ROWS[rank]) {
      const x = PIP_X[col] * CELL;
      const y = PIP_Y[row] * CELL;
      body += `<path data-part="pip" transform="translate(${x} ${y}) scale(5)" fill="${suit.color}" d="${suitPath}"/>`;
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" ` +
    `role="img" aria-label="${label}" shape-rendering="crispEdges">${body}</svg>`
  );
}

export function cardFaceSvg(card) {
  if (!card || typeof card !== 'object') throw new RangeError('card must have a suit and rank');
  return faceSvg(card);
}

function buildBackGrid() {
  const grid = frameGrid('B');
  // A repeating rune-block lattice, kept quiet so the chest is the focal point.
  for (let y = 6; y <= 62; y += 8) {
    for (let x = 6; x <= 42; x += 8) {
      if ((x + y) % 16 === 0) {
        fillRect(grid, x, y, 2, 2, 'b');
        grid[y][x] = 'L';
      } else {
        grid[y][x] = 'b';
        grid[y + 1][x + 1] = 'L';
      }
    }
  }
  // Corner rune blocks.
  for (const [x, y] of [[6, 6], [40, 6], [6, 60], [40, 60]]) {
    fillRect(grid, x, y, 4, 4, 'b');
    fillRect(grid, x + 1, y + 1, 2, 2, 'C');
  }

  const chest = [
    '............................',
    '.....OOOOOOOOOOOOOOOOOO.....',
    '...OOGGGGGGGGGGGGGGGGGGOO...',
    '..OGGRRRRRRRRRRRRRRRRRRGGO..',
    '..OGRTTTTTTTTTTTTTTTTTTTRO..',
    '..OGRrrrrrrrrrrrrrrrrrrrRO..',
    '..OGRTTTTTTTTTTTTTTTTTTTRO..',
    '..OOGGGGGGGGGGGGGGGGGGGGGO..',
    '..OGGRRRRRRRRRRRRRRRRRRGGO..',
    '..OGRrrrrrrrrrrrrrrrrrrrRO..',
    '..OGRTTTTTTTTTTTTTTTTTTTRO..',
    '..OGRrrrrrrrrrrrrrrrrrrrRO..',
    '..OGGGGGGGCCCCCCGGGGGGGGGO..',
    '..OGRrrrGCCWWWWCCGrrrrrrRO..',
    '..OGRrrrGCCCWWCCCGrrrrrrRO..',
    '..OGRrrrGGCCCCCCGGrrrrrrRO..',
    '..OGRrrrrGGGGGGGGrrrrrrrRO..',
    '..OGRrrrrrrrrrrrrrrrrrrrRO..',
    '..OGRTTTTTTTTTTTTTTTTTTTRO..',
    '..OGRrrrrrrrrrrrrrrrrrrrRO..',
    '..OGGRRRRRRRRRRRRRRRRRRGGO..',
    '..OOGGGGGGGGGGGGGGGGGGGGGO..',
    '...OOGGGGGGGGGGGGGGGGGGOO...',
    '.....OOOOOOOOOOOOOOOOOO.....',
  ];
  checkMap(chest, 28, 24, 'chest');
  putMap(grid, chest, 11, 23);
  // Gold glints escaping from the lock.
  for (const [x, y] of [[9, 20], [40, 19], [10, 49], [39, 50], [25, 17]]) {
    grid[y][x] = 'G';
    grid[y][x + 1] = 'W';
  }
  return grid;
}

const BACK = (() => {
  const rows = buildBackGrid().map((row) => row.join(''));
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" ` +
    `role="img" aria-label="Face-down card" shape-rendering="crispEdges">` +
    `<g data-part="back" transform="scale(5)">${colourPaths(rows, BACK_PALETTE)}</g></svg>`
  );
})();

export function cardBackSvg() {
  return BACK;
}
