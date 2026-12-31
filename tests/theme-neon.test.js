import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const hadDocument = 'document' in globalThis;
const {
  cardFaceSvg,
  cardBackSvg,
} = await import('../assets/themes/neon/cards.js');

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => readFileSync(root + file, 'utf8');

const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'];
const RANKS = Array.from({ length: 13 }, (_, i) => i + 1);
const NAMES = ['Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'];
const deck = SUITS.flatMap((suit) => RANKS.map((rank) => ({ suit, rank, svg: cardFaceSvg({ suit, rank }) })));
const all = [...deck, { suit: 'back', rank: 0, svg: cardBackSvg() }];

/** A strict reader for the small part of XML the artwork uses. Returns every element. */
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
      assert.equal(open.pop().name, m[1], 'closing tag matches');
      continue;
    }
    if (open.length === 0) roots += 1;
    const attrs = {};
    for (const [, name, value] of m[3].matchAll(/ ([A-Za-z:-]+)="([^"]*)"/g)) {
      assert.ok(!(name in attrs), `repeated attribute ${name}`);
      attrs[name] = value;
    }
    const element = { name: m[2], attrs, ancestors: [...open] };
    elements.push(element);
    if (!m[4]) open.push(element);
  }
  assert.deepEqual(open.map((e) => e.name), [], 'every element is closed');
  assert.equal(roots, 1, 'one root element');
  return elements;
}

const parts = (svg, part) => parse(svg).filter((e) => e.attrs['data-part'] === part);
const centre = (e) => e.attrs.transform.match(/^translate\((\S+) (\S+)\)/).slice(1).map(Number);

// --- Drawn outline measurement (geometry, transforms and strokes included) ---

/** Samples an SVG path's outline. Handles the M/L/H/V/C/Q/A/Z commands the artwork uses. */
function pathPoints(d) {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) ?? [];
  let at = 0;
  let cmd = null;
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  const points = [];
  const add = (px, py) => points.push([px, py]);
  const number = () => Number(tokens[at++]);
  const isNumber = () => at < tokens.length && !/^[a-zA-Z]$/.test(tokens[at]);
  const cubic = (c1x, c1y, c2x, c2y, ex, ey) => {
    for (let step = 0; step <= 40; step += 1) {
      const t = step / 40;
      const u = 1 - t;
      add(
        u * u * u * x + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * ex,
        u * u * u * y + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * ey,
      );
    }
  };
  const quadratic = (cx, cy, ex, ey) => {
    for (let step = 0; step <= 40; step += 1) {
      const t = step / 40;
      const u = 1 - t;
      add(u * u * x + 2 * u * t * cx + t * t * ex, u * u * y + 2 * u * t * cy + t * t * ey);
    }
  };
  const arc = (rx, ry, large, sweep, ex, ey) => {
    rx = Math.abs(rx);
    ry = Math.abs(ry);
    if (rx === 0 || ry === 0) {
      x = ex;
      y = ey;
      add(x, y);
      return;
    }
    const dx = (x - ex) / 2;
    const dy = (y - ey) / 2;
    const scale = Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
    if (scale > 1) {
      rx *= scale;
      ry *= scale;
    }
    let numerator = rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx;
    if (numerator < 0) numerator = 0;
    const sign = large !== sweep ? 1 : -1;
    const coef = sign * Math.sqrt(numerator / (rx * rx * dy * dy + ry * ry * dx * dx));
    const cxp = coef * ((rx * dy) / ry);
    const cyp = coef * ((-ry * dx) / rx);
    const cx = cxp + (x + ex) / 2;
    const cy = cyp + (y + ey) / 2;
    const angle = (ux, uy, vx, vy) => {
      const dot = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy));
      let a = Math.acos(Math.max(-1, Math.min(1, dot)));
      if (ux * vy - uy * vx < 0) a = -a;
      return a;
    };
    const ux = (dx - cxp) / rx;
    const uy = (dy - cyp) / ry;
    const vx = (-dx - cxp) / rx;
    const vy = (-dy - cyp) / ry;
    const t1 = angle(1, 0, ux, uy);
    let dt = angle(ux, uy, vx, vy);
    if (!sweep && dt > 0) dt -= 2 * Math.PI;
    if (sweep && dt < 0) dt += 2 * Math.PI;
    for (let step = 0; step <= 48; step += 1) {
      const a = t1 + dt * (step / 48);
      add(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
    }
    x = ex;
    y = ey;
  };
  while (at < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[at])) cmd = tokens[at++];
    else if (cmd === null) throw new Error('path must start with a command');
    const relative = cmd === cmd.toLowerCase();
    const kind = cmd.toUpperCase();
    const ox = relative ? x : 0;
    const oy = relative ? y : 0;
    if (kind === 'M') {
      x = number() + ox;
      y = number() + oy;
      startX = x;
      startY = y;
      add(x, y);
      cmd = relative ? 'l' : 'L';
    } else if (kind === 'L') {
      x = number() + ox;
      y = number() + oy;
      add(x, y);
    } else if (kind === 'H') {
      x = number() + (relative ? x : 0);
      add(x, y);
    } else if (kind === 'V') {
      y = number() + (relative ? y : 0);
      add(x, y);
    } else if (kind === 'C') {
      const c1x = number() + ox;
      const c1y = number() + oy;
      const c2x = number() + ox;
      const c2y = number() + oy;
      const ex = number() + ox;
      const ey = number() + oy;
      cubic(c1x, c1y, c2x, c2y, ex, ey);
      x = ex;
      y = ey;
    } else if (kind === 'Q') {
      const cx = number() + ox;
      const cy = number() + oy;
      const ex = number() + ox;
      const ey = number() + oy;
      quadratic(cx, cy, ex, ey);
      x = ex;
      y = ey;
    } else if (kind === 'A') {
      const rx = number();
      const ry = number();
      const rotation = (number() * Math.PI) / 180;
      const large = number();
      const sweep = number();
      const ex = number() + ox;
      const ey = number() + oy;
      const cos = Math.cos(rotation);
      const sin = Math.sin(rotation);
      const sx = cos * x + sin * y;
      const sy = -sin * x + cos * y;
      const tx = cos * ex + sin * ey;
      const ty = -sin * ex + cos * ey;
      const before = points.length;
      x = sx;
      y = sy;
      arc(rx, ry, large, sweep, tx, ty);
      for (let i = before; i < points.length; i += 1) {
        const [px, py] = points[i];
        points[i] = [cos * px - sin * py, sin * px + cos * py];
      }
      x = ex;
      y = ey;
    } else if (kind === 'Z') {
      x = startX;
      y = startY;
      add(x, y);
    } else {
      throw new Error(`unsupported path command ${cmd}`);
    }
    if (kind === 'M') continue;
    if (at < tokens.length && isNumber()) continue;
  }
  return points;
}

