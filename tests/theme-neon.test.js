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
    assert.ok(Number(rx) + 56 * scale <= 125, `rank stays in left half: ${rank} of ${suit}`);
    assert.ok(Number(ry) + 56 * scale <= 350 / 5, `rank stays in top fifth: ${rank} of ${suit}`);
    const suits = parts(svg, 'corner-suit');
    assert.equal(suits.length, 1, `${rank} of ${suit} has one corner suit`);
    const [sx, sy] = centre(suits[0]);
    const suitScale = Number(suits[0].attrs.transform.match(/scale\((\S+)\)/)[1]);
    const half = 50 * suitScale;
    assert.ok(sx - half >= 0 && sx + half <= 125, `suit stays in left half: ${rank} of ${suit}`);
    assert.ok(sy - half >= 0 && sy + half <= 350 / 5, `suit stays in top fifth: ${rank} of ${suit}`);
  }
});

test('rank and suit have clear margins inside the top fifth and left half', () => {
  for (const { suit, rank, svg } of deck) {
    const rankEl = parts(svg, 'rank')[0];
    const [, rx, ry] = rankEl.attrs.transform.match(/^translate\((\S+) (\S+)\) scale\((\S+)\)$/);
    const scale = Number(rankEl.attrs.transform.match(/scale\((\S+)\)/)[1]);
    assert.ok(Number(rx) >= 20, `rank clears the frame on the left: ${rank} of ${suit}`);
    assert.ok(Number(ry) + 4 * scale >= 16, `rank clears the frame at the top: ${rank} of ${suit}`);
    const suitEl = parts(svg, 'corner-suit')[0];
    const [sx, sy] = centre(suitEl);
    const suitScale = Number(suitEl.attrs.transform.match(/scale\((\S+)\)/)[1]);
    assert.ok(sx - 45 * suitScale >= 20, `suit clears the frame on the left: ${rank} of ${suit}`);
    assert.ok(sy - 50 * suitScale >= 12, `suit clears the frame at the top: ${rank} of ${suit}`);
    assert.ok(sy + 50 * suitScale <= 68, `suit stays in the top fifth: ${rank} of ${suit}`);
    // The widest rank glyph (10) ends at local x = 49.
    const rankEnd = Number(rx) + 49 * scale;
    assert.ok(rankEnd < sx - 45 * suitScale, `rank and suit do not touch: ${rank} of ${suit}`);
  }
});

test('frame, rank and suit stay thick and large enough at 45 px wide', () => {
  for (const { suit, rank, svg } of deck) {
    const frame = parts(svg, 'frame')[0];
    const core = parts(svg, 'frame-core')[0];
    assert.ok(Number(frame.attrs['stroke-width']) / 250 * 45 >= 1, 'frame line at least 1 px at 45 px');
    assert.ok(Number(core.attrs['stroke-width']) / 250 * 45 >= 0.4, 'frame hot core shows at 45 px');
    const rankEl = parts(svg, 'rank')[0];
    assert.ok(Number(rankEl.attrs['stroke-width']) / 250 * 45 >= 1.8, 'rank tube at least 1.8 px at 45 px');
    const rankScale = Number(rankEl.attrs.transform.match(/scale\((\S+)\)/)[1]);
    assert.ok(48 * rankScale / 350 * 63 >= 7.5, 'rank glyph at least 7.5 px tall at 45 px wide');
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
      assert.ok(Number(frame.attrs.y) >= 70, 'court art stays below the top fifth');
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
