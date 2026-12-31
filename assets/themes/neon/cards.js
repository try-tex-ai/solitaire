// Original "Neon Nights" playing-card artwork, returned as SVG strings.
//
// Same interface as assets/cards/card-art.js: cardFaceSvg({ suit, rank }) and
// cardBackSvg(). Nothing here touches the page. The markup uses no ids, <style>,
// <text>, fonts, images or filters, so any number of cards can sit inline on one
// page and dragging stays cheap. See ../../../assets/cards/README.md.

const WIDTH = 250;
const HEIGHT = 350;
const CX = WIDTH / 2;
const CY = HEIGHT / 2;

const GLASS = '#0b0824';
const GLASS_DEEP = '#120a35';
const WHITE = '#ffffff';

// Two neon colours only, as in solitaire: hot pink for hearts and diamonds,
// electric cyan for clubs and spades. Shapes tell the suits apart.
const SUITS = {
  hearts: {
    color: '#ff2d8a',
    shape:
      'M0 47C-12 30 -45 12 -45 -14C-45 -33 -32 -45 -19 -45C-10 -45 -3 -40 0 -31' +
      'C3 -40 10 -45 19 -45C32 -45 45 -33 45 -14C45 12 12 30 0 47Z',
  },
  diamonds: {
    color: '#ff2d8a',
    shape: 'M0 -50L14 -32L41 0L14 32L0 50L-14 32L-41 0L-14 -32Z',
  },
  clubs: {
    color: '#19e6ff',
    shape:
      'M0 -46a19 19 0 1 0 0 38a19 19 0 1 0 0 -38Z' +
      'M-25 -16a19 19 0 1 0 0 38a19 19 0 1 0 0 -38Z' +
      'M25 -16a19 19 0 1 0 0 38a19 19 0 1 0 0 -38Z' +
      'M-8 6H8L13 42C13 46 10 49 6 49H-6C-10 49 -13 46 -13 42Z',
  },
  spades: {
    color: '#19e6ff',
    shape:
      'M0 -50C13 -30 44 -15 44 10C44 26 34 35 23 35C14 35 7 30 3 21' +
      'C4 32 8 40 17 47H-17C-8 40 -4 32 -3 21C-7 30 -14 35 -23 35' +
      'C-34 35 -44 26 -44 10C-44 -15 -13 -30 0 -50Z',
  },
};

const RANK_NAMES = [
  'Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King',
];

// Neon-tube corner ranks on a 56-unit-high grid, drawn as round strokes.
// `box` is the measured geometry bounds of each glyph (x0, y0, x1, y1).
const GLYPHS = [
  { w: 42, d: 'M5 52L21 4L37 52M11 36H31', box: [5, 4, 37, 52] },
  { w: 40, d: 'M6 16C6 8 13 4 21 4C30 4 36 9 36 17C36 26 28 33 6 52H38', box: [6, 4, 38, 52] },
  { w: 40, d: 'M6 12C10 6 15 4 21 4C30 4 36 9 36 16C36 23 30 27 20 27C31 27 37 32 37 39C37 47 30 52 21 52C13 52 7 48 5 42', box: [5, 4, 37, 52] },
  { w: 42, d: 'M31 52V4L4 36H40', box: [4, 4, 40, 52] },
  { w: 40, d: 'M35 4H11L9 26C13 23 17 22 21 22C30 22 37 27 37 36C37 45 30 52 21 52C13 52 7 48 5 42', box: [5, 4, 37, 52] },
  { w: 40, d: 'M34 9C31 5 27 4 22 4C11 4 5 14 5 32C5 44 11 52 21 52C30 52 37 45 37 36C37 27 30 22 21 22C14 22 7 26 5 34', box: [5, 4, 37, 52] },
  { w: 40, d: 'M4 4H37C27 18 19 35 17 52', box: [4, 4, 37, 52] },
  { w: 42, d: 'M21 4C30 4 36 8 36 14C36 20 30 25 21 25C12 25 6 20 6 14C6 8 12 4 21 4ZM21 25C32 25 38 30 38 39C38 46 31 52 21 52C11 52 4 46 4 39C4 30 10 25 21 25Z', box: [4, 4, 38, 52] },
  { w: 40, d: 'M6 47C9 51 13 52 18 52C29 52 35 42 35 24C35 12 29 4 19 4C10 4 3 11 3 20C3 29 10 34 19 34C26 34 33 30 35 22', box: [3, 4, 35, 52] },
  { w: 54, d: 'M2 13L10 4V52M34 4C25 4 19 13 19 28C19 43 25 52 34 52C43 52 49 43 49 28C49 13 43 4 34 4Z', box: [2, 4, 49, 52] },
  { w: 36, d: 'M30 4H14M22 4V36C22 47 18 52 11 52C7 52 4 50 2 46', box: [2, 4, 30, 52] },
  { w: 40, d: 'M20 4C30 4 36 12 36 26C36 40 30 49 20 49C10 49 4 40 4 26C4 12 10 4 20 4ZM20 37L38 54', box: [4, 4, 38, 54] },
  { w: 38, d: 'M7 4V52M35 4L9 31M17 24L37 52', box: [7, 4, 37, 52] },
];

