// Original "Neon Nights" playing-card artwork, returned as SVG strings.
//
// Same interface as assets/cards/card-art.js: cardFaceSvg({ suit, rank }) and
// cardBackSvg(). Nothing here touches the page. The markup uses no ids, <style>,
// <text>, fonts, images or filters, so any number of cards can sit inline on one
// page and dragging stays cheap. See ../../cards/README.md.

const WIDTH = 250;
const HEIGHT = 350;
const CX = WIDTH / 2;
const CY = HEIGHT / 2;

// Deep indigo glass for faces, a brighter plum glass for backs, so the two
// sides of a card are told apart even before the rank shows.
const GLASS = '#130d38';
const GLASS_LIGHT = '#1e1550';
const GLASS_DEEP = '#07041c';
const BACK_GLASS = '#2c1163';
const BACK_DEEP = '#150830';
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
    shape: 'M0 -50L16 -32L41 0L16 32L0 50L-16 32L-41 0L-16 -32Z',
  },
  clubs: {
    color: '#19e6ff',
    shape:
      'M0 -47a20 20 0 1 0 0 40a20 20 0 1 0 0 -40Z' +
      'M-26 -16a20 20 0 1 0 0 40a20 20 0 1 0 0 -40Z' +
      'M26 -16a20 20 0 1 0 0 40a20 20 0 1 0 0 -40Z' +
      'M-8 6H8L14 42C14 47 11 50 6 50H-6C-11 50 -14 47 -14 42Z',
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

// Pips sit in the traditional layout, with room between them and the frame.
const L = 72;
const R = WIDTH - L;
const TOP = 98;
const BOTTOM = 252;
const ROW = (BOTTOM - TOP) / 3;
const PIP_SIZE = 43;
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

// A neon tube: a soft spill, a solid coloured tube and a white-hot core. The
// core keeps pink as bright as cyan at small sizes and makes a card read at 45 px.
const tube = (d, color, width, part = null, extra = '', glowPart = null) =>
  `<path${glowPart ? ` data-part="${glowPart}"` : ''} d="${d}" fill="none" stroke="${color}" stroke-opacity="0.18" stroke-width="${num(width * 1.8)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>` +
  `<path${part ? ` data-part="${part}"` : ''} d="${d}" fill="none" stroke="${color}" stroke-width="${num(width)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>` +
  `<path d="${d}" fill="none" stroke="${WHITE}" stroke-opacity="0.86" stroke-width="${num(width * 0.36)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;

const star = (x, y, r, color, opacity = 0.95) =>
  `<path d="M${x} ${num(y - r)}L${num(x + r * 0.3)} ${num(y - r * 0.3)}L${num(x + r)} ${y}L${num(x + r * 0.3)} ${num(y + r * 0.3)}L${x} ${num(y + r)}L${num(x - r * 0.3)} ${num(y + r * 0.3)}L${num(x - r)} ${y}L${num(x - r * 0.3)} ${num(y - r * 0.3)}Z" fill="${color}" fill-opacity="${opacity}"/>`;

// The glass card and its bold neon bezel, thick enough to hold at 45 px wide.
function frame(suit) {
  const { color } = SUITS[suit];
  return (
    `<rect data-part="card" x="0" y="0" width="${WIDTH}" height="${HEIGHT}" rx="16" fill="${GLASS}"/>` +
    `<path d="M18 2H232C240 2 246 8 248 18V78C190 54 120 38 2 30V18C2 10 10 2 18 2Z" fill="${GLASS_LIGHT}"/>` +
    `<path d="M2 304C60 324 120 334 248 324V332C248 340 240 348 232 348H18C10 348 2 340 2 332Z" fill="${GLASS_DEEP}" fill-opacity="0.6"/>` +
    `<rect x="15" y="15" width="${WIDTH - 30}" height="${HEIGHT - 30}" rx="9" fill="none" stroke="${WHITE}" stroke-opacity="0.1" stroke-width="1.4"/>` +
    `<rect x="5" y="5" width="${WIDTH - 10}" height="${HEIGHT - 10}" rx="13" fill="none" stroke="${color}" stroke-opacity="0.2" stroke-width="14"/>` +
    `<rect data-part="frame" x="5" y="5" width="${WIDTH - 10}" height="${HEIGHT - 10}" rx="13" fill="none" stroke="${color}" stroke-width="6.5"/>` +
    `<rect data-part="frame-core" x="5" y="5" width="${WIDTH - 10}" height="${HEIGHT - 10}" rx="13" fill="none" stroke="${WHITE}" stroke-opacity="0.86" stroke-width="2.4"/>`
  );
}

// Rank and suit both stay inside the top fifth and the left half, so they show
// in stacked columns and the draw-three fan. Every rank's drawn outline
// (stroke included) lines up at the same left and top, with a clear gap to the
// corner suit and the frame.
const RANK_LEFT = 20;
const RANK_TOP = 18.4;
const RANK_SCALE = 0.81;
const RANK_STROKE = 9.5;
const CORNER_SUIT_X = 102;
const CORNER_SUIT_Y = 43;
const CORNER_SUIT_SCALE = 0.46;
const CORNER_SUIT_STROKE = 2.2;
const CORNER_SUIT_GLOW_SCALE = 1.16;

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
    `<path data-part="corner-suit-glow" transform="${suitGlowTf}" d="${shape}" fill="${color}" fill-opacity="0.24"/>` +
    `<path data-part="corner-suit" transform="${suitTf}" d="${shape}" fill="${color}" stroke="${WHITE}" stroke-opacity="0.6" stroke-width="${num(CORNER_SUIT_STROKE / CORNER_SUIT_SCALE)}" stroke-linejoin="round"/>`
  );
}

/** One suit mark, with a soft glow copy underneath and a glassy bright rim. */
function suitMark(suit, x, y, size, part, flip = false) {
  const { color, shape } = SUITS[suit];
  const s = num(size / 100);
  const at = `translate(${num(x)} ${num(y)})`;
  const turn = flip ? ' rotate(180)' : '';
  const mainTf = `${at} scale(${s})${turn}`;
  const glowTf = `${at} scale(${num(s * 1.12)})${turn}`;
  return (
    `<path data-part="${part}-glow" transform="${glowTf}" d="${shape}" fill="${color}" fill-opacity="0.24"/>` +
    `<path data-part="${part}" transform="${mainTf}" d="${shape}" fill="${color}" stroke="${WHITE}" stroke-opacity="0.62" stroke-width="${num(2.2 / s)}" stroke-linejoin="round"/>`
  );
}

/** A small suit badge for a court figure's chest or crown. */
function badge(suit, x, y, size, fill = WHITE) {
  const { shape } = SUITS[suit];
  const s = num(size / 100);
  return `<path transform="translate(${num(x)} ${num(y)}) scale(${s})" d="${shape}" fill="${fill}"/>`;
}

function aceArt(suit) {
  const { color } = SUITS[suit];
  const ring =
    `<circle cx="${CX}" cy="${CY}" r="86" fill="none" stroke="${color}" stroke-opacity="0.16" stroke-width="12"/>` +
    `<circle cx="${CX}" cy="${CY}" r="86" fill="none" stroke="${color}" stroke-width="5"/>` +
    `<circle cx="${CX}" cy="${CY}" r="86" fill="none" stroke="${WHITE}" stroke-opacity="0.86" stroke-width="1.9"/>` +
    `<circle cx="${CX}" cy="${CY}" r="70" fill="none" stroke="${WHITE}" stroke-opacity="0.24" stroke-width="1.6" stroke-dasharray="3 10"/>` +
    star(56, 110, 10, color) + star(194, 110, 10, color) +
    star(56, 240, 10, color) + star(194, 240, 10, color);
  return ring + suitMark(suit, CX, CY, 140, 'pip');
}

function pipArt(suit, rank) {
  return PIPS[rank]
    .map(([x, y]) => suitMark(suit, x, y, PIP_SIZE, 'pip', y > CY + 0.01))
    .join('');
}

// Court cards: an art-deco octagon, a big suit sigil behind the figure so a
// pink court card still says heart or diamond, and a bold filled portrait.
const COURT_SIGIL_SCALE = 1.56;
const COURT_SIGIL_GLOW_SCALE = 1.6;

function courtFrame(suit) {
  const { color, shape } = SUITS[suit];
  const octagon = 'M52 82H198L220 104V292L198 314H52L30 292V104Z';
  const glowTf = `translate(125 188) scale(${COURT_SIGIL_GLOW_SCALE})`;
  const sigilTf = `translate(125 188) scale(${COURT_SIGIL_SCALE})`;
  return (
    `<path d="${octagon}" fill="${GLASS_LIGHT}" fill-opacity="0.58"/>` +
    `<path d="${octagon}" fill="none" stroke="${color}" stroke-opacity="0.16" stroke-width="8" stroke-linejoin="round"/>` +
    `<path data-part="court-frame" d="${octagon}" fill="none" stroke="${color}" stroke-opacity="0.85" stroke-width="2.4" stroke-linejoin="round"/>` +
    `<path data-part="court-glow" transform="${glowTf}" d="${shape}" fill="${color}" fill-opacity="0.16"/>` +
    `<path data-part="court-sigil" transform="${sigilTf}" d="${shape}" fill="${color}" fill-opacity="0.18" stroke="${color}" stroke-opacity="0.8" stroke-width="2.4" stroke-linejoin="round"/>` +
    `<path transform="${sigilTf}" d="${shape}" fill="none" stroke="${WHITE}" stroke-opacity="0.45" stroke-width="0.8" stroke-linejoin="round"/>`
  );
}

function kingFigure(suit) {
  const { color } = SUITS[suit];
  const W = WHITE;
  const D = GLASS_DEEP;
  return (
    // rays behind the crown
    `<path d="M98 118L88 96M111 110L106 86M125 108V82M139 110L144 86M152 118L162 96" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"/>` +
    // shoulders and armour
    `<path data-part="court-figure" d="M50 304C50 268 72 242 100 228L125 250L150 228C178 242 200 268 200 304Z" fill="${color}" stroke="${W}" stroke-opacity="0.75" stroke-width="4" stroke-linejoin="round"/>` +
    `<path d="M100 228L125 260L150 228L138 216H112Z" fill="${D}"/>` +
    `<path d="M125 260V304" stroke="${W}" stroke-opacity="0.7" stroke-width="4" stroke-linecap="round"/>` +
    `<circle cx="76" cy="262" r="8" fill="${W}"/><circle cx="174" cy="262" r="8" fill="${W}"/>` +
    badge(suit, 125, 288, 30) +
    // neck and gorget
    `<path d="M112 198H138V232H112Z" fill="${W}"/>` +
    `<path d="M108 210H142L148 228H102Z" fill="${D}"/>` +
    `<path d="M108 210H142" stroke="${W}" stroke-opacity="0.5" stroke-width="2.4" stroke-linecap="round"/>` +
    // face
    `<path d="M97 142C97 124 109 112 125 112C141 112 153 124 153 142V166C153 190 141 204 125 204C109 204 97 190 97 166Z" fill="${W}"/>` +
    // beard and mouth
    `<path d="M99 166C101 188 111 208 125 208C139 208 149 188 151 166C146 180 137 188 125 188C113 188 104 180 99 166Z" fill="${D}"/>` +
    `<path d="M116 190Q125 196 134 190" fill="none" stroke="${W}" stroke-width="3.2" stroke-linecap="round"/>` +
    // visor
    `<rect x="95" y="146" width="60" height="16" rx="8" fill="${D}" stroke="${color}" stroke-width="2.6"/>` +
    `<path d="M104 150l6 8M140 150l6 8" stroke="${W}" stroke-width="2.4" stroke-linecap="round"/>` +
    // side hair
    `<path d="M96 144C87 156 86 174 93 190L104 179Z" fill="${color}"/>` +
    `<path d="M154 144C163 156 164 174 157 190L146 179Z" fill="${color}"/>` +
    // crown
    `<path d="M86 134L93 90L111 113L125 80L139 113L157 90L164 134Z" fill="${color}" stroke="${W}" stroke-opacity="0.9" stroke-width="4" stroke-linejoin="round"/>` +
    `<rect x="86" y="126" width="78" height="12" rx="4" fill="${D}" stroke="${W}" stroke-opacity="0.85" stroke-width="2.4"/>` +
    star(125, 108, 9, W) +
    `<circle cx="99" cy="132" r="4" fill="${W}"/><circle cx="151" cy="132" r="4" fill="${W}"/>` +
    // scepter
    `<path d="M199 132V304" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round"/>` +
    `<path d="M199 132V304" fill="none" stroke="${W}" stroke-opacity="0.85" stroke-width="2.4" stroke-linecap="round"/>` +
    `<circle cx="199" cy="120" r="12" fill="${W}"/>` +
    `<circle cx="199" cy="120" r="12" fill="none" stroke="${color}" stroke-width="4"/>` +
    badge(suit, 199, 120, 16, color)
  );
}

