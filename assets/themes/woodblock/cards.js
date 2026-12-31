// Woodblock-print playing-card artwork, returned as SVG strings.
//
// Original artwork made for this project in the spirit of a Japanese woodblock
// print: warm washi paper, brush-ink ranks, hand-cut suit shapes with keyblock
// outlines, and flat indigo, vermilion, ochre and foam-white colour.
//
// Nothing here touches the page. The markup uses no ids, <style>, <text>, fonts
// or images, so any number of cards can sit inline together.

const WIDTH = 250;
const HEIGHT = 350;
const CX = WIDTH / 2;
const CY = HEIGHT / 2;

const PAPER = '#fbf2dc';
const PAPER_LIGHT = '#fdf8ec';
const PAPER_SHADE = '#ead7b4';
const INK = '#1f2b37';
const INK_SOFT = '#465766';
const VERMILION = '#bd3a24';
const VERMILION_DARK = '#8d2617';
const OCHRE = '#d79a3a';
const OCHRE_DARK = '#96621a';
const INDIGO = '#244f73';
const INDIGO_DARK = '#17344d';
const INDIGO_LIGHT = '#6592ac';
const FOAM = '#fbf4e4';
const SKIN = '#f2c9a0';

// Each shape is centred on 0,0, about 100 units tall, and has a bold keyblock outline.
const SUITS = {
  clubs: {
    color: INK,
    accent: OCHRE,
    shape:
      'M-21 -24a22 22 0 1 1 44 0a22 22 0 1 1 -44 0Z' +
      'M-45 12a22 22 0 1 1 44 0a22 22 0 1 1 -44 0Z' +
      'M1 12a22 22 0 1 1 44 0a22 22 0 1 1 -44 0Z' +
      'M-8 -8H8L9 10C9 29 13 40 22 47H-22C-13 40 -9 29 -9 10Z',
  },
  diamonds: {
    color: VERMILION,
    accent: INDIGO,
    shape:
      'M0 -51C9 -32 25 -13 41 0C25 13 9 32 0 51C-9 32 -25 13 -41 0C-25 -13 -9 -32 0 -51Z',
  },
  hearts: {
    color: VERMILION,
    accent: OCHRE,
    shape:
      'M0 47C-10 30 -48 10 -48 -17C-48 -35 -36 -46 -22 -46C-11 -46 -4 -39 0 -28' +
      'C4 -39 11 -46 22 -46C36 -46 48 -35 48 -17C48 10 10 30 0 47Z',
  },
  spades: {
    color: INK,
    accent: INDIGO_LIGHT,
    shape:
      'M0 -50C11 -30 46 -13 46 13C46 29 36 38 25 38C16 38 8 32 4 23' +
      'C5 34 9 42 18 48H-18C-9 42 -5 34 -4 23C-8 32 -16 38 -25 38' +
      'C-36 38 -46 29 -46 13C-46 -13 -11 -30 0 -50Z',
  },
};

const RANK_NAMES = [
  'Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King',
];

