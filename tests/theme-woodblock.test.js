import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const themeDir = join(here, '..', 'assets', 'themes', 'woodblock');
const hadDocument = 'document' in globalThis;
const { cardFaceSvg, cardBackSvg } = await import('../assets/themes/woodblock/cards.js');
const css = readFileSync(join(themeDir, 'theme.css'), 'utf8');
const demo = readFileSync(join(themeDir, 'demo.html'), 'utf8');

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

function luminance(hex) {
  const [r, g, b] = hex.replace('#', '').match(/../g).map((v) => {
    const c = parseInt(v, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Every selector in a stylesheet, including rules nested inside @media. */
function selectorsInStylesheet(source) {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = [];
  const atRules = [];
  let buffer = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '{') {
      const prelude = buffer.trim().replace(/\s+/g, ' ');
      buffer = '';
      if (prelude.startsWith('@')) atRules.push(prelude);
      else selectors.push(...prelude.split(',').map((s) => s.trim()).filter(Boolean));
    } else if (ch === '}' || ch === ';') {
      buffer = '';
    } else {
      buffer += ch;
    }
  }
  return { selectors, atRules };
}

test('every card is well-formed, 5:7 and labelled', () => {
  for (const { suit, rank, svg } of all) {
    const [root] = parse(svg);
    assert.equal(root.name, 'svg');
    assert.equal(root.attrs.xmlns, 'http://www.w3.org/2000/svg');
    const [x, y, w, h] = root.attrs.viewBox.split(' ').map(Number);
    assert.deepEqual([x, y, w * 7], [0, 0, h * 5]);
    const label = rank ? `${NAMES[rank - 1]} of ${suit}` : 'Face-down card';
    assert.equal(root.attrs['aria-label'], label);
    assert.doesNotMatch(svg, /NaN|undefined|null|Infinity/);
  }
});

test('all 52 faces and the back are distinct, even without their labels', () => {
  const art = all.map(({ svg }) => svg.replace(/ aria-label="[^"]*"/, ''));
  assert.equal(new Set(art).size, 53);
});

test('cards are safe to put inline together and need nothing external', () => {
  for (const { svg } of all) {
    assert.doesNotMatch(svg, / id=|url\(|href|<style|<text|<image|<script|font/);
  }
});

test('aces to tens have the right number of pips, all of the right suit', () => {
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

test('rank and suit sit at both ends, inside the top fifth and left half', () => {
  for (const { svg } of deck) {
    const ranks = parts(svg, 'rank');
    assert.equal(ranks.length, 2);
    const [left, top] = centre(ranks[0]);
    const rankScale = Number(ranks[0].attrs.transform.match(/scale\((\S+)\)$/)[1]);
    assert.ok(top + 56 * rankScale <= 350 / 5); // ranks are 56 units high
    assert.ok(left >= 0 && left + 56 * rankScale <= 125);

    const suits = parts(svg, 'corner-suit');
    assert.equal(suits.length, 2);
    const [suitX, suitY] = centre(suits[0]);
    const size = Number(suits[0].attrs.transform.match(/scale\((\S+)\)/)[1]) * 100;
    assert.ok(suitY + size / 2 <= 350 / 5);
    assert.ok(suitX - size / 2 >= 0 && suitX + size / 2 <= 125);
  }
});

test('the four suits differ in shape, with vermilion and ink colours', () => {
  const marks = SUITS.map((suit) => parts(cardFaceSvg({ suit, rank: 2 }), 'pip')[0].attrs);
  assert.equal(new Set(marks.map((m) => m.d)).size, 4);
  const [clubs, diamonds, hearts, spades] = marks.map((m) => m.fill);
  assert.equal(clubs, spades);
  assert.equal(diamonds, hearts);
  assert.notEqual(clubs, hearts);
  assert.ok(contrast(clubs, '#fbf2dc') >= 7, 'ink suits have high contrast on cream');
  assert.ok(contrast(hearts, '#fbf2dc') >= 4.5, 'vermilion suits stay readable on cream');
});

test('faces are cream paper and the back is rich indigo', () => {
  const [faceRoot] = parse(deck[0].svg);
  const faceRects = parse(deck[0].svg).filter((e) => e.name === 'rect');
  assert.equal(faceRects[0].attrs.fill, '#fbf2dc');
  assert.equal(faceRoot.attrs.viewBox, '0 0 250 350');
  const backRoot = parse(cardBackSvg()).filter((e) => e.name === 'rect');
  const backPanel = backRoot.find((e) => e.attrs.width === '224');
  assert.ok(backPanel, 'the back has a full indigo panel');
  assert.equal(backPanel.attrs.fill, '#17344d');
  assert.ok(contrast('#fbf2dc', '#17344d') >= 7, 'face and back are unmistakable');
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

test('every rule in theme.css starts with the woodblock theme root', () => {
  const { selectors, atRules } = selectorsInStylesheet(css);
  assert.ok(selectors.length > 30, 'theme.css has a real set of overrides');
  for (const selector of selectors) {
    assert.ok(
      selector.startsWith(':root[data-theme="woodblock"]'),
      `selector is not scoped: ${selector}`,
    );
  }
  for (const atRule of atRules) {
    assert.match(atRule, /^@media\b/, `unexpected at-rule: ${atRule}`);
  }
  assert.doesNotMatch(css, /@import|@font-face|@keyframes/);
});

test('theme.css uses only local resources and stays cheap to drag over', () => {
  const urls = [...css.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1].trim().replace(/^["']|["']$/g, ''));
  assert.ok(urls.length >= 1);
  for (const url of urls) {
    assert.doesNotMatch(url, /^(?:https?:)?\/\//, `external resource: ${url}`);
    assert.ok(!url.startsWith('/'), `root-relative path breaks GitHub Pages: ${url}`);
    assert.ok(existsSync(join(themeDir, url)), `missing local resource: ${url}`);
  }
  assert.doesNotMatch(css, /\b(?:backdrop-)?filter\s*:/, 'no filters over the board');
});

test('table backgrounds are self-contained SVG, and phones get their own drawing', () => {
  const desktop = readFileSync(join(themeDir, 'table.svg'), 'utf8');
  const portrait = readFileSync(join(themeDir, 'table-portrait.svg'), 'utf8');
  for (const [name, svg] of [['table.svg', desktop], ['table-portrait.svg', portrait]]) {
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="\d+" height="\d+" viewBox="0 0 \d+ \d+"/);
    assert.doesNotMatch(svg, /<script|<image|<text|<foreignObject|href=|\bfilter=|NaN|undefined/i, `${name} is self-contained`);
    assert.equal((svg.match(/https?:\/\//g) || []).length, 1, `${name} only names the SVG namespace`);
    assert.ok(Buffer.byteLength(svg) < 400 * 1024, `${name} stays under 400 KB`);
    assert.doesNotMatch(svg, /<(?:linear|radial)Gradient\b/i, `${name} uses flat inks, not gradients`);
    const inks = new Set([...svg.matchAll(/fill="(#[0-9a-f]{6})"/gi)].map((m) => m[1].toLowerCase()));
    assert.ok(inks.size >= 4 && inks.size <= 8, `${name} uses a small flat-ink palette (${inks.size})`);
  }
  assert.match(
    css,
    /@media \(max-aspect-ratio: 4\/5\)\s*\{\s*:root\[data-theme="woodblock"\] body\s*\{[^}]*url\("table-portrait\.svg"\)/,
    'portrait screens switch to the vertical drawing',
  );
});

test('theme.css overrides the game surface and keeps text contrast', () => {
  assert.match(css, /--wb-paper:\s*#[0-9a-f]{6}/i);
  assert.match(css, /--wb-ink:\s*#[0-9a-f]{6}/i);
  assert.match(css, /--wb-vermilion:\s*#[0-9a-f]{6}/i);
  assert.match(css, /--wb-indigo:\s*#[0-9a-f]{6}/i);
  assert.match(css, /--wb-ochre:\s*#[0-9a-f]{6}/i);
  assert.match(css, /color-scheme:\s*light/);
  for (const part of [
    'body', '.toolbar', '#new-game', '.score-panel', '.status', '.pile::before',
    '.card-face', '.card.is-selected.is-top::after', '.card.is-hint-source.is-top::after',
    '.pile.is-hint-destination::after', '.pile.is-drop-target', '.panel',
    '.panel::backdrop', '.win-message', '.win-message button',
  ]) {
    assert.ok(css.includes(part), `theme.css should style ${part}`);
  }
  const ink = css.match(/--wb-ink:\s*(#[0-9a-f]{6})/i)[1];
  const paper = css.match(/--wb-paper:\s*(#[0-9a-f]{6})/i)[1];
  assert.ok(contrast(ink, paper) >= 7, 'body ink on paper has strong contrast');
});

test('the demo page uses the theme, the local art and only existing files', () => {
  assert.match(demo, /<html[^>]*data-theme="woodblock"/);
  assert.match(demo, /href="\.\/theme\.css"/);
  assert.match(demo, /from '\.\/cards\.js'/);
  assert.doesNotMatch(demo, /https?:\/\//, 'demo page needs no network');
  const refs = [
    ...demo.matchAll(/(?:href|src)="([^"#]+)"/g),
    ...demo.matchAll(/from '([^']+)'/g),
  ].map((m) => m[1]).filter((ref) => !ref.startsWith('data:'));
  assert.ok(refs.length > 0);
  for (const ref of refs) {
    assert.ok(!ref.startsWith('/'), `relative paths only: ${ref}`);
    assert.ok(existsSync(join(themeDir, ref)), `missing demo file: ${ref}`);
  }
});
