import test from 'node:test';
import assert from 'node:assert/strict';

const hadDocument = 'document' in globalThis;
const { cardFaceSvg, cardBackSvg } = await import('../assets/cards/card-art.js');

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

test('every face shows its rank and suit at both ends, within the top fifth', () => {
  for (const { svg } of deck) {
    const ranks = parts(svg, 'rank');
    assert.equal(ranks.length, 2);
    const [, top, scale] = ranks[0].attrs.transform.match(/^translate\(\S+ (\S+)\) scale\((\S+)\)$/);
    assert.ok(Number(top) + 56 * Number(scale) <= 350 / 5); // ranks are 56 units high
    const suits = parts(svg, 'corner-suit');
    assert.equal(suits.length, 2);
    const size = Number(suits[0].attrs.transform.match(/scale\((\S+)\)/)[1]) * 100;
    assert.ok(centre(suits[0])[1] + size / 2 <= 350 / 5);
  }
});

test('the four suits differ in shape, and the colours are red and black', () => {
  const marks = SUITS.map((suit) => parts(cardFaceSvg({ suit, rank: 2 }), 'pip')[0].attrs);
  assert.equal(new Set(marks.map((m) => m.d)).size, 4);
  const [clubs, diamonds, hearts, spades] = marks.map((m) => m.fill);
  assert.equal(clubs, spades);
  assert.equal(diamonds, hearts);
  assert.notEqual(clubs, hearts);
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