// Calligraphic, brush-cut ranks on a 56-unit-high grid. Round caps and joins and a
// slightly generous stroke give the look of a loaded brush.
const GLYPHS = [
  { w: 40.4, d: 'M5 52L20 4L36 52M11 36H30', serif: 'M3 52H13M28 52H38' },
  { w: 41.3, d: 'M5 17C5 9 12 4 20 4C29 4 34 9 34 16C34 24 27 31 6 52H37' },
  { w: 40.3, d: 'M6 13C8 7 14 4 21 4C29 4 34 8 34 15C34 22 28 26 19 26C30 26 36 31 36 39C36 47 29 52 20 52C12 52 6 48 5 41' },
  { w: 45.3, d: 'M28 56V5L4 39H41' },
  { w: 39.3, d: 'M34 4H10L8 25C12 22 16 21 20 21C29 21 35 27 35 36C35 46 28 52 19 52C12 52 6 48 5 42' },
  { w: 39.3, d: 'M33 10C30 6 26 4 21 4C11 4 5 14 5 32C5 45 11 52 20 52C29 52 35 46 35 37C35 28 29 22 21 22C13 22 6 27 5 35' },
  { w: 39.3, d: 'M4 4H35C26 18 18 34 15 56', serif: 'M2 2V14' },
  { w: 39.3, d: 'M20 4.5C28 4.5 32.5 9 32.5 15C32.5 21 28 26 20 26C12 26 7.5 21 7.5 15C7.5 9 12 4.5 20 4.5ZM20 26C29 26 35 31 35 38.5C35 46.5 29 51.5 20 51.5C11 51.5 5 46.5 5 38.5C5 31 11 26 20 26Z' },
  { w: 39.3, d: 'M7 45C10 49.5 14 51.5 19 51.5C29 51.5 35 42 35 24C35 11 29 4.5 20 4.5C11 4.5 5 10.5 5 19.5C5 28 11 33.5 19 33.5C27 33.5 34 29 35 21' },
  { w: 52.8, d: 'M5 15L12 7V53M36 4.5C44 4.5 48.5 13 48.5 28C48.5 43 44 51.5 36 51.5C29 51.5 24.5 43 24.5 28C24.5 13 29 4.5 36 4.5Z' },
  { w: 39.4, d: 'M27 4V37C27 47 23 51.5 16 51.5C9 51.5 5 47 5 39', serif: 'M16 2.1H37' },
  { w: 41.3, d: 'M20 4C30 4 35 12 35 27C35 42 30 49.5 20 49.5C10 49.5 5 42 5 27C5 12 10 4 20 4ZM24 37C29 41 33 46 37 52' },
  { w: 39.3, d: 'M10 4V52M35 4L11 30M17 25L35 52', serif: 'M3 2.1H17M3 53.9H17' },
];

// Pip centres as on traditional cards. Pips below the middle are drawn upside down.
const L = 71;
const R = WIDTH - L;
const TOP = 102;
const BOTTOM = HEIGHT - TOP;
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
const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
const line = (d, stroke, width, extra = '') =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const dot = (x, y, r, fill, extra = '') =>
  `<circle cx="${num(x)}" cy="${num(y)}" r="${num(r)}" fill="${fill}"${extra}/>`;

/** Draws `markup` as given and again turned half way round the card. */
const bothEnds = (markup) =>
  `<g>${markup}</g><g transform="rotate(180 ${CX} ${CY})">${markup}</g>`;

function suitMark(suit, x, y, size, part, flip = false, outline = 2.2) {
  const { shape, color } = SUITS[suit];
  const scale = size / 100;
  const turn = flip ? ' rotate(180)' : '';
  const stroke = outline > 0
    ? ` stroke="${INK}" stroke-width="${num(outline / scale)}" stroke-linejoin="round"`
    : '';
  return `<path data-part="${part}" transform="translate(${num(x)} ${num(y)}) scale(${num(scale)})${turn}" d="${shape}" fill="${color}"${stroke}/>`;
}

const CORNER_SCALE = 0.9;
const CORNER_X = 12.7;
const CORNER_Y = 12.7;
const CORNER_SUIT_SIZE = 46;
const CORNER_SUIT_Y = 38;
const CORNER_SUIT_GAP = 6.5;
const SUIT_HALF_UNITS = { clubs: 45, diamonds: 41, hearts: 48, spades: 46 };

const FRAME_INSET = 6.5;
const FRAME_STROKE = 1.2;

