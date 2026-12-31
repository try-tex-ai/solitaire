// Original playing-card artwork, returned as SVG strings.
//
// Nothing here touches the page. The markup uses no ids, <style>, <text>, fonts
// or images, so any number of cards can sit inline on one page and every rank
// looks the same on every device. See README.md for the interface.

const WIDTH = 250;
const HEIGHT = 350;
const CX = WIDTH / 2;
const CY = HEIGHT / 2;

const PAPER = '#fffdf6';
const EDGE = '#b5ad9b';
const RED = '#c01f2e';
const BLACK = '#1b2030';
const GOLD = '#e0ad45';
const GOLD_DARK = '#8f6417';
const SKIN = '#f7dcc2';

// Each `shape` is centred on 0,0 and about 100 units tall.
const SUITS = {
  clubs: {
    color: BLACK,
    accent: '#2f7a5b',
    hair: '#6b4226',
    shape:
      'M-22 -25a22 22 0 1 1 44 0a22 22 0 1 1 -44 0Z' +
      'M-47 11a22 22 0 1 1 44 0a22 22 0 1 1 -44 0Z' +
      'M3 11a22 22 0 1 1 44 0a22 22 0 1 1 -44 0Z' +
      'M-9 -10H9L10 8L5 14C5 32 9 43 18 48H-18C-9 43 -5 32 -5 14L-10 8Z',
  },
  diamonds: {
    color: RED,
    accent: '#27717f',
    hair: '#c98a35',
    shape:
      'M0 -50C10 -30 23 -13 39 0C23 13 10 30 0 50C-10 30 -23 13 -39 0C-23 -13 -10 -30 0 -50Z',
  },
  hearts: {
    color: RED,
    accent: '#34518c',
    hair: '#8a4a22',
    shape:
      'M0 46C-12 27 -46 8 -46 -18C-46 -34 -35 -44 -23 -44C-12 -44 -4 -37 0 -26' +
      'C4 -37 12 -44 23 -44C35 -44 46 -34 46 -18C46 8 12 27 0 46Z',
  },
  spades: {
    color: BLACK,
    accent: '#3f62a3',
    hair: '#4a3a34',
    shape:
      'M0 -48C12 -28 46 -12 46 13C46 28 36 36 25 36C16 36 8 31 4 23C5 35 9 43 18 48' +
      'H-18C-9 43 -5 35 -4 23C-8 31 -16 36 -25 36C-36 36 -46 28 -46 13C-46 -12 -12 -28 0 -48Z',
  },
};

const RANK_NAMES = [
  'Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King',
];

// Corner ranks, drawn as strokes on a 56-unit-high grid. `serif` strokes are thinner.
const GLYPHS = [
  { w: 42, d: 'M7 53L21 5L35 53M12 37H30', serif: 'M0 53.5H14M28 53.5H42' },
  { w: 40, d: 'M6 18C6 9 12 4.5 20 4.5C29 4.5 34 10 34 17.5C34 28 23 34 7 51.5H37' },
  { w: 40, d: 'M6 14C8 8 13 4.5 20 4.5C28 4.5 33 9 33 15.5C33 22.5 27 26.5 17 26.5C28 26.5 35 31 35 39C35 47 28 51.5 20 51.5C12 51.5 6 48 5 41' },
  { w: 41, d: 'M28 56V6L5 39H41' },
  { w: 40, d: 'M34 4.5H11L8.5 26C12 23 16 22 20 22C29 22 35 28 35 36.5C35 46 28 51.5 19.5 51.5C12 51.5 6.5 48 5 42' },
  { w: 40, d: 'M33 11C30 6.5 26 4.5 21 4.5C11 4.5 5 14 5 32C5 45 11 51.5 20 51.5C29 51.5 35 45.5 35 36.5C35 28 29 22.5 21 22.5C13 22.5 6 27 5 35' },
  { w: 38, d: 'M3 4.5H34C25 18 17 35 15 56', serif: 'M2.5 2V14' },
  { w: 40, d: 'M20 4.5C28 4.5 32.5 9 32.5 15C32.5 21 28 26 20 26C12 26 7.5 21 7.5 15C7.5 9 12 4.5 20 4.5ZM20 26C29 26 35 31 35 38.5C35 46.5 29 51.5 20 51.5C11 51.5 5 46.5 5 38.5C5 31 11 26 20 26Z' },
  { w: 40, d: 'M7 45C10 49.5 14 51.5 19 51.5C29 51.5 35 42 35 24C35 11 29 4.5 20 4.5C11 4.5 5 10.5 5 19.5C5 28 11 33.5 19 33.5C27 33.5 34 29 35 21' },
  { w: 53, d: 'M2 13L11 6V56M36.5 4.5C44 4.5 48.5 13 48.5 28C48.5 43 44 51.5 36.5 51.5C29 51.5 24.5 43 24.5 28C24.5 13 29 4.5 36.5 4.5Z' },
  { w: 37, d: 'M27 3V37C27 47 23 51.5 16 51.5C9 51.5 5 47 5 39', serif: 'M16 2.5H37' },
  { w: 42, d: 'M20 4.5C30 4.5 35.5 13 35.5 27C35.5 41 30 49.5 20 49.5C10 49.5 4.5 41 4.5 27C4.5 13 10 4.5 20 4.5ZM20 36L37 52' },
  { w: 42, d: 'M10 1V55M35 3L11 33M18 25L35 53', serif: 'M1 2.5H19M1 53.5H19M27 2.5H42M27 53.5H42' },
];

