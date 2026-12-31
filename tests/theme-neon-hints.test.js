import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { boardMetrics } from '../js/render/layout.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const raw = readFileSync(root + 'assets/themes/neon/theme.css', 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');

const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .map(([, selector, body]) => ({ selectors: selector.split(',').map((s) => s.trim()), body }));

function declarations(selector) {
  const found = rules.filter((rule) => rule.selectors.includes(selector));
  assert.ok(found.length, `expected a rule for ${selector}`);
  const out = {};
  for (const rule of found) {
    for (const part of rule.body.split(';')) {
      const at = part.indexOf(':');
      if (at === -1) continue;
      out[part.slice(0, at).trim()] = part.slice(at + 1).trim();
    }
  }
  return out;
}

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const channel = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (hex) => {
  const [r, g, b] = hexToRgb(hex).map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const hueOf = (hex) => {
  const [r, g, b] = hexToRgb(hex);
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
const parseClamp = (value) => {
  const m = value.match(
    /^clamp\(([0-9]*\.?[0-9]+)px,\s*calc\(var\(--card-w\)\s*\*\s*([0-9]*\.?[0-9]+)\),\s*([0-9]*\.?[0-9]+)px\)$/,
  );
  assert.ok(m, `expected a clamp on --card-w, got ${value}`);
  const [, min, factor, max] = m.map(Number);
  return (cardW) => Math.min(max, Math.max(min, cardW * factor));
};

test('hint source and destination are different neon colours, not focus or selection colours', () => {
  const source = declarations(':root[data-theme="neon"] .card.is-hint-source');
  const destination = declarations(':root[data-theme="neon"] .pile.is-hint-destination');
  assert.equal(source['--neon-hint-style'], 'solid');
  assert.equal(destination['--neon-hint-style'], 'dashed');

  const sourceTube = source['--neon-hint-tube'];
  const destTube = destination['--neon-hint-tube'];
  assert.match(sourceTube, /^#[0-9a-f]{6}$/i);
  assert.match(destTube, /^#[0-9a-f]{6}$/i);
  assert.notEqual(sourceTube, destTube);
  assert.ok(hueDistance(sourceTube, destTube) >= 90, 'source and destination are far apart in hue');

  for (const tube of [sourceTube, destTube]) {
    assert.ok(hueDistance(tube, '#19e6ff') >= 40, `${tube} is not the selection/drop cyan`);
    assert.notEqual(tube, '#ffe45c', 'not the focus yellow');
    assert.notEqual(tube, '#ffffff', 'not the drop-hover white');
  }

  const hintSection = raw.slice(raw.indexOf('/* Hints:'), raw.indexOf('/* Score bar */'));
  assert.ok(hintSection.length > 0);
  assert.doesNotMatch(hintSection, /var\(--neon-(yellow|cyan)\)/);
});

test('hint cores are bright on the dark card glass and felt', () => {
  for (const selector of [
    ':root[data-theme="neon"] .card.is-hint-source',
    ':root[data-theme="neon"] .pile.is-hint-destination',
  ]) {
    const core = declarations(selector)['--neon-hint-core'];
    assert.match(core, /^#[0-9a-f]{6}$/i);
    assert.ok(contrast(core, '#0b0824') >= 10, `${core} on card glass`);
    assert.ok(contrast(core, '#120a30') >= 10, `${core} on the felt`);
  }
});

test('hint frames sit above cards, pass clicks through and frame the landing slot', () => {
  const shared = [
    ':root[data-theme="neon"] .card.is-hint-source::after',
    ':root[data-theme="neon"] .pile.is-hint-source::after',
    ':root[data-theme="neon"] .pile.is-hint-destination::after',
    ':root[data-theme="neon"] .pile-waste.is-hint-source:not(:empty) > .card:last-child::after',
    ':root[data-theme="neon"] .pile-waste.is-hint-destination:not(:empty) > .card:last-child::after',
  ];
  for (const selector of shared) {
    const rule = declarations(selector);
    assert.equal(rule.content, '""');
    assert.equal(rule.position, 'absolute');
    assert.ok(Number(rule['z-index']) >= 4, `${selector} draws above the cards`);
    assert.equal(rule['pointer-events'], 'none');
    assert.match(rule.inset, /--neon-hint-out/);
  }

  const landing = declarations(':root[data-theme="neon"] .pile.is-hint-destination::after');
  assert.equal(landing.top, 'auto');
  assert.match(landing.bottom, /--neon-hint-out/);
  assert.match(landing.height, /var\(--card-h\)/);

  const empty = declarations(':root[data-theme="neon"] .pile.is-hint-destination.is-empty::before');
  assert.match(empty['border-color'], /^#c8ff90$/i);
  assert.match(empty.background, /132 255 46/);

  assert.equal(
    declarations(':root[data-theme="neon"] .pile-waste.is-hint-destination:not(:empty)::after').display,
    'none',
    'the fanned waste frames its top card, not the pile origin',
  );

  assert.equal(
    declarations(':root[data-theme="neon"] .pile-tableau.is-hint-destination:has(> .card:nth-child(2))::after')['border-top-style'],
    'none',
    'a destination below another card opens its top edge so the card above is not covered',
  );
  assert.equal(
    declarations(':root[data-theme="neon"] .pile-waste:has(> .card:nth-child(2)) > .card.is-hint-source::after')[
      'border-left-style'
    ],
    'none',
    'a hinted waste card opens its left edge so the card under it is not covered',
  );
  assert.equal(
    declarations(
      ':root[data-theme="neon"] .pile-waste.is-hint-source:has(> .card:nth-child(2)) > .card:last-child::after',
    )['border-left-style'],
    'none',
    'a recycled waste card opens its left edge so the card under it is not covered',
  );
  assert.equal(
    declarations(
      ':root[data-theme="neon"] .pile-waste.is-hint-destination:has(> .card:nth-child(2)) > .card:last-child::after',
    )['border-left-style'],
    'none',
    'a fanned waste destination opens its left edge so the card under it is not covered',
  );
});

test('hint marks stand still, so reduced motion looks the same', () => {
  const hintRules = rules.filter((rule) => rule.selectors.some((s) => s.includes('is-hint')));
  assert.ok(hintRules.length > 0);
  for (const rule of hintRules) {
    for (const part of rule.body.split(';')) {
      if (/^\s*animation\s*:/.test(part)) {
        assert.match(part, /animation\s*:\s*none\b/, `hint animation must be none: ${part.trim()}`);
      }
    }
  }
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.doesNotMatch(raw, /@keyframes/);
});

test('hint frames scale with the card and never cross its face or a neighbour', () => {
  const source = declarations(':root[data-theme="neon"] .card.is-hint-source');
  const destination = declarations(':root[data-theme="neon"] .pile.is-hint-destination');
  assert.equal(source['--neon-hint-out'], destination['--neon-hint-out']);
  assert.equal(source['--neon-hint-w'], destination['--neon-hint-w']);
  const out = parseClamp(source['--neon-hint-out']);
  const width = parseClamp(source['--neon-hint-w']);

  for (const [vw, vh] of [[320, 568], [360, 740], [390, 844], [740, 360], [1280, 800], [1440, 900], [1920, 1080], [2560, 1440]]) {
    const pad = Math.min(18, Math.max(8, vw * 0.018));
    const gutter = vw >= 1000 ? 10 : 0;
    const metrics = boardMetrics({ width: vw - gutter - 2 * pad, height: vh });
    const frameOut = out(metrics.cardW);
    const tube = width(metrics.cardW);
    assert.ok(tube <= frameOut, `tube stays outside the card face at ${vw}x${vh}`);
    assert.ok(2 * frameOut <= metrics.gap + 1e-6, `frames clear the next column at ${vw}x${vh}`);
  }
});

test('the status line is brighter without growing taller', () => {
  const status = declarations(':root[data-theme="neon"] .status');
  assert.equal(status.padding, '5px 14px 6px');
  assert.equal(status.color, '#ffffff');
  assert.equal(status['font-size'], undefined, 'keeps the base font size');
  assert.equal(status['line-height'], undefined, 'keeps the base line height');
  assert.match(status.border, /^1px solid rgb\(25 230 255 \/ 58%\)$/);
  assert.ok(contrast('#ffffff', '#060214') >= 15);
});