// Rank and suit sit side by side in the top fifth and left half of the card so
// both stay readable in a stacked column and in the draw-three fan.
function corner(suit, rank) {
  const { w, d, serif } = GLYPHS[rank - 1];
  const { color } = SUITS[suit];
  const outline = 2.1;
  const half = SUIT_HALF_UNITS[suit] * (CORNER_SUIT_SIZE / 100) + outline / 2;
  const suitX = CORNER_X + w * CORNER_SCALE + CORNER_SUIT_GAP + half;
  return (
    `<g data-part="rank" transform="translate(${CORNER_X} ${CORNER_Y}) scale(${CORNER_SCALE})">` +
    line(d, color, 8.6) +
    (serif ? line(serif, color, 4.8) : '') +
    '</g>' +
    suitMark(suit, suitX, CORNER_SUIT_Y, CORNER_SUIT_SIZE, 'corner-suit', false, outline)
  );
}

function seal(x, y, size = 16) {
  const s = num(size);
  const inner = size * 0.09;
  return (
    `<rect x="${num(x)}" y="${num(y)}" width="${s}" height="${s}" rx="${num(size * 0.12)}" fill="${VERMILION}"/>` +
    line(
      `M${num(x + size * 0.24)} ${num(y + size * 0.26)}H${num(x + size * 0.76)}` +
        `M${num(x + size * 0.5)} ${num(y + size * 0.26)}V${num(y + size * 0.74)}` +
        `M${num(x + size * 0.26)} ${num(y + size * 0.62)}H${num(x + size * 0.7)}` +
        `M${num(x + size * 0.26)} ${num(y + size * 0.76)}H${num(x + size * 0.56)}`,
      PAPER_LIGHT,
      num(inner),
    )
  );
}

function blossom(x, y, size, fill, centre = OCHRE) {
  let petals = '';
  for (let i = 0; i < 5; i += 1) {
    const angle = (Math.PI * 2 * i) / 5 - Math.PI / 2;
    petals += dot(
      x + Math.cos(angle) * size * 0.62,
      y + Math.sin(angle) * size * 0.62,
      size * 0.48,
      fill,
    );
  }
  return petals + dot(x, y, size * 0.34, centre);
}

function aceArt(suit) {
  let backdrop = '';
  if (suit === 'spades') {
    backdrop =
      // A great curling wave, cut in flat indigo, rising behind the spade.
      path(
        'M38 262C54 224 92 198 136 200C174 202 198 224 194 252C188 232 170 220 150 224' +
          'C168 238 170 258 154 270C136 258 120 254 106 257C94 262 84 270 74 280H42' +
          'C32 276 32 268 38 262Z',
        INDIGO,
        ` stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"`,
      ) +
      line('M52 252C70 226 98 212 130 212C158 212 180 224 188 242', INDIGO_LIGHT, 4) +
      line('M70 248C84 234 102 226 122 226', FOAM, 3) +
      dot(146, 239, 4, FOAM) + dot(158, 245, 2.6, FOAM) + dot(166, 253, 2.2, FOAM) +
      dot(188, 108, 20, VERMILION, ` stroke="${INK}" stroke-width="2.4"`) +
      dot(188, 108, 13, 'none', ` stroke="${OCHRE}" stroke-width="2"`);
  } else if (suit === 'diamonds') {
    backdrop =
      // A distant mountain and a flat ochre sun.
      path(
        'M38 272L96 154C100 146 106 146 110 154L168 272Z',
        INDIGO_LIGHT,
        ` fill-opacity="1" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"`,
      ) +
      path('M76 192L98 151C101 146 105 146 108 151L130 192L116 184L106 196L96 183Z', FOAM) +
      dot(186, 112, 24, OCHRE, ` stroke="${INK}" stroke-width="2.2"`) +
      line('M58 250C74 244 90 244 106 250M64 262C82 256 98 256 114 262', FOAM, 3);
  } else if (suit === 'hearts') {
    backdrop =
      // A plum branch and soft ochre cloud bands.
      line('M40 264C66 244 76 218 98 204C112 196 126 198 140 208', INK_SOFT, 4.5) +
      line('M78 230C90 224 100 224 110 228M60 250C72 252 84 250 94 244', INK_SOFT, 3) +
      blossom(96, 204, 10, VERMILION) +
      blossom(136, 208, 8, FOAM, OCHRE) +
      blossom(62, 250, 7, VERMILION_DARK) +
      dot(190, 106, 22, OCHRE, ` stroke="${INK}" stroke-width="2.2"`) +
      path('M150 258C164 248 182 248 196 258C182 266 164 266 150 258Z', OCHRE, ` fill-opacity=".55"`);
  } else {
    backdrop =
      // Stylised cloud bands and pine sprays.
      path(
        'M44 246C56 230 78 230 90 246C102 230 124 230 136 246C150 232 172 232 186 248' +
          'H44Z',
        OCHRE,
        ` fill-opacity=".65" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"`,
      ) +
      line('M46 264C68 252 96 256 116 268M90 226C106 214 130 214 146 226', INDIGO_LIGHT, 3) +
      dot(188, 108, 20, VERMILION, ` stroke="${INK}" stroke-width="2.4"`) +
      line('M58 118C70 104 88 100 104 106M138 242C150 234 164 234 176 242', INK_SOFT, 3);
  }
  return (
    backdrop +
    suitMark(suit, CX, CY, 128, 'pip', false, 3.2) +
    seal(166, 254, 20)
  );
}

