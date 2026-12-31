import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, '..', 'assets', 'themes', 'woodblock', 'theme.css'), 'utf8');
const source = css.replace(/\/\*[\s\S]*?\*\//g, '');

const rules = [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selectors: m[1].split(',').map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean),
  body: m[2],
}));

const rulesWith = (part) => rules.filter((r) => r.selectors.some((s) => s.includes(part)));
const ruleWith = (...parts) =>
  rules.find((r) => parts.every((part) => r.selectors.some((s) => s.includes(part))));
const px = (value) => Number.parseFloat(value);

test('hint and status rules stay scoped to the woodblock theme', () => {
  const relevant = rules.filter((r) =>
    r.selectors.some((s) => /is-hint-|\.status/.test(s)),
  );
  assert.ok(relevant.length > 10);
  for (const rule of relevant) {
    for (const selector of rule.selectors) {
      assert.ok(selector.startsWith(':root[data-theme="woodblock"]'), selector);
    }
  }
});

test('source and destination have distinct, readable marks', () => {
  const sourceFrame = ruleWith('card.is-hint-source::after');
  const destFrame = ruleWith('pile.is-hint-destination::after');
  const sourceSeal = ruleWith('card.is-hint-source.is-top > .card-face::after');
  const destSeal = ruleWith('pile.is-hint-destination:not(.is-empty) > .card.is-top > .card-face::after');

  assert.ok(sourceFrame && destFrame && sourceSeal && destSeal);
  assert.match(sourceFrame.body, /solid var\(--wb-vermilion\)/);
  assert.match(destFrame.body, /double var\(--wb-vermilion\)/);
  for (const frame of [sourceFrame, destFrame]) {
    assert.match(frame.body, /var\(--wb-foam\)/, 'cream keyline for dark and red backgrounds');
    assert.match(frame.body, /var\(--wb-vermilion-dark\)/, 'ink keyline for light backgrounds');
  }
  assert.match(sourceSeal.body, /background-color:\s*var\(--wb-vermilion\)/);
  assert.match(sourceSeal.body, /linear-gradient/);
  assert.match(destSeal.body, /background-color:\s*var\(--wb-foam\)/);
  assert.match(destSeal.body, /radial-gradient/);

  for (const rule of rules.filter((r) => r.selectors.some((s) => s.includes('is-hint-')))) {
    for (const selector of rule.selectors) {
      assert.doesNotMatch(selector, /is-selected|is-drop-target|focus-visible/);
    }
  }
});

test('all moved cards, fanned waste cards and empty destinations are marked', () => {
  const sourceFrame = rulesWith('card.is-hint-source::after').find((r) => r.selectors.length >= 4);
  assert.ok(sourceFrame);
  assert.ok(sourceFrame.selectors.some((s) => s.endsWith('.card.is-hint-source::after')));
  assert.ok(sourceFrame.selectors.some((s) => s.includes('.pile-waste.is-hint-source > .card::after')));
  assert.ok(sourceFrame.selectors.some((s) => s.includes('.pile.is-hint-source > .card.is-top::after')));

  const destFrame = rulesWith('pile.is-hint-destination::after').find((r) =>
    r.selectors.some((s) => s.includes('.pile.is-hint-destination > .card.is-top::after')),
  );
  assert.ok(destFrame, 'a destination with cards marks its top card');

  const hideWholePile = ruleWith('pile.is-hint-destination:not(.is-empty)::after');
  assert.ok(hideWholePile);
  assert.match(hideWholePile.body, /display:\s*none/);

  const emptySlot = ruleWith('pile.is-hint-destination.is-empty::before');
  assert.ok(emptySlot);
  assert.match(emptySlot.body, /radial-gradient/);
  assert.match(emptySlot.body, /var\(--wb-vermilion\)/);
});

test('seals sit in the top-right corner, clear of the top-left rank and suit', () => {
  for (const part of [
    'card.is-hint-source.is-top > .card-face::after',
    'pile.is-hint-destination:not(.is-empty) > .card.is-top > .card-face::after',
  ]) {
    const seal = ruleWith(part);
    assert.ok(seal, part);
    assert.match(seal.body, /top:\s*calc\(var\(--card-w\) \* \.05\)/);
    assert.match(seal.body, /right:\s*calc\(var\(--card-w\) \* \.05\)/);
    assert.doesNotMatch(seal.body, /\bleft:\s*0/);
    assert.match(seal.body, /width:\s*clamp\(10px, calc\(var\(--card-w\) \* \.17\), 22px\)/);
  }
});

test('hint marks do not animate, so reduced motion looks the same', () => {
  assert.doesNotMatch(source, /@keyframes/);
  for (const rule of rules.filter((r) => r.selectors.some((s) => s.includes('is-hint-')))) {
    for (const match of rule.body.matchAll(/animation(?:-name)?\s*:\s*([^;]+);/g)) {
      assert.equal(match[1].trim(), 'none', rule.selectors.join(', '));
    }
    assert.doesNotMatch(rule.body, /transition\s*:/, rule.selectors.join(', '));
  }
});

test('the status slip is prominent but does not make the page taller', () => {
  const base = ruleWith('.status');
  const filled = ruleWith('.status:not(:empty)');
  const seal = ruleWith('.status:not(:empty)::before');
  assert.ok(base && filled && seal);

  const reserved = px(base.body.match(/min-height:\s*([\d.]+px)/)[1]);
  const slipHeight = px(filled.body.match(/min-height:\s*([\d.]+px)/)[1]);
  const margin = filled.body.match(/margin:\s*([^;]+);/)[1].trim().split(/\s+/);
  const marginBottom = margin.length >= 3 ? px(margin.at(-1)) : px(margin[0]);
  assert.match(base.body, /box-sizing:\s*border-box/);
  assert.ok(slipHeight + marginBottom <= reserved, `${slipHeight} + ${marginBottom} <= ${reserved}`);

  assert.match(filled.body, /border-left:\s*5px solid var\(--wb-vermilion\)/);
  assert.match(filled.body, /font-weight:\s*700/);
  assert.match(filled.body, /font-size:\s*1rem/);
  assert.match(seal.body, /background-color:\s*var\(--wb-vermilion\)/);
});