// Pip centres as on traditional cards. Pips below the middle are drawn upside down.
const L = 66;
const R = WIDTH - L;
const TOP = 102;
const BOTTOM = HEIGHT - TOP;
const ROW = (BOTTOM - TOP) / 3; // spacing in the four-pip columns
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
const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const line = (d, stroke, width, extra = '') =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}"${extra}/>`;
const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;

/** Draws `markup` as given and again turned half way round the card. */
const bothEnds = (markup) =>
  `<g>${markup}</g><g transform="rotate(180 ${CX} ${CY})">${markup}</g>`;

function suitMark(suit, x, y, size, part, flip = false) {
  const { shape, color } = SUITS[suit];
  const s = num(size / 100);
  const turn = flip ? ' rotate(180)' : '';
  return `<path data-part="${part}" transform="translate(${num(x)} ${num(y)}) scale(${s})${turn}" d="${shape}" fill="${color}"/>`;
}

const CORNER_SCALE = 1.1;

// Rank and suit sit side by side so that both show in the top fifth of a card.
function corner(suit, rank) {
  const { w, d, serif } = GLYPHS[rank - 1];
  const { color } = SUITS[suit];
  const x = 14;
  const round = ' stroke-linejoin="round"';
  return (
    `<g data-part="rank" transform="translate(${x} 7) scale(${CORNER_SCALE})">` +
    line(d, color, 9, round) +
    (serif ? line(serif, color, 5) : '') +
    '</g>' +
    suitMark(suit, x + w * CORNER_SCALE + 34, 38, 54, 'corner-suit')
  );
}

function aceArt(suit) {
  const { color } = SUITS[suit];
  if (suit !== 'spades') {
    return suitMark(suit, CX, CY, 116, 'pip');
  }
  // The ace of spades is traditionally the showpiece of the pack.
  const sprig =
    line('M125 92C112 82 98 84 90 94C100 98 114 98 125 92C136 82 152 84 160 94C150 98 136 98 125 92', color, 2.5) +
    dot(125, 82, 3.5, color);
  return (
    suitMark(suit, CX, CY, 150, 'pip') +
    line('M125 131C136 149 163 163 163 188C163 200 151 204 141 197M125 131C114 149 87 163 87 188C87 200 99 204 109 197', PAPER, 3, ' stroke-linecap="round"') +
    path('M125 152C130 162 138 169 147 175C138 181 130 188 125 198C120 188 112 181 103 175C112 169 120 162 125 152Z', PAPER) +
    dot(125, 175, 6, color) +
    bothEnds(sprig)
  );
}

function pipArt(suit, rank) {
  return PIPS[rank]
    .map(([x, y]) => suitMark(suit, x, y, 44, 'pip', y > CY + 0.01))
    .join('');
}

// Court cards. Each function draws the upper half of a two-ended figure, inside
// the frame (x 26-224, y 78-272) and ending exactly on the middle line.

const face = (y) =>
  `<ellipse cx="125" cy="${y}" rx="15" ry="18" fill="${SKIN}" stroke="${BLACK}" stroke-width="1.5"/>` +
  line(`M115 ${y - 6}q4 -3 7 0M128 ${y - 6}q4 -3 7 0`, BLACK, 1.6) +
  dot(118.8, y - 1.5, 1.8, BLACK) +
  dot(131.2, y - 1.5, 1.8, BLACK) +
  line(`M125 ${y - 2}l-2 6h3`, BLACK, 1.2);