function pipArt(suit, rank) {
  return PIPS[rank]
    .map(([x, y]) => suitMark(suit, x, y, 44, 'pip', y > CY + 0.01, 2.2))
    .join('');
}

// ---------------------------------------------------------------------------
// Court cards. Each figure is drawn in the upper half of the frame (y 80-175)
// and repeated turned half way round, ending exactly on the middle line.

const faceOutline = (cx, cy) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="14.5" ry="16.5" fill="${SKIN}" stroke="${INK}" stroke-width="2.2"/>`;

const COURT_MOTIF_SCALE = 0.9;
const COURT_FIGURE_SCALE = 0.88;
const insetCourtArt = (markup, scale) =>
  `<g transform="translate(${CX} ${CY}) scale(${scale}) translate(${-CX} ${-CY})">${markup}</g>`;

function courtBackdrop(suit) {
  let motif = '';
  if (suit === 'spades') {
    motif =
      line('M40 158C48 144 62 140 74 150C82 138 96 136 106 146', INDIGO_LIGHT, 3, ' stroke-opacity=".45"') +
      line('M144 146C156 136 170 138 178 150C190 140 204 142 212 156', INDIGO_LIGHT, 3, ' stroke-opacity=".45"') +
      line('M42 168C52 156 66 154 78 162M172 162C184 154 198 156 208 166', INK_SOFT, 2.4, ' stroke-opacity=".35"') +
      dot(200, 106, 15, VERMILION, ' fill-opacity=".28"');
  } else if (suit === 'diamonds') {
    motif =
      path('M46 160L86 108C90 103 94 103 98 108L138 160Z', INDIGO_LIGHT, ' fill-opacity=".22"') +
      path('M77 121L91 104C92 103 93 103 94 104L108 121L98 118L91 124L84 118Z', FOAM, ' fill-opacity=".75"') +
      dot(198, 108, 18, OCHRE, ' fill-opacity=".35"') +
      line('M40 168C56 162 72 162 88 168M162 168C178 162 194 162 210 168', INK_SOFT, 2, ' stroke-opacity=".35"');
  } else if (suit === 'hearts') {
    motif =
      line('M40 160C54 146 68 140 84 138M42 148C56 140 68 136 82 134', INK_SOFT, 3, ' stroke-opacity=".4"') +
      blossom(84, 137, 8, VERMILION, OCHRE) +
      blossom(56, 146, 6, VERMILION_DARK, OCHRE) +
      line('M166 134C184 136 198 144 210 158M170 146C184 146 196 152 206 162', INK_SOFT, 3, ' stroke-opacity=".4"') +
      blossom(184, 140, 8, VERMILION, OCHRE) +
      blossom(202, 152, 6, OCHRE, VERMILION);
  } else {
    motif =
      path('M42 152C52 140 66 140 76 152C86 140 100 140 110 152', OCHRE, ' fill-opacity=".4"') +
      path('M142 150C154 136 170 136 180 150C192 136 208 138 216 152', OCHRE, ' fill-opacity=".35"') +
      line('M56 132L74 116M62 134L84 122M178 130L196 114M186 132L206 120', INK_SOFT, 2.5, ' stroke-opacity=".4"') +
      dot(198, 104, 14, VERMILION, ' fill-opacity=".25"');
  }
  return (
    `<rect x="30" y="80" width="190" height="190" rx="7" fill="${PAPER_LIGHT}" stroke="${INK}" stroke-width="2.6"/>` +
    insetCourtArt(motif, COURT_MOTIF_SCALE)
  );
}

function courtFrame(suit, half) {
  const { color } = SUITS[suit];
  const mark = suitMark(suit, 58, 110, 34, 'court-suit', false, 2.4);
  return (
    courtBackdrop(suit) +
    mark +
    bothEnds(insetCourtArt(half, COURT_FIGURE_SCALE)) +
    line(`M32 ${CY}H218`, INK, 6) +
    line(`M32 ${CY}H218`, color, 3) +
    `<rect x="36" y="86" width="178" height="178" rx="4" fill="none" stroke="${color}" stroke-width="2" stroke-opacity=".8"/>` +
    `<rect x="30" y="80" width="190" height="190" rx="7" fill="none" stroke="${INK}" stroke-width="2.6"/>`
  );
}

function kingHalf(suit) {
  const { color, accent } = SUITS[suit];
  const swordFan =
    // A flat war fan (gunbai) and tassel held in the right hand.
    line('M184 128L176 172', INK, 5.5) +
    line('M184 128L176 172', OCHRE_DARK, 3) +
    `<circle cx="184" cy="110" r="20" fill="${VERMILION}" stroke="${INK}" stroke-width="2.4"/>` +
    `<circle cx="184" cy="110" r="13" fill="none" stroke="${FOAM}" stroke-width="2.2"/>` +
    line('M175 115C180 105 189 103 195 108', FOAM, 2.2) +
    dot(184, 110, 3.2, OCHRE) +
    line('M176 166L170 173', VERMILION, 2.6) +
    `<ellipse cx="179" cy="147" rx="6" ry="8" fill="${SKIN}" stroke="${INK}" stroke-width="1.8"/>` +
    line('M176 147L182 147', INK, 1.2);
  return (
    // Indigo lord's robe with broad ochre lapels and a cream inner panel.
    path(
      'M62 175C66 154 82 144 102 138H148C168 144 184 154 188 175Z',
      INDIGO,
      ` stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"`,
    ) +
    path(
      'M109 139H141L152 175H98Z',
      FOAM,
      ` stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"`,
    ) +
    path(
      'M101 138L124 175H108L88 148Z',
      OCHRE,
      ` stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"`,
    ) +
    path(
      'M149 138L126 175H142L162 148Z',
      OCHRE,
      ` stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"`,
    ) +
    `<circle cx="125" cy="159" r="9" fill="${FOAM}" stroke="${accent}" stroke-width="2.4"/>` +
    dot(125, 159, 3.2, color) +
    line('M72 175C76 164 84 155 96 149M178 175C174 164 166 155 154 149', OCHRE, 3) +
    // Neck, hair, face and thin moustache.
    `<rect x="116" y="130" width="18" height="13" rx="4" fill="${SKIN}" stroke="${INK}" stroke-width="2"/>` +
    path('M107 118C105 101 112 94 125 94C138 94 145 101 143 118Z', INK) +
    faceOutline(125, 118) +
    line('M115 111C118 109 121 109 123 110M127 110C129 109 132 109 135 111', INK, 1.8) +
    dot(119.2, 116, 1.8, INK) +
    dot(130.8, 116, 1.8, INK) +
    line('M125 116L124 121L126 121', INK, 1.3) +
    line('M116 128C119 125 123 125 125 127C127 125 131 125 134 128', INK, 1.8) +
    line('M122 132C124 135 126 135 128 132', INK, 1.4) +
    line('M110 103C106 113 107 123 110 130M140 103C144 113 143 123 140 130', INK, 4) +
    // Tall court cap (eboshi) with an ochre band.
    path(
      'M104 104C100 89 109 82 125 81C141 82 150 89 146 104C135 100 115 100 104 104Z',
      INK,
      ` stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"`,
    ) +
    path(
      'M104 101C115 97 135 97 146 101V106C135 102 115 102 104 106Z',
      OCHRE,
      ` stroke="${INK}" stroke-width="1.5"`,
    ) +
    dot(125, 90, 3.2, OCHRE, ` stroke="${INK}" stroke-width="1"`) +
    swordFan
  );
}