function multiply(a, b) {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function parseTransform(text) {
  let matrix = [1, 0, 0, 1, 0, 0];
  if (!text) return matrix;
  for (const [, fn, args] of text.matchAll(/([a-zA-Z]+)\(([^)]*)\)/g)) {
    const a = args.trim().split(/[ ,]+/).map(Number);
    let t;
    if (fn === 'translate') t = [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0];
    else if (fn === 'scale') t = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0];
    else if (fn === 'rotate') {
      const r = ((a[0] ?? 0) * Math.PI) / 180;
      const c = Math.cos(r);
      const s = Math.sin(r);
      const cx = a[1] ?? 0;
      const cy = a[2] ?? 0;
      t = [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy];
    } else {
      throw new Error(`unsupported transform ${fn}`);
    }
    matrix = multiply(matrix, t);
  }
  return matrix;
}

function matrixOf(el) {
  let matrix = [1, 0, 0, 1, 0, 0];
  for (const ancestor of el.ancestors) {
    if (ancestor.attrs.transform) matrix = multiply(matrix, parseTransform(ancestor.attrs.transform));
  }
  if (el.attrs.transform) matrix = multiply(matrix, parseTransform(el.attrs.transform));
  return matrix;
}

/** The drawn outline of an element: its geometry, transforms and stroke width included. */
function elementBounds(el) {
  const points = pathPoints(el.attrs.d);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of points) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  const stroke = el.attrs.stroke && el.attrs.stroke !== 'none' ? Number(el.attrs['stroke-width'] ?? 1) : 0;
  const half = stroke / 2;
  x0 -= half;
  x1 += half;
  y0 -= half;
  y1 += half;
  const m = matrixOf(el);
  const corners = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ].map(([px, py]) => [m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]]);
  return {
    left: Math.min(...corners.map((c) => c[0])),
    right: Math.max(...corners.map((c) => c[0])),
    top: Math.min(...corners.map((c) => c[1])),
    bottom: Math.max(...corners.map((c) => c[1])),
  };
}

const oneBounds = (svg, part) => {
  const found = parts(svg, part);
  assert.equal(found.length, 1, `one ${part}`);
  return elementBounds(found[0]);
};

// The card's own drawn edge and the inside of its neon frame.
const sampleFace = cardFaceSvg({ suit: 'hearts', rank: 1 });
const cardRect = parts(sampleFace, 'card')[0].attrs;
const frameRect = parts(sampleFace, 'frame')[0].attrs;
const CARD_EDGE = Number(cardRect.x);
const FRAME_INSET = Number(frameRect.x) + Number(frameRect['stroke-width']) / 2;
const hexToRgb = (hex) => {
  assert.match(hex, /^#[0-9a-f]{6}$/i, `colour ${hex}`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
};
const hueOf = (hex) => {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) return 0;
  let hue;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  return ((hue * 60) + 360) % 360;
};
const hueDistance = (a, b) => {
  const d = Math.abs(hueOf(a) - hueOf(b));
  return Math.min(d, 360 - d);
};