const OUTLINE = ` stroke="${BLACK}" stroke-width="1.5" stroke-linejoin="round"`;

function robe({ color, accent }) {
  return (
    path('M46 175C48 154 68 145 101 138H149C182 145 202 154 204 175Z', color, OUTLINE) +
    path('M105 138H145L154 175H96Z', accent, OUTLINE) +
    line('M103 139L93 175M147 139L157 175', GOLD, 4) +
    line('M64 175C66 164 74 157 86 152M186 175C184 164 176 157 164 152', GOLD, 3)
  );
}

function king(suit) {
  const { hair } = suit;
  const sword =
    path('M187 86L192 94V146H182V94Z', '#dfe5ea', OUTLINE) +
    line('M187 95V144', '#8b97a3', 1.5) +
    path('M174 145H200V151H174Z', GOLD, OUTLINE) +
    path('M184 151H190V171H184Z', GOLD_DARK, OUTLINE) +
    path('M177 154H197V166H177Z', SKIN, OUTLINE) +
    line('M178 158H196M178 162H196', BLACK, 1);
  const ermine =
    path('M84 143C96 137 108 134 125 134C142 134 154 137 166 143L160 159C148 153 138 151 125 151C112 151 102 153 90 159Z', '#ffffff', OUTLINE) +
    line('M95 145v6M106 141v6M144 141v6M155 145v6', BLACK, 2.5);
  return (
    robe(suit) + ermine +
    path('M106 100C98 112 100 128 108 134H142C150 128 152 112 144 100Z', hair, OUTLINE) +
    face(116) +
    path('M109 117C108 140 116 152 125 157C134 152 142 140 141 117C138 124 133 126 125 122C117 126 112 124 109 117Z', hair, OUTLINE) +
    line('M120 130q5 3 10 0', SKIN, 2) +
    path('M103 105L98 86L112 95L125 81L138 95L152 86L147 105C133 101 117 101 103 105Z', GOLD, OUTLINE) +
    dot(98, 86, 2.8, GOLD_DARK) + dot(152, 86, 2.8, GOLD_DARK) +
    dot(125, 95, 3.2, suit.color) + dot(113, 98.5, 2, suit.accent) + dot(137, 98.5, 2, suit.accent) +
    sword
  );
}