function queenHalf(suit) {
  const fan =
    // An open folding fan with ochre ribs and a vermilion sun.
    path(
      'M180 158L154 131C160 117 184 111 204 119Z',
      FOAM,
      ` stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"`,
    ) +
    line('M180 158L166 124M180 158L180 118M180 158L196 121', OCHRE_DARK, 1.8) +
    dot(183, 133, 5, VERMILION) +
    line('M163 137C174 128 188 125 199 129', INDIGO, 2) +
    `<ellipse cx="178" cy="156" rx="6" ry="8" fill="${SKIN}" stroke="${INK}" stroke-width="1.8"/>`;
  const ornaments =
    // Comb, hairpins and dangling beads (kanzashi).
    path(
      'M139 90C146 82 159 82 166 91L148 99Z',
      OCHRE,
      ` stroke="${INK}" stroke-width="2" stroke-linejoin="round"`,
    ) +
    line('M148 86L148 94M154 85L153 93M160 87L158 95', INK, 1.2) +
    line('M149 101L184 85', OCHRE_DARK, 3) +
    blossom(184, 85, 6, VERMILION, OCHRE) +
    line('M146 108L176 108', OCHRE_DARK, 2.6) +
    dot(181, 108, 4, OCHRE, ` stroke="${INK}" stroke-width="1.2"`) +
    line('M181 112V116', VERMILION, 1.5) +
    dot(181, 120, 3, VERMILION, ` stroke="${INK}" stroke-width="1"`);
  return (
    // Vermilion kimono with an indigo inner collar, cream V collar and ochre obi.
    path(
      'M64 175C68 155 84 145 104 139H146C166 145 182 155 186 175Z',
      VERMILION,
      ` stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"`,
    ) +
    path(
      'M108 139H142L153 175H97Z',
      INDIGO,
      ` stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"`,
    ) +
    path(
      'M82 162C100 158 150 158 168 162L172 175H78Z',
      OCHRE,
      ` stroke="${INK}" stroke-width="2" stroke-linejoin="round"`,
    ) +
    line('M92 166L108 175M108 164L124 175M140 164L124 175M156 166L140 175', INDIGO_DARK, 2) +
    path(
      'M104 139L125 163L146 139L154 147L125 175L96 147Z',
      FOAM,
      ` stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"`,
    ) +
    blossom(76, 157, 6, FOAM, OCHRE) +
    blossom(172, 158, 6, FOAM, OCHRE) +
    line('M70 168C78 164 86 164 92 168M160 168C166 164 174 164 182 168', FOAM, 2) +
    // Neck, sweeping hair, face and ornament.
    `<rect x="117" y="131" width="16" height="12" rx="4" fill="${SKIN}" stroke="${INK}" stroke-width="2"/>` +
    path(
      'M102 116C98 102 104 92 114 92C114 84 119 80 125 80C131 80 136 84 136 92' +
        'C146 92 152 102 148 116C142 107 136 104 125 104C114 104 108 107 102 116Z',
      INK,
    ) +
    faceOutline(125, 117) +
    line('M115 110C118 108 121 108 123 109M127 109C129 108 132 108 135 110', INK, 1.6) +
    `<ellipse cx="119.3" cy="116" rx="2.1" ry="1.5" fill="${INK}"/>` +
    `<ellipse cx="130.7" cy="116" rx="2.1" ry="1.5" fill="${INK}"/>` +
    line('M116.5 115L114 113.5M133.5 115L136 113.5', INK, 1.1) +
    line('M125 116L124.4 121L126 121', INK, 1.2) +
    path(
      'M121 127C123 125.6 127 125.6 129 127C127 129.6 123 129.6 121 127Z',
      VERMILION_DARK,
    ) +
    dot(114, 122, 2.2, VERMILION, ` fill-opacity=".35"`) +
    dot(136, 122, 2.2, VERMILION, ` fill-opacity=".35"`) +
    line('M103 116C100 128 104 138 110 141M147 116C150 128 146 138 140 141', INK, 4) +
    ornaments +
    fan
  );
}