function queenFigure(suit) {
  const { color } = SUITS[suit];
  const W = WHITE;
  const D = GLASS_DEEP;
  return (
    // hair mass
    `<path data-part="court-figure" d="M84 146C84 110 102 92 125 92C148 92 166 110 166 146V206C166 222 154 232 140 226L134 202H116L110 226C96 232 84 222 84 206Z" fill="${color}" stroke="${W}" stroke-opacity="0.75" stroke-width="4" stroke-linejoin="round"/>` +
    // shoulders and gown
    `<path d="M58 304C58 266 80 240 108 224H142C170 240 192 266 192 304Z" fill="${color}" stroke="${W}" stroke-opacity="0.75" stroke-width="4" stroke-linejoin="round"/>` +
    `<path d="M108 224C108 242 116 254 125 254C134 254 142 242 142 224" fill="none" stroke="${W}" stroke-width="4"/>` +
    `<path d="M112 274H138L134 304H116Z" fill="${D}" fill-opacity="0.5"/>` +
    badge(suit, 125, 290, 26) +
    // neck and choker
    `<path d="M113 194H137V226H113Z" fill="${W}"/>` +
    `<rect x="112" y="208" width="26" height="7" rx="3.5" fill="${D}"/>` +
    // face
    `<path d="M101 130C101 112 112 102 125 102C138 102 149 112 149 130V164C149 184 138 196 125 196C112 196 101 184 101 164Z" fill="${W}"/>` +
    // side locks
    `<path d="M101 122C92 136 90 160 96 182L108 170C104 154 104 136 108 124Z" fill="${color}"/>` +
    `<path d="M149 122C158 136 160 160 154 182L142 170C146 154 146 136 142 124Z" fill="${color}"/>` +
    // tiara
    `<path d="M94 120L92 92L109 106L125 88L141 106L158 92L156 120Z" fill="${color}" stroke="${W}" stroke-opacity="0.9" stroke-width="4" stroke-linejoin="round"/>` +
    star(125, 102, 9, W) +
    // visor
    `<rect x="101" y="142" width="48" height="14" rx="7" fill="${D}" stroke="${color}" stroke-width="2.6"/>` +
    `<path d="M109 146l5 6M136 146l5 6" stroke="${W}" stroke-width="2.2" stroke-linecap="round"/>` +
    // lips
    `<path d="M115 172Q125 181 135 172Q125 168 115 172Z" fill="${color}"/>` +
    // earrings
    star(91, 162, 7, W) + star(159, 162, 7, W) +
    // raised arm and orb
    `<path d="M164 258C180 250 184 232 184 218" fill="none" stroke="${color}" stroke-width="12" stroke-linecap="round"/>` +
    `<path d="M164 258C180 250 184 232 184 218" fill="none" stroke="${W}" stroke-opacity="0.6" stroke-width="3" stroke-linecap="round"/>` +
    `<circle cx="184" cy="198" r="15" fill="${color}" stroke="${W}" stroke-width="4"/>` +
    badge(suit, 184, 198, 20, W)
  );
}

