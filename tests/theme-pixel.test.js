import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const themeDir = `${root}assets/themes/pixel`;
const hadDocument = 'document' in globalThis;
const { cardFaceSvg, cardBackSvg } = await import('../assets/themes/pixel/cards.js');

const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'];
const RANKS = Array.from({ length: 13 }, (_, i) => i + 1);
const NAMES = ['Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'];
const deck = SUITS.flatMap((suit) => RANKS.map((rank) => ({ suit, rank, svg: cardFaceSvg({ suit, rank }) })));
const all = [...deck, { suit: 'back', rank: 0, svg: cardBackSvg() }];

/** A strict reader for the small part of XML the artwork uses. */
function parse(xml) {
  const elements = [];
  const open = [];
  let at = 0;
  let roots = 0;
  const tag = /<(?:\/([a-z]+)|([a-z]+)((?: [A-Za-z:-]+="[^"<&]*")*)(\/?))>/gy;
  while (at < xml.length) {
    tag.lastIndex = at;
    const m = tag.exec(xml);
    assert.ok(m, `malformed markup at ${at}: ${xml.slice(at, at + 60)}`);
    at = tag.lastIndex;
    if (m[1]) {
      assert.equal(open.pop(), m[1], 'closing tag matches');
      continue;
    }
    if (open.length === 0) roots += 1;
    const attrs = {};
    for (const [, name, value] of m[3].matchAll(/ ([A-Za-z:-]+)="([^"]*)"/g)) {
      assert.ok(!(name in attrs), `repeated attribute ${name}`);
      attrs[name] = value;
    }
    elements.push({ name: m[2], attrs });
    if (!m[4]) open.push(m[2]);
  }
  assert.deepEqual(open, [], 'every element is closed');
  assert.equal(roots, 1, 'one root element');
  return elements;
}

const parts = (svg, part) => parse(svg).filter((e) => e.attrs['data-part'] === part);
const centre = (e) => e.attrs.transform.match(/^translate\((\S+) (\S+)\)/).slice(1).map(Number);

function rgb(hex) {
  assert.match(hex, /^#[0-9a-f]{6}$/i, `hex colour: ${hex}`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

const linear = (value) => {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
};

function luminance(hex) {
  const [red, green, blue] = rgb(hex).map(linear);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(a, b) {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

function hue(hex) {
  const [red, green, blue] = rgb(hex).map((value) => value / 255);
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  if (!delta) return 0;
  let degrees;
  if (max === red) degrees = ((green - blue) / delta) % 6;
  else if (max === green) degrees = (blue - red) / delta + 2;
  else degrees = (red - green) / delta + 4;
  degrees *= 60;
  return degrees < 0 ? degrees + 360 : degrees;
}

function hueDistance(a, b) {
  const difference = Math.abs(hue(a) - hue(b));
  return Math.min(difference, 360 - difference);
}

function pathRects(d) {
  return [...d.matchAll(/M(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)h(\d+(?:\.\d+)?)v(\d+(?:\.\d+)?)h-/g)]
    .map(([, x, y, w, h]) => ({ x: Number(x), y: Number(y), w: Number(w), h: Number(h) }));
}

function unionBoxes(boxes) {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.w));
  const bottom = Math.max(...boxes.map((box) => box.y + box.h));
  return { x, y, w: right - x, h: bottom - y };
}

function pathBBox(d) {
  const rects = pathRects(d);
  assert.ok(rects.length > 0, 'path has rectangles');
  return unionBoxes(rects);
}

function transformedBox(e) {
  const [, tx, ty, scale] = e.attrs.transform.match(
    /^translate\((-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)\) scale\((\d+(?:\.\d+)?)\)$/,
  ).map(Number);
  const box = pathBBox(e.attrs.d);
  return { x: tx + box.x * scale, y: ty + box.y * scale, w: box.w * scale, h: box.h * scale };
}

function groupBox(svg, part) {
  const group = svg.match(
    new RegExp(`<g data-part="${part}" transform="scale\\(5\\)">([\\s\\S]*?)<\\/g>`),
  );
  if (!group) return null;
  const rects = [...group[1].matchAll(/<path\b[^>]*\bd="([^"]+)"[^>]*\/>/g)]
    .flatMap((match) => pathRects(match[1]))
    .map(({ x, y, w, h }) => ({ x: x * 5, y: y * 5, w: w * 5, h: h * 5 }));
  assert.ok(rects.length > 0, `${part} has pixel paths`);
  return unionBoxes(rects);
}

function frameInnerBox(svg) {
  const frame = svg.match(/<g data-part="frame" transform="scale\(5\)">([\s\S]*?)<\/g>/);
  assert.ok(frame, 'card has a frame');
  const paper = frame[1].match(/<path fill="#fff6d8" d="([^"]+)"\/>/);
  assert.ok(paper, 'frame has a parchment interior');
  const box = pathBBox(paper[1]);
  return { x: box.x * 5, y: box.y * 5, w: box.w * 5, h: box.h * 5 };
}

const edgeMargin = (box) =>
  Math.min(box.x, box.y, 250 - (box.x + box.w), 350 - (box.y + box.h));

const frameMargin = (box, frame) =>
  Math.min(
    box.x - frame.x,
    box.y - frame.y,
    frame.x + frame.w - (box.x + box.w),
    frame.y + frame.h - (box.y + box.h),
  );

test('all 53 drawings are well-formed, 5:7 and labelled', () => {
  for (const { suit, rank, svg } of all) {
    const [rootEl] = parse(svg);
    assert.equal(rootEl.name, 'svg');
    assert.equal(rootEl.attrs.xmlns, 'http://www.w3.org/2000/svg');
    const [x, y, w, h] = rootEl.attrs.viewBox.split(' ').map(Number);
    assert.deepEqual([x, y, w * 7], [0, 0, h * 5]);
    assert.equal(rootEl.attrs['shape-rendering'], 'crispEdges');
    const label = rank ? `${NAMES[rank - 1]} of ${suit}` : 'Face-down card';
    assert.equal(rootEl.attrs['aria-label'], label);
    assert.doesNotMatch(svg, /NaN|undefined|null|Infinity/);
  }
});

test('all 52 faces and the back are distinct, even without their labels', () => {
  const art = all.map(({ svg }) => svg.replace(/ aria-label="[^"]*"/, ''));
  assert.equal(new Set(art).size, 53);
});

test('the drawings are safe inline, original and need nothing external', () => {
  for (const { svg } of all) {
    assert.doesNotMatch(svg, / id=|url\(|href|<style|<text|<image|<script|font/);
    for (const { attrs } of parse(svg)) {
      if (attrs.d) assert.match(attrs.d, /^[Mhvz0-9 .-]+$/, 'only horizontal/vertical pixel runs');
    }
  }
});

test('the SVGs are small and merge neighbouring pixels', () => {
  let total = 0;
  for (const { suit, rank, svg } of deck) {
    assert.ok(svg.length < 6000, `${NAMES[rank - 1]} of ${suit} is ${svg.length} bytes`);
    total += svg.length;
  }
  assert.ok(total < 160000, `whole deck is ${total} bytes`);
  assert.ok(cardBackSvg().length < 6000, `back is ${cardBackSvg().length} bytes`);
});

test('ace to ten show the right number of pips, all with the suit mark', () => {
  for (const { suit, rank, svg } of deck.filter((card) => card.rank <= 10)) {
    const pips = parts(svg, 'pip');
    assert.equal(pips.length, rank, `${rank} of ${suit}`);
    const [cornerSuit] = parts(svg, 'corner-suit');
    for (const pip of pips) {
      assert.equal(pip.attrs.d, cornerSuit.attrs.d);
      assert.equal(pip.attrs.fill, cornerSuit.attrs.fill);
    }
  }
});

test('pips sit on the card, do not coincide and mirror left to right', () => {
  for (const { rank, svg } of deck.filter((card) => card.rank <= 10)) {
    const spots = parts(svg, 'pip').map((pip) => {
      const box = transformedBox(pip);
      return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
    });
    const keys = new Set(spots.map(({ x, y }) => `${x},${y}`));
    assert.equal(keys.size, rank);
    for (const { x, y } of spots) {
      assert.ok(x > 25 && x < 225, `pip at x=${x}`);
      assert.ok(y > 75 && y < 305, `pip at y=${y}`);
      const mirror = spots.find((spot) => Math.abs(spot.x - (250 - x)) < 0.01 && Math.abs(spot.y - y) < 0.01);
      assert.ok(mirror, `mirror of ${x},${y}`);
    }
  }
});

test('every rank and corner suit stays in the top fifth and left half', () => {
  for (const { svg } of deck) {
    const [rank] = parts(svg, 'rank');
    const rankBox = transformedBox(rank);
    assert.ok(rankBox.x >= 0 && rankBox.x + rankBox.w <= 125, 'rank in left half');
    assert.ok(rankBox.y >= 0 && rankBox.y + rankBox.h <= 70, 'rank in top fifth');

    const [suit] = parts(svg, 'corner-suit');
    const suitBox = transformedBox(suit);
    assert.ok(suitBox.x >= 0 && suitBox.x + suitBox.w <= 125, 'suit in left half');
    assert.ok(suitBox.y >= 0 && suitBox.y + suitBox.h <= 70, 'suit in top fifth');
  }
});

const MIN_EDGE = 20;
const MIN_CORNER_FRAME = 10;
const MIN_ART_FRAME = 20;
const MIN_RANK_SUIT_GAP = 10;
const MIN_FAN_MARGIN = 10;
const TOP_FIFTH = 350 / 5;
const LEFT_HALF = 250 / 2;
const FAN_LIMIT = 250 * 0.53;

const corners = SUITS.flatMap((suit) =>
  RANKS.map((rank) => {
    const svg = cardFaceSvg({ suit, rank });
    const frame = frameInnerBox(svg);
    const rankBox = transformedBox(parts(svg, 'rank')[0]);
    const suitBox = transformedBox(parts(svg, 'corner-suit')[0]);
    const pipBoxes = parts(svg, 'pip').map(transformedBox);
    return {
      suit,
      rank,
      frame,
      rankBox,
      suitBox,
      pipBox: pipBoxes.length ? unionBoxes(pipBoxes) : null,
      heroBox: groupBox(svg, 'hero-art'),
    };
  }),
);

test('every rank, suit, pip and hero keeps a clear margin inside the frame and card edge', () => {
  for (const { suit, rank, frame, rankBox, suitBox, pipBox, heroBox } of corners) {
    const label = `${NAMES[rank - 1]} of ${suit}`;
    assert.ok(frame.x >= MIN_CORNER_FRAME && frame.y >= MIN_CORNER_FRAME, `${label} frame inset`);

    for (const [what, box] of [['rank', rankBox], ['corner suit', suitBox]]) {
      assert.ok(
        edgeMargin(box) >= MIN_EDGE,
        `${label} ${what} is ${edgeMargin(box)} from the card edge`,
      );
      assert.ok(
        frameMargin(box, frame) >= MIN_CORNER_FRAME,
        `${label} ${what} is ${frameMargin(box, frame)} inside the frame`,
      );
    }

    assert.ok(rankBox.x + rankBox.w <= LEFT_HALF, `${label} rank in the left half`);
    assert.ok(suitBox.x + suitBox.w <= LEFT_HALF, `${label} suit in the left half`);
    assert.ok(
      suitBox.x + suitBox.w <= FAN_LIMIT - MIN_FAN_MARGIN,
      `${label} suit keeps a margin inside the 53% fan limit`,
    );
    assert.ok(rankBox.y + rankBox.h <= TOP_FIFTH, `${label} rank in the top fifth`);
    assert.ok(suitBox.y + suitBox.h <= TOP_FIFTH, `${label} suit in the top fifth`);
    assert.ok(
      suitBox.x - (rankBox.x + rankBox.w) >= MIN_RANK_SUIT_GAP,
      `${label} has only ${suitBox.x - (rankBox.x + rankBox.w)} between rank and suit`,
    );

    for (const [what, box] of [['pips', pipBox], ['hero picture', heroBox]]) {
      if (!box) continue;
      assert.ok(
        edgeMargin(box) >= MIN_EDGE,
        `${label} ${what} is ${edgeMargin(box)} from the card edge`,
      );
      assert.ok(
        frameMargin(box, frame) >= MIN_ART_FRAME,
        `${label} ${what} is ${frameMargin(box, frame)} inside the frame`,
      );
    }
  }
});

test('ranks line up with each other and the wide 10 and Q get the same treatment', () => {
  const referenceRank = corners[0].rankBox;
  const referenceSuit = corners[0].suitBox;

  for (const { suit, rank, rankBox, suitBox } of corners) {
    const label = `${NAMES[rank - 1]} of ${suit}`;
    assert.equal(rankBox.x, referenceRank.x, `${label} rank left`);
    assert.equal(rankBox.y, referenceRank.y, `${label} rank top`);
    assert.equal(rankBox.h, referenceRank.h, `${label} rank height`);
    assert.equal(rankBox.y + rankBox.h, referenceRank.y + referenceRank.h, `${label} rank bottom`);
    assert.equal(suitBox.x, referenceSuit.x, `${label} suit left`);
    assert.equal(suitBox.x + suitBox.w, referenceSuit.x + referenceSuit.w, `${label} suit right`);
    assert.equal(suitBox.y + suitBox.h, referenceSuit.y + referenceSuit.h, `${label} suit bottom`);
  }

  for (const suit of SUITS) {
    const ten = corners.find((card) => card.suit === suit && card.rank === 10).rankBox;
    const queen = corners.find((card) => card.suit === suit && card.rank === 12).rankBox;
    assert.deepEqual(ten, queen, `10 and Q have the same rank box for ${suit}`);
  }
});

test('all four suit shapes differ, and court cards have pixel heroes', () => {
  const marks = SUITS.map((suit) => parts(cardFaceSvg({ suit, rank: 2 }), 'pip')[0].attrs);
  assert.equal(new Set(marks.map((m) => m.d)).size, 4);

  for (const suit of SUITS) {
    for (const rank of [11, 12, 13]) {
      const svg = cardFaceSvg({ suit, rank });
      assert.equal(parts(svg, 'pip').length, 0);
      assert.equal(parts(svg, 'hero-art').length, 1);
      assert.match(svg, /shape-rendering="crispEdges"/);
    }
  }
});

test('hearts and diamonds share one red, clubs and spades share one dark colour', () => {
  const red = parts(cardFaceSvg({ suit: 'hearts', rank: 2 }), 'corner-suit')[0].attrs.fill;
  const dark = parts(cardFaceSvg({ suit: 'clubs', rank: 2 }), 'corner-suit')[0].attrs.fill;
  assert.notEqual(red, dark);

  for (const suit of SUITS) {
    const expected = suit === 'hearts' || suit === 'diamonds' ? red : dark;
    for (const rank of RANKS) {
      const svg = cardFaceSvg({ suit, rank });
      assert.equal(parts(svg, 'rank')[0].attrs.fill, expected, `${NAMES[rank - 1]} of ${suit} rank`);
      assert.equal(parts(svg, 'corner-suit')[0].attrs.fill, expected, `${NAMES[rank - 1]} of ${suit} suit`);
      for (const pip of parts(svg, 'pip')) {
        assert.equal(pip.attrs.fill, expected, `${NAMES[rank - 1]} of ${suit} pip`);
      }
    }
  }
});

test('the two suit colours differ strongly in contrast and hue', () => {
  const red = parts(cardFaceSvg({ suit: 'hearts', rank: 2 }), 'corner-suit')[0].attrs.fill;
  const dark = parts(cardFaceSvg({ suit: 'clubs', rank: 2 }), 'corner-suit')[0].attrs.fill;
  const redHue = hue(red);
  const darkLuminance = luminance(dark);

  assert.ok(contrastRatio(red, dark) >= 3, `red/dark contrast is ${contrastRatio(red, dark)}`);
  assert.ok(hueDistance(red, dark) >= 90, `red/dark hue distance is ${hueDistance(red, dark)}`);
  assert.ok(redHue <= 20 || redHue >= 340, `the red pair is a clear red (hue ${redHue})`);
  assert.ok(darkLuminance <= 0.05, `the dark pair is very dark (luminance ${darkLuminance})`);
  assert.ok(contrastRatio(red, '#fff6d8') >= 4.5, 'red stands out on the card paper');
  assert.ok(contrastRatio(dark, '#fff6d8') >= 4.5, 'dark stands out on the card paper');
});

test('the retired four-colour suit palette is gone', () => {
  const retired = [
    '#cf2d78', '#ff8bb8', '#86184c',
    '#168447', '#6fe18c', '#0a532d',
    '#24428f', '#8ea9ff', '#12265f',
    '#ff7786', '#81152b',
  ];
  for (const { suit, rank, svg } of deck) {
    for (const colour of retired) {
      assert.ok(!svg.toLowerCase().includes(colour), `${NAMES[rank - 1]} of ${suit} still uses ${colour}`);
    }
  }
});

test('number-card frames are the same for every suit', () => {
  const frame = (suit) => cardFaceSvg({ suit, rank: 5 }).match(/<g data-part="frame"[^>]*>[\s\S]*?<\/g>/)[0];
  const reference = frame('hearts');
  for (const suit of SUITS) assert.equal(frame(suit), reference, suit);
});

test('bad cards are refused', () => {
  for (const rank of [0, 14, 1.5, '1', NaN, undefined]) {
    assert.throws(() => cardFaceSvg({ suit: 'hearts', rank }), RangeError);
  }
  for (const suit of ['heart', 'Hearts', 'toString', undefined]) {
    assert.throws(() => cardFaceSvg({ suit, rank: 1 }), RangeError);
  }
  assert.throws(() => cardFaceSvg(), RangeError);
});

test('importing works without a page and output is repeatable', () => {
  assert.equal(hadDocument, false);
  assert.equal(cardBackSvg(), cardBackSvg());
  assert.equal(cardFaceSvg({ suit: 'spades', rank: 12 }), cardFaceSvg({ suit: 'spades', rank: 12 }));
});

/** Every CSS style-rule selector must start with the pixel theme scope. */
function styleSelectors(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = [];
  let buffer = '';
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch === '{') {
      const prelude = buffer.trim();
      if (!prelude.startsWith('@')) selectors.push(prelude);
      buffer = '';
    } else if (ch === '}') {
      buffer = '';
    } else {
      buffer += ch;
    }
  }
  return selectors;
}

test('theme.css scopes every rule to data-theme="pixel"', () => {
  const css = readFileSync(`${themeDir}/theme.css`, 'utf8');
  const selectors = styleSelectors(css);
  assert.ok(selectors.length > 40, `found ${selectors.length} style rules`);
  for (const group of selectors) {
    for (const selector of group.split(',')) {
      assert.ok(
        selector.trim().startsWith(':root[data-theme="pixel"]'),
        `unscoped selector: ${selector.trim()}`,
      );
    }
  }
  assert.doesNotMatch(css, /@keyframes/);
});

test('theme files are local and present', () => {
  const css = readFileSync(`${themeDir}/theme.css`, 'utf8');
  for (const [, url] of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
    assert.match(url, /^\.\//, `relative theme resource: ${url}`);
    assert.ok(existsSync(`${themeDir}/${url.slice(2)}`), `exists: ${url}`);
  }
  const svgs = readdirSync(themeDir).filter((file) => file.endsWith('.svg'));
  assert.ok(svgs.length >= 2, 'landscape artwork is present');
  for (const file of svgs) {
    const art = readFileSync(`${themeDir}/${file}`, 'utf8');
    assert.doesNotMatch(art, /href|<image|<script|<text|url\(/, file);
    assert.match(art, /shape-rendering="crispEdges"/, file);
  }
});