function jackHalf(suit) {
  const { accent } = SUITS[suit];
  const spear =
    // Bamboo spear with a cream blade and a vermilion tassel.
    line('M192 88V172', INK, 6) +
    line('M192 88V172', OCHRE_DARK, 3.4) +
    path(
      'M192 81L198 96H186Z',
      FOAM,
      ` stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"`,
    ) +
    path(
      'M192 96C200 101 200 110 195 118C190 110 184 101 192 96Z',
      VERMILION,
      ` stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"`,
    ) +
    `<ellipse cx="189" cy="149" rx="6" ry="8" fill="${SKIN}" stroke="${INK}" stroke-width="1.8"/>` +
    line('M186 149L192 149', INK, 1.2);
  return (
    // Ochre haori over an indigo kimono, with a laced shoulder guard (sode).
    path(
      'M64 175C68 155 84 145 103 139H147C166 145 182 155 186 175Z',
      OCHRE,
      ` stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"`,
    ) +
    path(
      'M108 139H142L153 175H97Z',
      INDIGO,
      ` stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"`,
    ) +
    path(
      'M105 139L125 162L145 139L153 147L125 175L97 147Z',
      FOAM,
      ` stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"`,
    ) +
    path(
      'M68 145C78 141 90 140 98 142L104 155C94 153 82 155 73 160Z',
      INDIGO_DARK,
      ` stroke="${INK}" stroke-width="2" stroke-linejoin="round"`,
    ) +
    line('M76 147L80 157M86 144L89 154M95 143L97 152', accent, 2) +
    line('M144 175C150 163 160 154 172 149', OCHRE_DARK, 2.8) +
    // Neck, topknot, headband and face.
    `<rect x="117" y="132" width="16" height="12" rx="4" fill="${SKIN}" stroke="${INK}" stroke-width="2"/>` +
    path('M105 119C103 101 111 93 125 93C139 93 147 101 145 119Z', INK) +
    `<ellipse cx="125" cy="88" rx="9" ry="8" fill="${INK}" stroke="${INK}" stroke-width="2"/>` +
    path(
      'M115 94C120 91 130 91 135 94L133 99C128 96 122 96 117 99Z',
      OCHRE,
      ` stroke="${INK}" stroke-width="1.4"`,
    ) +
    faceOutline(125, 119) +
    line('M115 111L122 113M135 111L128 113', INK, 2) +
    dot(119.5, 117, 1.9, INK) +
    dot(130.5, 117, 1.9, INK) +
    line('M125 117L124.4 122L126 122', INK, 1.2) +
    line('M120 128H130', INK, 1.8) +
    line('M106 105C116 100 134 100 144 105V111C134 106 116 106 106 111Z', FOAM, 2) +
    line('M106 105C116 100 134 100 144 105V111C134 106 116 106 106 111Z', INK, 1.4) +
    dot(105, 108, 3.4, FOAM, ` stroke="${INK}" stroke-width="1.4"`) +
    line('M103 110L95 121M105 111L99 125', VERMILION_DARK, 3) +
    line('M106 106C103 116 104 127 108 134M144 106C147 116 146 127 142 134', INK, 4) +
    spear
  );
}