function jackFigure(suit) {
  const { color } = SUITS[suit];
  const W = WHITE;
  const D = GLASS_DEEP;
  return (
    // popped jacket collar and shoulders
    `<path d="M104 224L84 200L104 216L113 240Z" fill="${color}" stroke="${W}" stroke-opacity="0.8" stroke-width="3.5" stroke-linejoin="round"/>` +
    `<path d="M146 224L166 200L146 216L137 240Z" fill="${color}" stroke="${W}" stroke-opacity="0.8" stroke-width="3.5" stroke-linejoin="round"/>` +
    `<path data-part="court-figure" d="M54 304C54 266 76 240 104 224H146C174 240 196 266 196 304Z" fill="${color}" stroke="${W}" stroke-opacity="0.75" stroke-width="4" stroke-linejoin="round"/>` +
    `<path d="M104 224L125 260L146 224L134 212H116Z" fill="${D}"/>` +
    // chest lightning bolt
    `<path d="M130 264L116 288H127L119 304L142 282H130Z" fill="${W}"/>` +
    badge(suit, 80, 274, 24) +
    // neck and choker
    `<path d="M112 190H138V226H112Z" fill="${W}"/>` +
    `<rect x="112" y="196" width="26" height="8" rx="4" fill="${D}"/>` +
    `<path d="M115 200H135" stroke="${W}" stroke-opacity="0.5" stroke-width="2" stroke-linecap="round"/>` +
    // face
    `<path d="M103 136C103 120 113 110 125 110C137 110 147 120 147 136V162C147 180 137 192 125 192C113 192 103 180 103 162Z" fill="${W}"/>` +
    // side hair
    `<path d="M103 126C94 140 93 158 98 174L108 164C105 152 105 138 108 128Z" fill="${color}"/>` +
    `<path d="M147 126C156 140 157 158 152 174L142 164C145 152 145 138 142 128Z" fill="${color}"/>` +
    // peaked cap
    `<path d="M86 128C86 100 104 84 127 84C150 84 166 102 166 128Z" fill="${color}" stroke="${W}" stroke-opacity="0.9" stroke-width="4" stroke-linejoin="round"/>` +
    `<path d="M82 128C110 118 152 118 178 132L172 144C146 132 110 132 88 142Z" fill="${color}" stroke="${W}" stroke-opacity="0.9" stroke-width="3.5" stroke-linejoin="round"/>` +
    // bolt badge on cap
    `<path d="M131 96L117 116H127L119 132L143 106H131Z" fill="${W}"/>` +
    // goggles
    `<rect x="100" y="144" width="50" height="14" rx="7" fill="${D}" stroke="${color}" stroke-width="2.6"/>` +
    `<path d="M108 148l5 6M135 148l5 6" stroke="${W}" stroke-width="2.2" stroke-linecap="round"/>` +
    // smirk
    `<path d="M116 172Q126 180 138 168" fill="none" stroke="${D}" stroke-width="3.5" stroke-linecap="round"/>` +
    // earring
    star(152, 166, 7, W)
  );
}

