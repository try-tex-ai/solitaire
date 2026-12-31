import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const themeDir = `${root}assets/themes/pixel`;
const css = readFileSync(`${themeDir}/theme.css`, 'utf8');

/** Every style rule in a stylesheet, with the @media/@supports blocks around it. */
function parseRules(source) {
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  let i = 0;

  function skipBlock() {
    let depth = 1;
    while (i < clean.length && depth > 0) {
      if (clean[i] === '{') depth += 1;
      else if (clean[i] === '}') depth -= 1;
      i += 1;
    }
  }

  function parseBlock(context) {
    let prelude = '';
    while (i < clean.length) {
      const ch = clean[i];
      if (ch === '{') {
        const head = prelude.trim();
        prelude = '';
        i += 1;
        if (head.startsWith('@media') || head.startsWith('@supports')) {
          parseBlock([...context, head]);
        } else if (head.startsWith('@')) {
          skipBlock();
        } else {
          const start = i;
          while (i < clean.length && clean[i] !== '}') i += 1;
          rules.push({ selector: head, body: clean.slice(start, i), context });
          i += 1;
        }
      } else if (ch === '}') {
        i += 1;
        if (context.length) return;
      } else {
        prelude += ch;
        i += 1;
      }
    }
  }

  parseBlock([]);
  return rules;
}

const rules = parseRules(css);

const decl = (body, property) => {
  const match = body.match(new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, 'i'));
  return match ? match[1].trim() : null;
};

const splitSelectors = (selector) => selector.split(',').map((part) => part.trim());
const hintRules = rules.filter((rule) => splitSelectors(rule.selector).some((s) => s.includes('is-hint-')));
const rulesFor = (selectorPart) =>
  hintRules.filter((rule) => splitSelectors(rule.selector).some((s) => s.includes(selectorPart)));