const COURTS = { 11: jackHalf, 12: queenHalf, 13: kingHalf };

function courtArt(suit, rank) {
  return courtFrame(suit, COURTS[rank](suit));
}

function svg(label, body) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${label}">` +
    `<rect x="1.5" y="1.5" width="${WIDTH - 3}" height="${HEIGHT - 3}" rx="16" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>` +
    `<rect x="${FRAME_INSET}" y="${FRAME_INSET}" width="${WIDTH - FRAME_INSET * 2}" height="${HEIGHT - FRAME_INSET * 2}" rx="11" fill="none" stroke="${PAPER_SHADE}" stroke-width="${FRAME_STROKE}"/>` +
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
  return svg(`${RANK_NAMES[rank - 1]} of ${suit}`, art + bothEnds(corner(suit, rank)));
}

/**
 * The back shared by every card: an indigo sea of seigaiha waves with a curling
 * wave and red sun at its centre. It looks the same either way up.
 * @returns {string} a complete <svg> element
 */
export function cardBackSvg() {
  let waves = '';
  const rows = [34, 56, 78, 100, 122, 144, 166, 188, 210, 232, 254, 276, 298, 320];
  rows.forEach((y, rowIndex) => {
    const centres = rowIndex % 2 === 0 ? [46, 86, 126, 166, 206] : [66, 106, 146, 186];
    for (const x of centres) {
      waves +=
        `<path d="M${x - 20} ${y}A20 20 0 0 1 ${x + 20} ${y}" fill="none" stroke="#5f8ba6" stroke-width="2.2" stroke-opacity=".7"/>` +
        `<path d="M${x - 13} ${y}A13 13 0 0 1 ${x + 13} ${y}" fill="none" stroke="#d9bd83" stroke-width="1.6" stroke-opacity=".62"/>` +
        `<path d="M${x - 6} ${y}A6 6 0 0 1 ${x + 6} ${y}" fill="none" stroke="#8fb3c7" stroke-width="1.3" stroke-opacity=".65"/>`;
    }
  });
  const medallion =
    `<circle cx="${CX}" cy="${CY}" r="64" fill="${INDIGO_DARK}" stroke="${FOAM}" stroke-width="3.5"/>` +
    `<circle cx="${CX}" cy="${CY}" r="55" fill="none" stroke="${OCHRE}" stroke-width="2"/>` +
    dot(138, 152, 24, VERMILION, ` stroke="${INK}" stroke-width="2"`) +
    path(
      'M80 194C90 170 110 156 134 158C154 160 168 170 174 188C162 178 148 176 134 181' +
        'C145 188 150 198 148 210C132 200 116 198 102 203C92 207 84 213 78 222Z',
      FOAM,
      ` stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"`,
    ) +
    line('M92 194C104 178 122 170 140 170', INDIGO_LIGHT, 2.6) +
    line('M116 190C126 190 134 194 138 202', INDIGO, 2) +
    dot(110, 186, 3.2, INDIGO) +
    dot(122, 178, 2.4, INDIGO);
  return svg(
    'Face-down card',
    `<rect x="13" y="13" width="224" height="324" rx="10" fill="${INDIGO_DARK}" stroke="${INK}" stroke-width="2.5"/>` +
      waves +
      `<rect x="21" y="21" width="208" height="308" rx="6" fill="none" stroke="${FOAM}" stroke-width="2.6"/>` +
      `<rect x="26" y="26" width="198" height="298" rx="4" fill="none" stroke="${OCHRE}" stroke-width="1.2" stroke-opacity=".7"/>` +
      medallion +
      seal(117, 304, 16),
  );
}