function courtArt(suit, rank) {
  const { color } = SUITS[suit];
  const figure =
    rank === 11 ? jackFigure(suit) : rank === 12 ? queenFigure(suit) : kingFigure(suit);
  const base =
    `<path d="M84 326H166" fill="none" stroke="${color}" stroke-opacity="0.6" stroke-width="3" stroke-linecap="round"/>` +
    star(125, 326, 7, color);
  return courtFrame(suit) + figure + base;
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
 * The back shared by every card: a striped sunset over a neon grid on a
 * plum field, with an arch and stars across the top fifth.
 * @returns {string} a complete <svg> element
 */
export function cardBackSvg() {
  const pink = '#ff2d8a';
  const orange = '#ff9a3c';
  const cyan = '#19e6ff';
  const violet = '#8b5cff';
  const dark = BACK_DEEP;

  // A diamond lattice inside the inner panel, clipped to its box.
  const [x0, y0, x1, y1] = [24, 24, 226, 326];
  let lattice = '';
  for (let c = -320; c <= 240; c += 44) {
    const ya = Math.max(y0, x0 - c);
    const yb = Math.min(y1, x1 - c);
    if (yb - ya > 1) lattice += `M${num(ya + c)} ${num(ya)}L${num(yb + c)} ${num(yb)}`;
  }
  for (let c = 46; c <= 566; c += 44) {
    const ya = Math.max(y0, c - x1);
    const yb = Math.min(y1, c - x0);
    if (yb - ya > 1) lattice += `M${num(c - ya)} ${num(ya)}L${num(c - yb)} ${num(yb)}`;
  }

  // Striped synthwave sun.
  const sunY = 166;
  const sunR = 52;
  const slats = [
    [156, 6],
    [167, 7],
    [179, 8],
    [192, 9],
    [206, 9],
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
      const r1 = sunR + 12;
      const r2 = sunR + 24;
      return `M${num(CX + Math.cos(rad) * r1)} ${num(sunY + Math.sin(rad) * r1)}L${num(CX + Math.cos(rad) * r2)} ${num(sunY + Math.sin(rad) * r2)}`;
    })
    .join('');

  const horizon = 236;
  const grid = (
    `M40 ${horizon}H210` +
    'M125 236L46 310M125 236L72 310M125 236L98 310M125 236L125 310' +
    'M125 236L152 310M125 236L178 310M125 236L204 310' +
    `M72 256H178M58 274H192M46 294H204`
  );

  const body =
    `<rect x="0" y="0" width="${WIDTH}" height="${HEIGHT}" rx="16" fill="${BACK_GLASS}"/>` +
    `<path d="M18 2H232C240 2 246 8 248 18V70C190 50 120 38 2 32V18C2 10 10 2 18 2Z" fill="${violet}" fill-opacity="0.35"/>` +
    `<path d="${lattice}" fill="none" stroke="${violet}" stroke-opacity="0.26" stroke-width="1.6"/>` +
    `<rect x="20" y="20" width="${WIDTH - 40}" height="${HEIGHT - 40}" rx="9" fill="none" stroke="${cyan}" stroke-opacity="0.85" stroke-width="3"/>` +
    `<rect x="5" y="5" width="${WIDTH - 10}" height="${HEIGHT - 10}" rx="13" fill="none" stroke="${pink}" stroke-opacity="0.18" stroke-width="14"/>` +
    `<rect x="5" y="5" width="${WIDTH - 10}" height="${HEIGHT - 10}" rx="13" fill="none" stroke="${pink}" stroke-width="6.5"/>` +
    `<rect x="5" y="5" width="${WIDTH - 10}" height="${HEIGHT - 10}" rx="13" fill="none" stroke="${WHITE}" stroke-opacity="0.86" stroke-width="2.4"/>` +
    // top and bottom arches: the pattern a stacked back shows
    `<path data-part="back-arch" d="M44 60Q125 22 206 60" fill="none" stroke="${pink}" stroke-opacity="0.85" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M44 60Q125 22 206 60" fill="none" stroke="${WHITE}" stroke-opacity="0.75" stroke-width="1.4" stroke-linecap="round"/>` +
    `<path d="M44 290Q125 328 206 290" fill="none" stroke="${pink}" stroke-opacity="0.85" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M44 290Q125 328 206 290" fill="none" stroke="${WHITE}" stroke-opacity="0.75" stroke-width="1.4" stroke-linecap="round"/>` +
    star(125, 38, 9, cyan) + star(78, 48, 6, cyan) + star(172, 48, 6, cyan) +
    star(125, 312, 9, cyan) + star(78, 302, 6, cyan) + star(172, 302, 6, cyan) +
    // sun and grid emblem
    `<circle cx="${CX}" cy="${sunY}" r="${sunR + 18}" fill="${pink}" fill-opacity="0.14"/>` +
    `<circle data-part="emblem-sun" cx="${CX}" cy="${sunY}" r="${sunR}" fill="${orange}"/>` +
    stripes +
    `<circle cx="${CX}" cy="${sunY}" r="${sunR}" fill="none" stroke="${pink}" stroke-width="4"/>` +
    `<circle cx="${CX}" cy="${sunY}" r="${sunR}" fill="none" stroke="${WHITE}" stroke-opacity="0.55" stroke-width="1.4"/>` +
    `<path d="${rays}" fill="none" stroke="${pink}" stroke-width="4" stroke-linecap="round"/>` +
    `<path data-part="emblem-grid" d="${grid}" fill="none" stroke="${cyan}" stroke-opacity="0.9" stroke-width="2.6" stroke-linecap="round"/>`;

  return svg('Face-down card', body);
}
