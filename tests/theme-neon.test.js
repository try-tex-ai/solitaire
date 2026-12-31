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

test('every mark on a face uses only its pair colour, glass or white', () => {
  const allowed = {
    hearts: new Set(['#ff2d8a', '#0b0824', '#ffffff']),
    diamonds: new Set(['#ff2d8a', '#0b0824', '#ffffff']),
    clubs: new Set(['#19e6ff', '#0b0824', '#ffffff']),
    spades: new Set(['#19e6ff', '#0b0824', '#ffffff']),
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
    ['#0b0824', '#19e6ff', '#ff2d8a', '#ffffff'],
  );
});

test('court cards are drawn as one neon line and differ by rank', () => {
  for (const suit of SUITS) {
    const lines = [11, 12, 13].map((rank) => {
      const svg = cardFaceSvg({ suit, rank });
      const court = parts(svg, 'court-line');
      assert.equal(court.length, 1, `one neon line on ${rank} of ${suit}`);
      assert.equal(parts(svg, 'pip').length, 0, `no pips on ${rank} of ${suit}`);
      return court[0].attrs.d;
    });
    assert.equal(new Set(lines).size, 3, `jack, queen and king differ for ${suit}`);
  }
});

test('the back is a neon emblem with no rank or suit mark', () => {
  const svg = cardBackSvg();
  assert.equal(parts(svg, 'rank').length, 0);
  assert.equal(parts(svg, 'corner-suit').length, 0);
  assert.equal(parts(svg, 'pip').length, 0);
  assert.equal(parts(svg, 'emblem-sun').length, 1);
  assert.ok(parts(svg, 'emblem-grid').length === 1);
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
  assert.match(selected, /var\(--neon-cyan\)/);
  const dragging = ruleBlock(css, ':root[data-theme="neon"] .card.is-dragging {');
  assert.match(dragging, /box-shadow:[^;]*#ffffff/);
  assert.match(dragging, /var\(--neon-pink\)/);
  const targetTop = ruleBlock(css, ':root[data-theme="neon"] .pile.is-drop-target > .card.is-top {');
  assert.match(targetTop, /box-shadow:[^;]*var\(--neon-yellow\)/);
  const hoverTop = ruleBlock(css, ':root[data-theme="neon"] .pile.is-drop-hover > .card.is-top {');
  assert.match(hoverTop, /box-shadow:[^;]*#ffffff[^;]*var\(--neon-yellow\)/);
  const targetSlot = ruleBlock(css, ':root[data-theme="neon"] .pile.is-drop-target::before');
  assert.match(targetSlot, /border-color:\s*var\(--neon-yellow\)/);
  assert.match(targetSlot, /box-shadow:[^;]*rgb\(255 228 92/);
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
  const finish = ruleBlock(css, ':root[data-theme="neon"] .finish-button {');
  assert.match(finish, /font-size:\s*1rem/);
  assert.match(finish, /background:\s*linear-gradient/);
  assert.match(finish, /color:\s*#1a0933/);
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