// Pips sit in the traditional layout, large enough to read at 45 px wide.
const L = 72;
const R = WIDTH - L;
const TOP = 98;
const BOTTOM = 252;
const ROW = (BOTTOM - TOP) / 3;
const pair = (y) => [[L, y], [R, y]];
const four = [...pair(TOP), ...pair(BOTTOM)];
const six = [...four, ...pair(CY)];
const eight = [...four, ...pair(TOP + ROW), ...pair(BOTTOM - ROW)];
const upper = [CX, (TOP + CY) / 2];
const lower = [CX, (BOTTOM + CY) / 2];

const PIPS = {
  2: [[CX, TOP], [CX, BOTTOM]],
  3: [[CX, TOP], [CX, CY], [CX, BOTTOM]],
  4: four,
  5: [...four, [CX, CY]],
  6: six,
  7: [...six, upper],
  8: [...six, upper, lower],
  9: [...eight, [CX, CY]],
  10: [...eight, [CX, TOP + ROW / 2], [CX, BOTTOM - ROW / 2]],
};

const num = (n) => String(Math.round(n * 1000) / 1000);

// A bright tube line: a soft translucent glow under a crisp core. `extra`
// (such as a transform) applies to both so the glow follows its line.
const tube = (d, color, width, part = null, extra = '', glowPart = null) =>
  `<path${glowPart ? ` data-part="${glowPart}"` : ''} d="${d}" fill="none" stroke="${color}" stroke-opacity="0.18" stroke-width="${num(width * 1.9)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>` +
  `<path${part ? ` data-part="${part}"` : ''} d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;

const star = (x, y, r, color) =>
  `<path d="M${x} ${y - r}L${num(x + r * 0.28)} ${num(y - r * 0.28)}L${x + r} ${y}L${num(x + r * 0.28)} ${num(y + r * 0.28)}L${x} ${y + r}L${num(x - r * 0.28)} ${num(y + r * 0.28)}L${x - r} ${y}L${num(x - r * 0.28)} ${num(y - r * 0.28)}Z" fill="${color}" fill-opacity="0.9"/>`;

// The glass card and its neon bezel.
function frame(suit) {
  const { color } = SUITS[suit];
  return (
    `<rect data-part="card" x="1" y="1" width="${WIDTH - 2}" height="${HEIGHT - 2}" rx="18" fill="${GLASS}"/>` +
    `<path d="M20 3H230C238 3 245 9 247 19V98C192 64 128 42 3 35V20C3 10 10 3 20 3Z" fill="${WHITE}" fill-opacity="0.045"/>` +
    `<path d="M10 175H${WIDTH - 10}" stroke="${color}" stroke-opacity="0.1" stroke-width="1.5"/>` +
    `<rect x="4.5" y="4.5" width="${WIDTH - 9}" height="${HEIGHT - 9}" rx="16" fill="none" stroke="${color}" stroke-opacity="0.16" stroke-width="7"/>` +
    `<rect data-part="frame" x="4.5" y="4.5" width="${WIDTH - 9}" height="${HEIGHT - 9}" rx="16" fill="none" stroke="${color}" stroke-width="2.2"/>`
  );
}

// Rank and suit both stay inside the top fifth and the left half, so they show
// in stacked columns and in the draw-three fan. Every rank's drawn outline
// (stroke included) lines up at the same left and top, with a clear gap to the
// corner suit and the frame.
const RANK_LEFT = 17;
const RANK_TOP = 17;
const RANK_SCALE = 0.85;
const RANK_STROKE = 7.4;
const CORNER_SUIT_X = 95.5;
const CORNER_SUIT_Y = 38.5;
const CORNER_SUIT_SCALE = 0.42;
const CORNER_SUIT_STROKE = 2.6;
const CORNER_SUIT_GLOW_SCALE = 1.12;

function corner(suit, rank) {
  const { color, shape } = SUITS[suit];
  const { d, box } = GLYPHS[rank - 1];
  const half = (RANK_STROKE * RANK_SCALE) / 2;
  const tx = RANK_LEFT + half - box[0] * RANK_SCALE;
  const ty = RANK_TOP + half - box[1] * RANK_SCALE;
  const rankTf = `translate(${num(tx)} ${num(ty)}) scale(${RANK_SCALE})`;
  const s = num(CORNER_SUIT_SCALE);
  const suitTf = `translate(${CORNER_SUIT_X} ${CORNER_SUIT_Y}) scale(${s})`;
  const suitGlowTf = `translate(${CORNER_SUIT_X} ${CORNER_SUIT_Y}) scale(${num(CORNER_SUIT_SCALE * CORNER_SUIT_GLOW_SCALE)})`;
  return (
    tube(d, color, RANK_STROKE, 'rank', ` transform="${rankTf}"`, 'rank-glow') +
    `<path data-part="corner-suit-glow" transform="${suitGlowTf}" d="${shape}" fill="${color}" fill-opacity="0.2"/>` +
    `<path data-part="corner-suit" transform="${suitTf}" d="${shape}" fill="${color}" stroke="${WHITE}" stroke-opacity="0.4" stroke-width="${CORNER_SUIT_STROKE}" stroke-linejoin="round"/>`
  );
}

/** One suit mark, with a soft glow copy underneath and a glassy inner rim. */
function suitMark(suit, x, y, size, part, flip = false) {
  const { color, shape } = SUITS[suit];
  const s = num(size / 100);
  const at = `translate(${num(x)} ${num(y)})`;
  const turn = flip ? ' rotate(180)' : '';
  const mainTf = `${at} scale(${s})${turn}`;
  const glowTf = `${at} scale(${num(s * 1.12)})${turn}`;
  return (
    `<path data-part="${part}-glow" transform="${glowTf}" d="${shape}" fill="${color}" fill-opacity="0.2"/>` +
    `<path data-part="${part}" transform="${mainTf}" d="${shape}" fill="${color}" stroke="${WHITE}" stroke-opacity="0.4" stroke-width="2.2" stroke-linejoin="round"/>`
  );
}

function aceArt(suit) {
  const { color } = SUITS[suit];
  const ring =
    `<circle cx="${CX}" cy="${CY}" r="80" fill="none" stroke="${color}" stroke-opacity="0.16" stroke-width="8"/>` +
    `<circle cx="${CX}" cy="${CY}" r="80" fill="none" stroke="${color}" stroke-opacity="0.85" stroke-width="2.2"/>` +
    `<circle cx="${CX}" cy="${CY}" r="70" fill="none" stroke="${WHITE}" stroke-opacity="0.16" stroke-width="1.5" stroke-dasharray="3 10"/>` +
    star(56, 112, 8, color) + star(194, 112, 8, color) +
    star(56, 238, 8, color) + star(194, 238, 8, color);
  return ring + suitMark(suit, CX, CY, 132, 'pip');
}

function pipArt(suit, rank) {
  return PIPS[rank]
    .map(([x, y]) => suitMark(suit, x, y, 42, 'pip', y > CY + 0.01))
    .join('');
}

// Court cards: an art-deco neon portrait frame and one single neon line drawing per rank.
function courtFrame(suit) {
  const { color } = SUITS[suit];
  const octagon = 'M48 78H202L222 98V252L202 272H48L28 252V98Z';
  return (
    `<circle cx="125" cy="175" r="66" fill="${color}" fill-opacity="0.05"/>` +
    `<circle cx="125" cy="175" r="66" fill="none" stroke="${color}" stroke-opacity="0.2" stroke-width="2"/>` +
    `<path d="${octagon}" fill="${WHITE}" fill-opacity="0.03"/>` +
    `<path d="${octagon}" fill="none" stroke="${color}" stroke-opacity="0.16" stroke-width="7" stroke-linejoin="round"/>` +
    `<path data-part="court-frame" d="${octagon}" fill="none" stroke="${color}" stroke-opacity="0.9" stroke-width="2.2" stroke-linejoin="round"/>` +
    '<path d="M49 83H201L217 99V251L201 267H49L33 251V99Z" fill="none" stroke="' + color + '" stroke-opacity="0.3" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<path d="M104 287H146" fill="none" stroke="' + color + '" stroke-opacity="0.4" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M125 281l4 6-4 6-4-6Z" fill="' + color + '" fill-opacity="0.7"/>'
  );
}

const COURT_LINES = {
  11:
    'M99 136C94 124 98 108 108 100C114 94 122 92 125 92C136 92 148 100 152 114C154 122 153 130 151 136' +
    'M103 120C113 107 135 105 147 118' +
    'M104 135V150C104 164 112 174 125 176C138 174 146 164 146 150V135' +
    'M104 139H146L140 151H130L125 145L120 151H110Z' +
    'M118 163Q125 166 132 163' +
    'M99 183L85 197L103 208L125 220L147 208L165 197L151 183' +
    'M113 185L125 211L137 185' +
    'M80 250L96 212L125 232L154 212L170 250M80 250H170' +
    'M131 222L118 237H127L121 251L139 230H130Z' +
    'M162 126L165 134L173 137L165 140L162 148L159 140L151 137L159 134Z',
  12:
    'M99 121L92 86L110 101L125 80L140 101L158 86L151 121Z' +
    'M101 113H149' +
    'M125 92l4 7-4 7-4-7Z' +
    'M100 124C84 140 80 174 88 210C92 216 100 214 101 206' +
    'M150 124C166 140 170 174 162 210C158 216 150 214 149 206' +
    'M97 150C92 170 92 190 96 206M153 150C158 170 158 190 154 206' +
    'M106 132V153C106 168 114 177 125 177C136 177 144 168 144 153V132' +
    'M106 132Q125 118 144 132' +
    'M111 151Q117 145 123 151M127 151Q133 145 139 151' +
    'M111 151l-3 3M139 151l3 3' +
    'M119 165Q125 171 131 165' +
    'M115 177V190M135 177V190' +
    'M108 192Q125 208 142 192' +
    'M125 199l5 8-5 8-5-8Z' +
    'M76 250C82 226 101 212 125 206C149 212 168 226 174 250M76 250H174' +
    'M103 208Q125 230 147 208M125 230V250' +
    'M185 114L188 124L198 128L188 132L185 142L182 132L172 128L182 124Z' +
    'M62 140L64 147L71 149L64 151L62 158L60 151L53 149L60 147Z',
  13:
    'M96 120V92H108V104H117V88H133V104H142V92H154V120Z' +
    'M98 114H152' +
    'M125 88V78M119 83H131' +
    'M100 124C96 134 98 142 102 148M150 124C154 134 152 142 148 148' +
    'M108 131H122M128 131H142' +
    'M110 140Q116 136 122 140M128 140Q134 136 140 140' +
    'M103 122V142C103 152 106 159 110 165M147 122V142C147 152 144 159 140 165' +
    'M100 143C100 166 111 184 125 186C139 184 150 166 150 143C143 154 135 158 125 158C115 158 107 154 100 143Z' +
    'M114 151Q125 146 136 151' +
    'M117 172L114 184M133 172L136 184' +
    'M74 250C80 218 102 200 125 196C148 200 170 218 176 250M74 250H176' +
    'M100 200L125 228L150 200' +
    'M99 210H151' +
    'M105 210V218M117 210V218M133 210V218M145 210V218' +
    'M190 104V246M182 104H198M190 88L197 104L183 104Z' +
    'M190 78l4 7-4 7-4-7Z',
};

// Figures are scaled and nudged to sit inside the octagon with an even margin.
const COURT_TRANSFORMS = {
  11: 'translate(0 3.5) translate(125 175) scale(0.94) translate(-125 -175)',
  12: 'translate(0 8.5) translate(125 175) scale(0.9) translate(-125 -175)',
  13: 'translate(0 8.5) translate(125 175) scale(0.88) translate(-125 -175)',
};

function courtArt(suit, rank) {
  const { color } = SUITS[suit];
  const line = tube(COURT_LINES[rank], color, 5, 'court-line', '', 'court-glow');
  return courtFrame(suit) + `<g transform="${COURT_TRANSFORMS[rank]}">${line}</g>`;
}

function svg(label, body) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${label}">` +
    body +
    '</svg>'
  );
}