test('every card is well-formed, 5:7 and labelled', () => {
  for (const { suit, rank, svg } of all) {
    const [rootEl] = parse(svg);
    assert.equal(rootEl.name, 'svg');
    assert.equal(rootEl.attrs.xmlns, 'http://www.w3.org/2000/svg');
    const [x, y, w, h] = rootEl.attrs.viewBox.split(' ').map(Number);
    assert.deepEqual([x, y, w * 7], [0, 0, h * 5]);
    const label = rank ? `${NAMES[rank - 1]} of ${suit}` : 'Face-down card';
    assert.equal(rootEl.attrs['aria-label'], label);
    assert.doesNotMatch(svg, /NaN|undefined|null|Infinity/);
  }
});

test('all 52 faces and the back are distinct, even without their labels', () => {
  const art = all.map(({ svg }) => svg.replace(/ aria-label="[^"]*"/, ''));
  assert.equal(new Set(art).size, 53);
});

test('cards are safe to put inline together, cheap to draw and need nothing external', () => {
  for (const { svg } of all) {
    assert.doesNotMatch(svg, / id=|url\(|href|<style|<text|<image|<script|font|filter|backdrop/i);
  }
});

test('ace to ten have the right number of pips, all of the right suit', () => {
  for (const { suit, rank, svg } of deck) {
    const pips = parts(svg, 'pip');
    assert.equal(pips.length, rank <= 10 ? rank : 0, `${rank} of ${suit}`);
    const [cornerSuit] = parts(svg, 'corner-suit');
    for (const pip of pips) {
      assert.equal(pip.attrs.d, cornerSuit.attrs.d);
      assert.equal(pip.attrs.fill, cornerSuit.attrs.fill);
    }
  }
});

test('pips do not coincide, stay on the card and are mirrored left to right', () => {
  for (const { rank, svg } of deck.filter((c) => c.rank <= 10)) {
    const spots = parts(svg, 'pip').map(centre);
    const keys = new Set(spots.map(String));
    assert.equal(keys.size, rank);
    for (const [x, y] of spots) {
      assert.ok(x > 25 && x < 225 && y > 75 && y < 275, `pip at ${x},${y}`);
      assert.ok(keys.has(String([250 - x, y])));
    }
  }
});

test('pips below the middle are upside down, the rest upright', () => {
  for (const { svg } of deck.filter((c) => c.rank <= 10)) {
    for (const pip of parts(svg, 'pip')) {
      assert.equal(pip.attrs.transform.includes('rotate(180)'), centre(pip)[1] > 175.01);
    }
  }
});

test('every face shows rank and suit inside the top fifth and the left half', () => {
  for (const { suit, rank, svg } of deck) {
    const ranks = parts(svg, 'rank');
    assert.equal(ranks.length, 1, `${rank} of ${suit} has one rank`);
    const [, rx, ry] = ranks[0].attrs.transform.match(/^translate\((\S+) (\S+)\) scale\((\S+)\)$/);
    const scale = Number(ranks[0].attrs.transform.match(/scale\((\S+)\)/)[1]);
    assert.ok(Number(rx) + 56 * scale <= 125, `rank box stays in left half: ${rank} of ${suit}`);
    assert.ok(Number(ry) + 56 * scale <= 350 / 5, `rank box stays in top fifth: ${rank} of ${suit}`);
    const suits = parts(svg, 'corner-suit');
    assert.equal(suits.length, 1, `${rank} of ${suit} has one corner suit`);
    const [sx, sy] = centre(suits[0]);
    const suitScale = Number(suits[0].attrs.transform.match(/scale\((\S+)\)/)[1]);
    const half = 50 * suitScale;
    assert.ok(sx - half >= 0 && sx + half <= 125, `suit box stays in left half: ${rank} of ${suit}`);
    assert.ok(sy - half >= 0 && sy + half <= 350 / 5, `suit box stays in top fifth: ${rank} of ${suit}`);
    for (const part of ['rank', 'rank-glow', 'corner-suit', 'corner-suit-glow']) {
      const box = oneBounds(svg, part);
      const right = part.endsWith('glow') ? 250 * 0.53 : 125;
      assert.ok(box.left >= 0 && box.top >= 0, `${part} on card: ${rank} of ${suit}`);
      assert.ok(box.right <= right, `${part} stays out of the fan overlap: ${rank} of ${suit}`);
      assert.ok(box.bottom <= 350 / 5, `${part} stays in the top fifth: ${rank} of ${suit}`);
    }
  }
});

test('ranks line up with each other and keep a clear gap to the corner suit', () => {
  const lefts = new Set();
  const tops = new Set();
  for (const { suit, rank, svg } of deck) {
    const rankBox = oneBounds(svg, 'rank');
    const suitBox = oneBounds(svg, 'corner-suit');
    const rankGlow = oneBounds(svg, 'rank-glow');
    const suitGlow = oneBounds(svg, 'corner-suit-glow');
    lefts.add(Math.round(rankBox.left * 10) / 10);
    tops.add(Math.round(rankBox.top * 10) / 10);
    assert.ok(rankBox.right < suitBox.left, `${rank} of ${suit}: rank and suit do not overlap`);
    assert.ok(suitBox.left - rankBox.right >= 10, `${rank} of ${suit}: rank-to-suit gap`);
    assert.ok(rankGlow.right < suitGlow.left, `${rank} of ${suit}: glows do not overlap`);
    assert.ok(suitGlow.left - rankGlow.right >= 2, `${rank} of ${suit}: glow gap`);
  }
  assert.equal(lefts.size, 1, `ranks share a left edge, got ${[...lefts]}`);
  assert.equal(tops.size, 1, `ranks share a top edge, got ${[...tops]}`);
});

test('minimum margins to the edge and the frame for every rank and suit', () => {
  const MIN_EDGE = 14;
  const MIN_FRAME = 10;
  const MIN_GLOW_FRAME = 7;
  for (const { suit, rank, svg } of deck) {
    for (const part of ['rank', 'corner-suit']) {
      const box = oneBounds(svg, part);
      const edge = Math.min(box.left - CARD_EDGE, 250 - CARD_EDGE - box.right, box.top - CARD_EDGE, 350 - CARD_EDGE - box.bottom);
      const frame = Math.min(box.left - FRAME_INSET, 250 - FRAME_INSET - box.right, box.top - FRAME_INSET, 350 - FRAME_INSET - box.bottom);
      assert.ok(edge >= MIN_EDGE, `${rank} of ${suit} ${part}: edge margin ${edge}`);
      assert.ok(frame >= MIN_FRAME, `${rank} of ${suit} ${part}: frame margin ${frame}`);
    }
    for (const part of ['rank-glow', 'corner-suit-glow']) {
      const box = oneBounds(svg, part);
      const frame = Math.min(box.left - FRAME_INSET, 250 - FRAME_INSET - box.right, box.top - FRAME_INSET, 350 - FRAME_INSET - box.bottom);
      assert.ok(frame >= MIN_GLOW_FRAME, `${rank} of ${suit} ${part}: glow frame margin ${frame}`);
    }
  }
});

test('pips keep clear of the edge, the frame and each other', () => {
  for (const { suit, rank, svg } of deck.filter((c) => c.rank <= 10)) {
    const pips = parts(svg, 'pip').map(elementBounds);
    const glows = parts(svg, 'pip-glow').map(elementBounds);
    for (const box of pips) {
      const edge = Math.min(box.left - CARD_EDGE, 250 - CARD_EDGE - box.right, box.top - CARD_EDGE, 350 - CARD_EDGE - box.bottom);
      const frame = Math.min(box.left - FRAME_INSET, 250 - FRAME_INSET - box.right, box.top - FRAME_INSET, 350 - FRAME_INSET - box.bottom);
      assert.ok(edge >= 40, `${rank} of ${suit} pip edge margin ${edge}`);
      assert.ok(frame >= 40, `${rank} of ${suit} pip frame margin ${frame}`);
    }
    for (const box of glows) {
      const frame = Math.min(box.left - FRAME_INSET, 250 - FRAME_INSET - box.right, box.top - FRAME_INSET, 350 - FRAME_INSET - box.bottom);
      assert.ok(frame >= 38, `${rank} of ${suit} pip glow frame margin ${frame}`);
    }
    for (let i = 0; i < pips.length; i += 1) {
      for (let j = i + 1; j < pips.length; j += 1) {
        const a = pips[i];
        const b = pips[j];
        const gap = Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom);
        assert.ok(gap >= 6, `${rank} of ${suit}: pips ${i} and ${j} have gap ${gap}`);
      }
    }
  }
});

test('court figures and their suit sigils sit inside the octagon and clear the card frame', () => {
  for (const { suit, rank, svg } of deck.filter((c) => c.rank >= 11)) {
    const frame = parts(svg, 'court-frame');
    assert.equal(frame.length, 1, `${rank} of ${suit} has one octagon frame`);
    const framePoints = pathPoints(frame[0].attrs.d);
    const half = Number(frame[0].attrs['stroke-width']) / 2;
    const inner = {
      left: Math.min(...framePoints.map((p) => p[0])) + half,
      right: Math.max(...framePoints.map((p) => p[0])) - half,
      top: Math.min(...framePoints.map((p) => p[1])) + half,
      bottom: Math.max(...framePoints.map((p) => p[1])) - half,
    };
    assert.ok(inner.top >= 70, `${rank} of ${suit}: the court panel stays below the top fifth`);
    for (const [name, minOctagon, minFrame] of [
      ['court-figure', 4, 30],
      ['court-sigil', 4, 30],
      ['court-glow', 2, 30],
    ]) {
      const box = oneBounds(svg, name);
      const octagon = Math.min(box.left - inner.left, inner.right - box.right, box.top - inner.top, inner.bottom - box.bottom);
      const cardFrame = Math.min(box.left - FRAME_INSET, 250 - FRAME_INSET - box.right, box.top - FRAME_INSET, 350 - FRAME_INSET - box.bottom);
      assert.ok(octagon >= minOctagon, `${rank} of ${suit} ${name}: octagon margin ${octagon}`);
      assert.ok(cardFrame >= minFrame, `${rank} of ${suit} ${name}: card frame margin ${cardFrame}`);
    }
  }
});

test('frame, rank and suit stay thick and large enough at 45 px wide', () => {
  for (const { suit, rank, svg } of deck) {
    const frame = parts(svg, 'frame')[0];
    const core = parts(svg, 'frame-core')[0];
    assert.ok(Number(frame.attrs['stroke-width']) / 250 * 45 >= 1, 'frame line at least 1 px at 45 px');
    assert.ok(Number(core.attrs['stroke-width']) / 250 * 45 >= 0.4, 'frame hot core shows at 45 px');
    const rankEl = parts(svg, 'rank')[0];
    assert.ok(Number(rankEl.attrs['stroke-width']) / 250 * 45 >= 1.3, 'rank tube at least 1.3 px at 45 px');
    const rankScale = Number(rankEl.attrs.transform.match(/scale\((\S+)\)/)[1]);
    assert.ok(48 * rankScale / 350 * 63 >= 6.9, 'rank glyph at least 6.9 px tall at 45 px wide');
    const suitEl = parts(svg, 'corner-suit')[0];
    const suitScale = Number(suitEl.attrs.transform.match(/scale\((\S+)\)/)[1]);
    assert.ok(100 * suitScale / 250 * 45 >= 8, 'corner suit at least 8 px wide at 45 px');
  }
});

test('the four suits differ by shape alone', () => {
  const marks = SUITS.map((suit) => parts(cardFaceSvg({ suit, rank: 2 }), 'pip')[0].attrs);
  assert.equal(new Set(marks.map((m) => m.d)).size, 4, 'four distinct suit shapes');
});

test('hearts and diamonds share hot pink; clubs and spades share electric cyan', () => {
  const colour = (suit) => parts(cardFaceSvg({ suit, rank: 2 }), 'pip')[0].attrs.fill;
  assert.equal(colour('hearts'), '#ff2d8a');
  assert.equal(colour('diamonds'), '#ff2d8a');
  assert.equal(colour('clubs'), '#19e6ff');
  assert.equal(colour('spades'), '#19e6ff');
});

test('the red and dark suit colours differ strongly in hue', () => {
  const red = parts(cardFaceSvg({ suit: 'hearts', rank: 2 }), 'pip')[0].attrs.fill;
  const dark = parts(cardFaceSvg({ suit: 'clubs', rank: 2 }), 'pip')[0].attrs.fill;
  assert.ok(hueDistance(red, dark) > 120, `hue distance ${hueDistance(red, dark)}`);
});

const FACE_GLASS = ['#130d38', '#1e1550', '#07041c'];

test('every mark on a face uses only its pair colour, glass or white', () => {
  const allowed = {
    hearts: new Set(['#ff2d8a', ...FACE_GLASS, '#ffffff']),
    diamonds: new Set(['#ff2d8a', ...FACE_GLASS, '#ffffff']),
    clubs: new Set(['#19e6ff', ...FACE_GLASS, '#ffffff']),
    spades: new Set(['#19e6ff', ...FACE_GLASS, '#ffffff']),
  };
  for (const { suit, rank, svg } of deck) {
    for (const el of parse(svg)) {
      for (const name of ['fill', 'stroke']) {
        const value = el.attrs[name];
        if (!value || !value.startsWith('#')) continue;
        assert.ok(
          allowed[suit].has(value.toLowerCase()),
          `${rank} of ${suit}: ${name}=${value} is not ${[...allowed[suit]].join(', ')}`,
        );
      }
    }
  }
});

test('all face colours in the SVG strings are the two suit colours, glass or white', () => {
  const faceColours = new Set();
  for (const { svg } of deck) {
    for (const [, value] of svg.matchAll(/(?:fill|stroke)="(#[0-9a-fA-F]{6})"/g)) {
      faceColours.add(value.toLowerCase());
    }
  }
  assert.deepEqual(
    [...faceColours].sort(),
    ['#07041c', '#130d38', '#19e6ff', '#1e1550', '#ff2d8a', '#ffffff'],
  );
});

test('court cards are filled neon portraits with a big suit sigil', () => {
  for (const suit of SUITS) {
    const colour = parts(cardFaceSvg({ suit, rank: 2 }), 'pip')[0].attrs.fill;
    const shape = parts(cardFaceSvg({ suit, rank: 2 }), 'pip')[0].attrs.d;
    const figures = [11, 12, 13].map((rank) => {
      const svg = cardFaceSvg({ suit, rank });
      const figure = parts(svg, 'court-figure');
      assert.equal(figure.length, 1, `one court figure on ${rank} of ${suit}`);
      assert.equal(figure[0].attrs.fill, colour, `court figure filled in the suit colour on ${rank} of ${suit}`);
      assert.notEqual(figure[0].attrs.fill, 'none', 'court figure is not a thin outline');
      const sigils = parts(svg, 'court-sigil');
      assert.equal(sigils.length, 1, `one suit sigil on ${rank} of ${suit}`);
      assert.equal(sigils[0].attrs.d, shape, `the sigil is the ${suit} shape on ${rank}`);
      assert.equal(parts(svg, 'pip').length, 0, `no pips on ${rank} of ${suit}`);
      const frame = parts(svg, 'court-frame')[0];
      const frameTop = Math.min(...pathPoints(frame.attrs.d).map((p) => p[1]));
      assert.ok(frameTop >= 70, 'court art stays below the top fifth');
      return figure[0].attrs.d;
    });
    assert.equal(new Set(figures).size, 3, `jack, queen and king differ for ${suit}`);
  }
  const sigil = (suit) => parts(cardFaceSvg({ suit, rank: 12 }), 'court-sigil')[0].attrs.d;
  assert.notEqual(sigil('hearts'), sigil('diamonds'), 'heart and diamond courts differ by sigil');
  assert.notEqual(sigil('clubs'), sigil('spades'), 'club and spade courts differ by sigil');
});

test('the back is a neon emblem with no rank or suit mark', () => {
  const svg = cardBackSvg();
  assert.equal(parts(svg, 'rank').length, 0);
  assert.equal(parts(svg, 'corner-suit').length, 0);
  assert.equal(parts(svg, 'pip').length, 0);
  assert.equal(parts(svg, 'emblem-sun').length, 1);
  assert.ok(parts(svg, 'emblem-grid').length === 1);
});

test('the back has its own plum field and a top band so it reads as face-down in a stack', () => {
  const svg = cardBackSvg();
  assert.match(svg, /#2c1163/);
  for (const glass of FACE_GLASS) assert.ok(!svg.includes(glass), `back avoids face glass ${glass}`);
  const arch = parts(svg, 'back-arch');
  assert.equal(arch.length, 1);
  const ys = arch[0].attrs.d.match(/-?\d+(?:\.\d+)?/g).map(Number).filter((_, i) => i % 2 === 1);
  assert.ok(Math.max(...ys) <= 70, 'back top band sits in the top fifth');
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

test('every style rule in theme.css is scoped to the neon theme', () => {
  const css = read('assets/themes/neon/theme.css').replace(/\/\*[\s\S]*?\*\//g, '');
  // Blank out @keyframes blocks and @media wrappers, then check every selector.
  const withoutKeyframes = css.replace(/@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  assert.doesNotMatch(withoutKeyframes, /@import|https?:|data:/);
  assert.doesNotMatch(css, /@keyframes|filter\s*:|backdrop-filter/);
  let depth = 0;
  let buffer = '';
  const selectors = [];
  for (const ch of withoutKeyframes) {
    if (ch === '{') {
      if (depth === 0 && !buffer.trim().startsWith('@')) selectors.push(buffer.trim());
      depth += 1;
      buffer = '';
    } else if (ch === '}') {
      depth -= 1;
      buffer = '';
    } else if (ch === ';' || ch === '\n') {
      if (depth === 0) buffer += ' ';
    } else {
      buffer += ch;
    }
  }
  assert.ok(selectors.length > 20, `expected the theme to style the page, got ${selectors.length} rules`);
  for (const selector of selectors) {
    for (const one of selector.split(',')) {
      assert.ok(
        one.trim().startsWith(':root[data-theme="neon"]'),
        `rule not scoped to the neon theme: ${one.trim()}`,
      );
    }
  }
});

test('theme.css stops its movement for reduced motion and references only local files', () => {
  const css = read('assets/themes/neon/theme.css');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /:root\[data-theme="neon"\][^{]*\{[^}]*animation:\s*none/);
  for (const [, path] of css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) {
    assert.match(path, /^\.\/[\w-]+\.[a-z]+$/i, `relative local file: ${path}`);
    assert.ok(existsSync(root + 'assets/themes/neon/' + path.slice(2)), `missing ${path}`);
  }
});

test('the demo page loads the theme and the neon card module', () => {
  const html = read('assets/themes/neon/demo.html');
  assert.match(html, /data-theme="neon"/);
  assert.match(html, /href="theme\.css"/);
  assert.match(html, /from '\.\/cards\.js'|from "\.\/cards\.js"/);
});

test('the backdrop is a local static neon night with no scripts or external files', () => {
  const svg = read('assets/themes/neon/backdrop.svg');
  assert.match(svg, /^<svg[^>]*viewBox="0 0 1600 1000"[^>]*>/);
  const withoutNs = svg.replace('xmlns="http://www.w3.org/2000/svg"', '');
  assert.doesNotMatch(withoutNs, /<script|<image|href=|<foreignObject|https?:|data:/i);
  assert.doesNotMatch(svg, /<animate|@keyframes|<style/i);
  const ids = new Set([...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g)) {
    assert.ok(ids.has(ref), `backdrop reference resolves: ${ref}`);
  }
  assert.ok(ids.size >= 6, 'backdrop defines its gradients and mask');
});

const neonCss = () => read('assets/themes/neon/theme.css').replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBlock(css, selector) {
  const at = css.indexOf(selector);
  assert.notEqual(at, -1, `missing rule ${selector}`);
  const open = css.indexOf('{', at);
  return css.slice(open + 1, css.indexOf('}', open));
}

test('neon lights a card under the pointer and previews the run it would bring', () => {
  const css = neonCss();
  assert.match(
    css,
    /:root\[data-theme="neon"\] body:not\(\.is-dragging\) \.pile-tableau \.card\.is-face-up[^{]*:hover\s*\{[^}]*box-shadow/,
  );
  assert.match(
    css,
    /:root\[data-theme="neon"\] body:not\(\.is-dragging\) \.pile-tableau \.card\.is-face-up[^{]*:hover ~ \.card\.is-face-up[^{]*\{[^}]*box-shadow/,
  );
  assert.match(css, /body:not\(\.is-dragging\) \.pile-waste > \.card\.is-top[^{]*:hover/);
  assert.match(css, /body:not\(\.is-dragging\) \.pile-stock:not\(\.is-empty\):hover > \.card\.is-top/);
});

test('neon gives selection, dragging and legal drops a crisp edge', () => {
  const css = neonCss();
  const selected = ruleBlock(css, ':root[data-theme="neon"] .card.is-selected {');
  assert.match(selected, /box-shadow:[^;]*#ffffff/);
  assert.match(selected, /var\(--neon-select\)/);
  assert.doesNotMatch(selected, /var\(--neon-(cyan|pink)\)/);
  const dragging = ruleBlock(css, ':root[data-theme="neon"] .card.is-dragging {');
  assert.match(dragging, /box-shadow:[^;]*#ffffff/);
  assert.match(dragging, /var\(--neon-drag\)/);
  assert.doesNotMatch(dragging, /var\(--neon-(cyan|pink)\)/);
  const targetTop = ruleBlock(css, ':root[data-theme="neon"] .pile.is-drop-target > .card.is-top {');
  assert.match(targetTop, /box-shadow:[^;]*var\(--neon-yellow\)/);
  const hoverTop = ruleBlock(css, ':root[data-theme="neon"] .pile.is-drop-hover > .card.is-top {');
  assert.match(hoverTop, /box-shadow:[^;]*#ffffff[^;]*var\(--neon-yellow\)/);
  const targetSlot = ruleBlock(css, ':root[data-theme="neon"] .pile.is-drop-target::before');
  assert.match(targetSlot, /border-color:\s*var\(--neon-yellow\)/);
  assert.match(targetSlot, /box-shadow:[^;]*rgb\(255 228 92/);
});

test('neon selection and drag colours do not blend into the suit frames or hints', () => {
  const css = neonCss();
  const select = css.match(/--neon-select:\s*(#[0-9a-f]{6})/i)?.[1];
  const drag = css.match(/--neon-drag:\s*(#[0-9a-f]{6})/i)?.[1];
  assert.equal(select, '#b388ff');
  assert.equal(drag, '#ff9b3d');
  for (const colour of [select, drag]) {
    assert.notEqual(colour, '#ff2d8a', 'not the red-suit or hint-source pink');
    assert.notEqual(colour, '#19e6ff', 'not the black-suit cyan');
    assert.notEqual(colour, '#84ff2e', 'not the hint-destination lime');
    assert.notEqual(colour, '#ffe45c', 'not the focus or drop yellow');
    assert.notEqual(colour, '#ffffff', 'not the hover or drop-hover white');
  }
  assert.notEqual(select, drag, 'selection and dragging remain distinct');
});

test('neon keeps card glows short enough to leave the rank strip above clear', () => {
  const css = neonCss();
  const selectors = [
    ':root[data-theme="neon"] .card.is-selected {',
    ':root[data-theme="neon"] .card.is-dragging {',
    ':root[data-theme="neon"] .card.is-hint-source {',
    ':root[data-theme="neon"] .pile.is-drop-target > .card.is-top {',
    ':root[data-theme="neon"] .pile.is-drop-hover > .card.is-top {',
  ];
  for (const selector of selectors) {
    const block = ruleBlock(css, selector);
    const shadow = block.match(/box-shadow:([^;]+)/)?.[1] ?? '';
    for (const [, px] of shadow.matchAll(/(\d+(?:\.\d+)?)px/g)) {
      assert.ok(Number(px) <= 14, `${selector}: ${px}px shadow reaches the rank strip above`);
    }
  }
});

test('neon gives Finish and the Settings tiles their own neon treatment', () => {
  const css = neonCss();
  const finish = ruleBlock(css, ':root[data-theme="neon"] .toolbar .finish-button {');
  assert.match(finish, /font-size:\s*\.95rem/);
  assert.match(finish, /background:\s*linear-gradient/);
  assert.match(finish, /color:\s*#1a0933/);
  const finishActive = ruleBlock(css, ':root[data-theme="neon"] .toolbar .finish-button:active:not(:disabled) {');
  assert.doesNotMatch(finishActive, /transform:/, 'the toolbar button keeps its vertical centring');
  assert.match(css, /--panel-focus:\s*#19e6ff/);
  assert.match(css, /--panel-choice-hover:\s*rgb\(25 230 255/);
  assert.match(css, /:root\[data-theme="neon"\] \.theme-choice:hover\s*\{[^}]*var\(--neon-cyan\)/);
  assert.match(css, /:root\[data-theme="neon"\] \.theme-choice:has\(input:checked\)\s*\{/);
  assert.match(css, /:root\[data-theme="neon"\] button:active:not\(:disabled\)\s*\{[^}]*translateY\(2px\)/);
});

test('neon stops its transitions and pulses for reduced motion', () => {
  const css = read('assets/themes/neon/theme.css');
  const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(reduced, /animation:\s*none/);
  assert.match(reduced, /transition:\s*none/);
});

test('neon keeps empty slots, cards and surrounding chrome quieter than the cards', () => {
  const css = neonCss();
  const slot = ruleBlock(css, ':root[data-theme="neon"] .pile::before {');
  assert.match(slot, /font-size:\s*calc\(var\(--card-w\) \* \.26\)/);
  assert.match(slot, /text-shadow:\s*none/);
  assert.match(slot, /box-shadow:\s*none/);
  assert.match(slot, /border:\s*1\.5px dashed/);

  const cards = ruleBlock(
    css,
    ':root[data-theme="neon"] .card-face,\n:root[data-theme="neon"] .card-back {',
  );
  assert.match(cards, /background:\s*#130d38/);
  assert.match(cards, /0 8px 16px rgb\(0 0 0 \/ 28%\)/);

  const statusAt = css.lastIndexOf(':root[data-theme="neon"] .status {');
  const status = css.slice(css.indexOf('{', statusAt) + 1, css.indexOf('}', statusAt));
  assert.match(status, /text-shadow:\s*none/);
  assert.doesNotMatch(status, /0 0 14px rgb\(25 230 255/);

  const title = ruleBlock(css, ':root[data-theme="neon"] .toolbar h1 {');
  assert.doesNotMatch(title, /0 0 12px rgb\(255 45 138 \/ 80%\)/);

  const button = ruleBlock(css, ':root[data-theme="neon"] button,\n:root[data-theme="neon"] select {');
  assert.match(button, /text-shadow:\s*none/);
  assert.doesNotMatch(button, /0 0 12px rgb\(25 230 255/);

  const score = ruleBlock(css, ':root[data-theme="neon"] .score-value {');
  assert.doesNotMatch(score, /0 0 10px rgb\(25 230 255/);

  const panel = ruleBlock(css, ':root[data-theme="neon"] .panel {');
  assert.doesNotMatch(panel, /0 0 36px rgb\(25 230 255/);
  assert.doesNotMatch(panel, /0 0 70px rgb\(255 45 138/);
});