function queen(suit) {
  const { color, accent, hair } = suit;
  const petals = [[187, 95], [196, 102], [192.5, 112], [181.5, 112], [178, 102]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="${color}" stroke="${PAPER}" stroke-width="1"/>`)
    .join('');
  const flower =
    line('M187 110C190 128 184 142 187 172', '#2f7a5b', 3) +
    path('M187 138C194 128 202 128 206 131C202 139 194 142 187 138Z', '#2f7a5b') +
    petals + dot(187, 104, 5, GOLD) +
    path('M178 152C184 148 194 149 197 154C196 162 186 165 178 162Z', SKIN, OUTLINE);
  return (
    path('M125 90C96 90 92 116 94 132C95 146 88 152 84 160H166C162 152 155 146 156 132C158 116 154 90 125 90Z', hair, OUTLINE) +
    path('M46 175C48 158 70 151 98 145L125 168L152 145C180 151 202 158 204 175Z', color, OUTLINE) +
    path('M117 128H133V141L152 146L125 170L98 146L117 141Z', SKIN, OUTLINE) +
    line('M97 145L125 169L153 145', GOLD, 4) +
    line('M64 175C66 167 74 161 86 157M186 175C184 167 176 161 164 157', accent, 4) +
    line('M112 145Q125 157 138 145', accent, 2) + dot(125, 153, 3.4, accent) +
    face(116) +
    path('M109 113C110 102 118 98 125 98C132 98 140 102 141 113C147 98 136 91 125 91C114 91 103 98 109 113Z', hair) +
    path('M120 126Q125 123.5 130 126Q125 131 120 126Z', RED) +
    path('M105 101L103 90L114 93L119 85L125 81L131 85L136 93L147 90L145 101C132 95 118 95 105 101Z', GOLD, OUTLINE) +
    dot(125, 90, 3, color) + dot(103, 90, 2.2, PAPER) + dot(147, 90, 2.2, PAPER) +
    flower
  );
}

function jack(suit) {
  const { color, accent, hair } = suit;
  const halberd =
    line('M187 90V175', GOLD_DARK, 4.5) +
    path('M187 81L192 93H182Z', '#dfe5ea', OUTLINE) +
    path('M189 97C196 98 202 94 206 91C209 101 209 109 206 119C202 115 196 112 189 113Z', '#dfe5ea', OUTLINE) +
    path('M185 100L173 105L185 110Z', '#dfe5ea', OUTLINE) +
    path('M179 149H196V161H179Z', SKIN, OUTLINE) +
    line('M180 153H195M180 157H195', BLACK, 1);
  return (
    path('M46 175C48 156 70 148 103 140H147C180 148 202 156 204 175Z', accent, OUTLINE) +
    path('M101 140H149L156 175H94Z', color, OUTLINE) +
    line('M125 146V175', GOLD, 3) +
    line('M112 150L125 158L138 150M110 162L125 170L140 162', GOLD, 2.5) +
    line('M72 175L80 151M178 175L170 151', GOLD, 3) +
    path('M104 137C112 144 138 144 146 137L150 146C138 153 112 153 100 146Z', PAPER, OUTLINE) +
    path('M105 102C99 114 99 128 103 137C110 140 114 136 114 130H136C136 136 140 140 147 137C151 128 151 114 145 102Z', hair, OUTLINE) +
    face(117) +
    line('M120 127.5Q125 130.5 130 127.5', RED, 2) +
    path('M101 106C99 93 109 86 125 86C143 86 153 93 149 106C134 101 116 101 101 106Z', color, OUTLINE) +
    line('M101.5 105C116 100 134 100 148.5 105', GOLD, 4) +
    path('M143 97C148 86 159 81 168 84C166 95 156 101 143 97Z', PAPER, OUTLINE) +
    line('M144 96.5C151 94 159 89 166 85', BLACK, 1.2) +
    halberd
  );
}

const COURTS = { 11: jack, 12: queen, 13: king };

function courtArt(suit, rank) {
  const half = COURTS[rank](SUITS[suit]) + suitMark(suit, 58, 108, 44, 'court-suit');
  return (
    `<rect x="26" y="78" width="198" height="194" rx="5" fill="#faf0d8"/>` +
    bothEnds(half) +
    line(`M26 ${CY}H224`, BLACK, 7) +
    line(`M26 ${CY}H224`, GOLD, 4) +
    `<rect x="26" y="78" width="198" height="194" rx="5" fill="none" stroke="${SUITS[suit].color}" stroke-width="2.5"/>`
  );
}

function svg(label, paper, body) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${label}">` +
    `<rect x="1.5" y="1.5" width="${WIDTH - 3}" height="${HEIGHT - 3}" rx="16" fill="${paper}" stroke="${EDGE}" stroke-width="3"/>` +
    `${body}</svg>`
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
  return svg(`${RANK_NAMES[rank - 1]} of ${suit}`, PAPER, art + bothEnds(corner(suit, rank)));
}

/**
 * The back shared by every card. It looks the same either way up.
 * @returns {string} a complete <svg> element
 */
export function cardBackSvg() {
  const navy = '#1f3b63';
  const pale = '#f1dfb4';
  // A lattice of 25-unit diamonds inside x 25-225, y 25-325.
  let lattice = '';
  let studs = '';
  for (let y = 25; y < 325; y += 50) {
    for (let x = 25; x < 225; x += 50) {
      lattice += `M${x + 25} ${y}L${x + 50} ${y + 25}L${x + 25} ${y + 50}L${x} ${y + 25}Z`;
      studs += `M${x + 25} ${y + 17}l8 8l-8 8l-8 -8Z`;
    }
  }
  const medallion =
    `<circle cx="${CX}" cy="${CY}" r="58" fill="${navy}" stroke="${pale}" stroke-width="4"/>` +
    `<circle cx="${CX}" cy="${CY}" r="49" fill="none" stroke="${GOLD}" stroke-width="2"/>`;
  const petal = 'M125 171C109 157 111 141 125 130C139 141 141 157 125 171Z';
  let rosette = '';
  for (const angle of [45, 135, 225, 315, 0, 90, 180, 270]) {
    rosette += `<path d="${petal}" fill="${angle % 90 ? GOLD : pale}" transform="rotate(${angle} ${CX} ${CY})"/>`;
  }
  return svg(
    'Face-down card',
    PAPER,
    `<rect x="13" y="13" width="224" height="324" rx="9" fill="${navy}"/>` +
      line(lattice, pale, 2.5, ' stroke-opacity="0.75"') +
      path(studs, GOLD) +
      `<rect x="21" y="21" width="208" height="308" rx="4" fill="none" stroke="${pale}" stroke-width="3"/>` +
      medallion + rosette + dot(CX, CY, 7, navy),
  );
}