/**
 * The face of one card.
 * @param {{suit: 'clubs'|'diamonds'|'hearts'|'spades', rank: number}} card rank 1 (ace) to 13 (king)
 * @returns {string} a complete <svg> element
 */
export function cardFaceSvg({ suit, rank } = {}) {
  if (!Object.hasOwn(SUITS, suit)) throw new RangeError(`Unknown suit: ${suit}`);
  if (!Number.isInteger(rank) || rank < 1 || rank > 13) {
    throw new RangeError(`Rank must be a whole number from 1 to 13: ${rank}`);
  }
  let art;
  if (rank === 1) art = aceArt(suit);
  else if (rank <= 10) art = pipArt(suit, rank);
  else art = courtArt(suit, rank);
  return svg(`${RANK_NAMES[rank - 1]} of ${suit}`, frame(suit) + art + corner(suit, rank));
}

/**
 * The back shared by every card: a striped neon sunset emblem over a perspective grid.
 * @returns {string} a complete <svg> element
 */
export function cardBackSvg() {
  const pink = '#ff2d8a';
  const orange = '#ff9a3c';
  const cyan = '#19e6ff';
  const violet = '#8b5cff';
  const dark = '#120a35';

  // A diamond lattice inside the inner panel, clipped to its box.
  const [x0, y0, x1, y1] = [17, 17, 233, 333];
  let lattice = '';
  for (let c = -320; c <= 240; c += 32) {
    const ya = Math.max(y0, x0 - c);
    const yb = Math.min(y1, x1 - c);
    if (yb - ya > 1) lattice += `M${num(ya + c)} ${num(ya)}L${num(yb + c)} ${num(yb)}`;
  }
  for (let c = 34; c <= 566; c += 32) {
    const ya = Math.max(y0, c - x1);
    const yb = Math.min(y1, c - x0);
    if (yb - ya > 1) lattice += `M${num(c - ya)} ${num(ya)}L${num(c - yb)} ${num(yb)}`;
  }

  // Striped synthwave sun.
  const sunY = 143;
  const sunR = 48;
  const slats = [
    [135, 5],
    [145, 6],
    [156, 7],
    [168, 8],
    [181, 9],
  ];
  let stripes = '';
  for (const [top, height] of slats) {
    const far = Math.max(Math.abs(top - sunY), Math.abs(top + height - sunY));
    if (far >= sunR) continue;
    const half = Math.sqrt(sunR * sunR - far * far);
    stripes += `<rect x="${num(CX - half)}" y="${top}" width="${num(half * 2)}" height="${height}" fill="${dark}"/>`;
  }
  const rays = [-90, -60, -30, 0, 30, 60, 90, 120, 150, 180, 210, 240]
    .map((deg) => {
      const rad = (deg * Math.PI) / 180;
      const r1 = sunR + 10;
      const r2 = sunR + 20;
      return `M${num(CX + Math.cos(rad) * r1)} ${num(sunY + Math.sin(rad) * r1)}L${num(CX + Math.cos(rad) * r2)} ${num(sunY + Math.sin(rad) * r2)}`;
    })
    .join('');

  const horizon = 205;
  const grid = (
    `M40 ${horizon}H210` +
    'M125 205L52 298M125 205L80 298M125 205L104 298M125 205L146 298' +
    'M125 205L170 298M125 205L198 298' +
    'M78 232H172M66 252H184M54 278H196M48 302H202'
  );

  const body =
    `<rect x="1" y="1" width="${WIDTH - 2}" height="${HEIGHT - 2}" rx="18" fill="${GLASS}"/>` +
    `<rect x="12" y="12" width="${WIDTH - 24}" height="${HEIGHT - 24}" rx="12" fill="${GLASS_DEEP}" stroke="${pink}" stroke-opacity="0.25" stroke-width="8"/>` +
    `<path d="${lattice}" fill="none" stroke="${violet}" stroke-opacity="0.24" stroke-width="1.4"/>` +
    `<rect x="17" y="17" width="${WIDTH - 34}" height="${HEIGHT - 34}" rx="10" fill="none" stroke="${pink}" stroke-opacity="0.9" stroke-width="2.5"/>` +
    `<rect x="23" y="23" width="${WIDTH - 46}" height="${HEIGHT - 46}" rx="7" fill="none" stroke="${cyan}" stroke-opacity="0.55" stroke-width="1.5"/>` +
    `<circle data-part="emblem-sun" cx="${CX}" cy="${sunY}" r="${sunR}" fill="${orange}"/>` +
    stripes +
    `<circle cx="${CX}" cy="${sunY}" r="${sunR}" fill="none" stroke="${pink}" stroke-width="3"/>` +
    `<path d="${rays}" fill="none" stroke="${pink}" stroke-width="3" stroke-linecap="round"/>` +
    `<path data-part="emblem-grid" d="${grid}" fill="none" stroke="${cyan}" stroke-opacity="0.85" stroke-width="2" stroke-linecap="round"/>` +
    star(52, 58, 8, cyan) + star(198, 58, 8, cyan) +
    star(125, 40, 8, pink) + star(125, 316, 8, pink) +
    `<path d="M112 76L125 66L138 76" fill="none" stroke="${pink}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;

  return svg('Face-down card', body);
}