function rgb(hex) {
  assert.match(hex, /^#[0-9a-f]{6}$/i);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
function luminance(hex) {
  const linear = (v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = rgb(hex).map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('every hint selector in Pixel Quest is scoped to the pixel theme', () => {
  assert.ok(hintRules.length >= 8, `expected hint rules, found ${hintRules.length}`);
  for (const rule of hintRules) {
    for (const selector of splitSelectors(rule.selector)) {
      assert.ok(
        selector.startsWith(':root[data-theme="pixel"]'),
        `unscoped hint selector: ${selector}`,
      );
    }
  }
  assert.doesNotMatch(css, /@keyframes/, 'reuse the shared hint-pulse keyframes');
});

test('the hint accent is unique to hints and has a dark outline for every background', () => {
  const accent = '#c44dff';
  assert.match(css, new RegExp(accent));
  assert.ok(hintRules.some((rule) => rule.body.includes(accent)), 'hint rules use the accent');

  // No card face, card back or landscape uses this colour.
  for (const file of ['cards.js', 'landscape.svg', 'landscape-portrait.svg']) {
    const art = readFileSync(`${themeDir}/${file}`, 'utf8');
    assert.doesNotMatch(art, /#c44dff/i, `${file} must not already use the hint colour`);
  }

  for (const rule of rulesFor('is-hint-source').concat(rulesFor('is-hint-destination'))) {
    if (rule.body.includes('--pixel-hint:')) {
      assert.equal(decl(rule.body, '--pixel-hint'), accent);
      assert.equal(decl(rule.body, '--pixel-hint-band').includes('clamp('), true);
    }
  }

  const source = rulesFor('card.is-hint-source').find((rule) => decl(rule.body, 'box-shadow'));
  assert.ok(source, 'the source card has a frame box-shadow');
  assert.match(decl(source.body, 'box-shadow'), /var\(--pixel-deep\)/, 'dark outline');

  const band = hintRules.find((rule) => decl(rule.body, 'border')?.includes('var(--pixel-hint)'));
  assert.ok(band, 'the frame band is drawn with the accent');
  assert.ok(hintRules.some((rule) => decl(rule.body, 'inset')?.includes('pixel-hint-edge')));
});

test('a card mark stays above other cards but below flying cards', () => {
  const card = rulesFor('card.is-hint-source').find((rule) => decl(rule.body, 'z-index'));
  const piles = rulesFor('pile.is-hint-source').concat(rulesFor('pile.is-hint-destination'));
  const cardZ = Number(decl(card.body, 'z-index'));
  assert.ok(cardZ >= 5 && cardZ < 30, `source card z-index ${cardZ}`);
  for (const rule of piles) {
    const z = decl(rule.body, 'z-index');
    if (z !== null) assert.ok(Number(z) >= 5 && Number(z) < 30, `pile hint z-index ${z}`);
  }
});

test('source and destination are different marks and every pile mark targets its top card', () => {
  for (const file of ['hint-hand.svg', 'hint-arrow.svg']) {
    assert.ok(existsSync(`${themeDir}/${file}`), `${file} exists`);
  }
  const handRules = rules.filter((rule) => rule.body.includes('hint-hand.svg'));
  const arrowRules = rules.filter((rule) => rule.body.includes('hint-arrow.svg'));
  assert.ok(handRules.length >= 2, 'hand marks the card to move');
  assert.ok(arrowRules.length >= 2, 'arrow marks the destination');
  for (const rule of handRules) {
    for (const selector of splitSelectors(rule.selector)) {
      assert.match(selector, /is-hint-source|is-hint-destination/);
      assert.ok(selector.includes('is-hint-source'), `hand belongs to the source: ${selector}`);
    }
  }
  for (const rule of arrowRules) {
    for (const selector of splitSelectors(rule.selector)) {
      assert.ok(selector.includes('is-hint-destination'), `arrow belongs to the destination: ${selector}`);
    }
  }

  // A non-empty destination re-frames its top card, not the whole tall column.
  const suppressed = rules.find((rule) =>
    rule.selector.includes('.pile.is-hint-destination:not(:empty)::after') &&
    decl(rule.body, 'content') === 'none');
  assert.ok(suppressed, 'the full-column destination frame is removed');
  const topCard = hintRules.filter((rule) =>
    splitSelectors(rule.selector).some((s) => s.includes('.pile.is-hint-destination > .card:last-child')));
  assert.ok(topCard.some((rule) => decl(rule.body, 'box-shadow')), 'top card gets the frame');
  assert.ok(topCard.some((rule) => rule.body.includes('hint-arrow.svg')), 'top card gets the arrow');

  // An empty pile gets the frame and arrow on the slot itself.
  const empty = hintRules.filter((rule) =>
    splitSelectors(rule.selector).some((s) => s.includes('.pile.is-hint-destination:empty')));
  assert.ok(empty.some((rule) => decl(rule.body, 'box-shadow')), 'empty slot gets the frame');
  assert.ok(empty.some((rule) => rule.body.includes('hint-arrow.svg')), 'empty slot gets the arrow');
});

test('the pulse is gentle, never faint, and stands still under reduced motion', () => {
  const pulse = hintRules.find((rule) => decl(rule.body, 'animation')?.startsWith('hint-pulse'));
  assert.ok(pulse, 'hint marks use the shared hint-pulse animation');
  const animation = decl(pulse.body, 'animation');
  const duration = Number(animation.match(/([\d.]+)s/)[1]);
  assert.ok(duration >= 2, `pulse is slow (${duration}s)`);
  assert.match(animation, /steps\((\d+),\s*jump-none\)/);
  const steps = Number(animation.match(/steps\((\d+),/)[1]);
  assert.ok(steps >= 4, `pulse uses gentle steps (${steps})`);
  assert.match(animation, /alternate/);
  assert.equal(decl(pulse.body, 'animation-composition'), 'add');
  assert.equal(decl(pulse.body, 'opacity'), '.4');
  assert.ok(pulse.context.some((block) => block.startsWith('@supports (animation-composition: add)')));

  const reduced = rules.filter((rule) =>
    rule.context.some((block) => block.startsWith('@media (prefers-reduced-motion: reduce)')));
  const hintReduced = reduced.filter((rule) =>
    splitSelectors(rule.selector).some((s) => s.includes('is-hint-')));
  assert.ok(hintReduced.some((rule) => decl(rule.body, 'animation') === 'none'));
  assert.ok(hintReduced.some((rule) => decl(rule.body, 'opacity') === '1'));
});

test('the hint art is crisp, original pixel art with the two different badges', () => {
  const hand = readFileSync(`${themeDir}/hint-hand.svg`, 'utf8');
  const arrow = readFileSync(`${themeDir}/hint-arrow.svg`, 'utf8');
  for (const [name, svg] of [['hand', hand], ['arrow', arrow]]) {
    assert.match(svg, /viewBox="0 0 16 16"/, name);
    assert.match(svg, /shape-rendering="crispEdges"/, name);
    assert.match(svg, /#c44dff/i, `${name} uses the hint accent`);
    assert.match(svg, /#0d1630/i, `${name} uses the dark outline`);
    assert.doesNotMatch(svg, /href|<image|<script|<text|url\(/, name);
  }
  assert.notEqual(hand, arrow, 'source and destination use different badges');
  assert.match(hand, /#fff7d8/i, 'the hand has a light fill');
  assert.doesNotMatch(arrow, /#fff7d8/i, 'the arrow is not a copy of the hand');
});

test('a badge stays clear of the top-left rank and suit on the narrowest phone card', () => {
  const vars = hintRules.find((rule) => decl(rule.body, '--pixel-hint-badge'));
  assert.ok(vars, 'the badge size is a theme custom property');
  const badge = decl(vars.body, '--pixel-hint-badge');
  const min = Number(badge.match(/clamp\(([\d.]+)px/)[1]);
  assert.ok(min <= 16, `badge minimum ${min}px must fit beside a 38px card's rank/suit`);

  const badges = hintRules.filter((rule) => decl(rule.body, 'width') === 'var(--pixel-hint-badge)');
  assert.ok(badges.length >= 2, 'card badges are sized by the badge property');
  for (const rule of badges) {
    assert.equal(decl(rule.body, 'height'), 'var(--pixel-hint-badge)');
    assert.match(decl(rule.body, 'right'), /^calc\(var\(--pixel-hint-edge\) \+ 1px\)$/);
  }
});

test('the hint status line is readable, higher contrast and no taller than before', () => {
  const status = rules.find((rule) => rule.selector.trim() === ':root[data-theme="pixel"] .status:not(:empty)');
  assert.ok(status, 'pixel status rule exists');
  const body = status.body;
  const fontSize = Number(decl(body, 'font-size').replace('rem', '')) * 16;
  const lineHeight = Number(decl(body, 'line-height'));
  assert.ok(fontSize >= 14.4, `status text is at least .9rem (${fontSize}px)`);
  assert.ok(Number(decl(body, 'font-weight')) >= 800, 'status text is bolder');

  const padding = decl(body, 'padding').split(/\s+/).map((v) => parseFloat(v));
  const padY = padding.length === 1 ? padding[0] : padding.length <= 3 ? padding[0] : padding[0];
  const border = parseFloat(decl(body, 'border'));
  const oneLine = fontSize * lineHeight + padY * 2 + border * 2;
  const twoLines = oneLine + fontSize * lineHeight;
  assert.ok(oneLine <= 39.3, `one-line status height ${oneLine}px <= old 39.3px`);
  assert.ok(twoLines <= 58.6, `two-line status height ${twoLines}px <= old 58.6px`);

  const background = decl(body, 'background');
  const color = decl(body, 'color');
  assert.match(background, /^#[0-9a-f]{6}$/i);
  assert.match(color, /^#[0-9a-f]{6}$/i);
  assert.ok(contrast(color, background) >= 7, 'status text has high contrast');
});
