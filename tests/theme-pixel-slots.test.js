import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const css = readFileSync(
  fileURLToPath(new URL('../assets/themes/pixel/theme.css', import.meta.url)),
  'utf8',
);
const SCOPE = ':root[data-theme="pixel"]';

/** Top-level style rules as selector -> declarations, later rules winning. */
function parseRules(text) {
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = new Map();
  for (const [, selector, body] of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const key = selector.trim();
    if (key.startsWith('@')) continue;
    const declarations = rules.get(key) ?? {};
    for (const part of body.split(';')) {
      const colon = part.indexOf(':');
      if (colon === -1) continue;
      declarations[part.slice(0, colon).trim()] = part.slice(colon + 1).trim();
    }
    rules.set(key, declarations);
  }
  return rules;
}

/** Alpha of an rgb()/rgba() colour, or 1 for an opaque colour. */
function alpha(colour) {
  const slash = colour.match(/\/\s*([\d.]+)(%?)\s*\)/);
  if (slash) return slash[2] ? Number(slash[1]) / 100 : Number(slash[1]);
  const rgba = colour.match(/rgba\([^)]*,\s*([\d.]+)\s*\)/);
  if (rgba) return Number(rgba[1]);
  return colour === 'transparent' ? 0 : 1;
}

const rules = parseRules(css);

test('an empty pixel slot is a hollow outline, not a card-like fill', () => {
  const slot = rules.get(`${SCOPE} .pile::before`);
  assert.ok(slot, 'the slot rule exists');
  assert.match(slot.border, /(dotted|dashed)/, 'slot outline is dotted or dashed');
  assert.doesNotMatch(slot.border, /\bsolid\b/, 'no solid card frame');
  assert.equal(slot['background-image'], 'none', 'no card-back pattern');
  assert.ok(
    alpha(slot['background-color']) <= 0.1,
    `landscape shows through: ${slot['background-color']}`,
  );
  assert.match(slot['box-shadow'], /inset 0 [1-9]\d*px/, 'dark inner top edge');
  assert.doesNotMatch(slot['box-shadow'], /#efb83f|#ffd04a/i, 'no chest-coloured frame');
});

test('empty piles keep the hollow outline instead of turning solid', () => {
  const empty = rules.get(`${SCOPE} .pile.is-empty::before`);
  if (empty?.['border-style']) {
    assert.match(empty['border-style'], /(dotted|dashed)/);
  }
});

test('foundations carry only a faint ace mark, never a suit', () => {
  const slot = rules.get(`${SCOPE} .pile::before`);
  const foundation = rules.get(`${SCOPE} .pile-foundation::before`);
  assert.equal(foundation?.content, '"A"');
  assert.ok(alpha(slot.color) <= 0.6, 'the ace mark stays quiet');
});

test('an empty stock is plain, and a recyclable one shows a turn arrow', () => {
  const stock = rules.get(`${SCOPE} .pile-stock::before`);
  assert.equal(stock?.content, '""', 'no plus or icon on a plain empty stock');
  assert.equal(stock['background-image'], undefined, 'no drawn mark on a plain empty stock');

  const recycle = rules.get(`${SCOPE} .pile-stock.can-recycle::before`);
  assert.ok(recycle, 'recycle rule exists');
  assert.match(recycle.content, /21BB/i, 'shows the turn arrow');
  assert.match(recycle['border-color'], /#ffe05a/i, 'gold outline marks it clickable');
  assert.match(recycle.color, /#ffe05a/i);
  assert.ok(
    alpha(recycle['background-color']) <= 0.2,
    `recycle stays a hollow slot: ${recycle['background-color']}`,
  );
});

test('the old card-like slot colours are gone', () => {
  for (const retired of ['#efb83f', '#f4c64e', '#c98921']) {
    assert.ok(!css.toLowerCase().includes(retired), `still uses ${retired}`);
  }
});
