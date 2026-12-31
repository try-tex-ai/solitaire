import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HINT_MS, installHistory } from '../js/history/index.js';
import { createStore } from '../js/store.js';
import { PILES } from '../js/rules/piles.js';
import { legalMoves } from '../js/rules/moves.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const historyCss = readFileSync(root + 'css/history.css', 'utf8');

function fakeClassList() {
  const names = new Set();
  return {
    add(...items) { items.forEach((item) => names.add(item)); },
    remove(...items) { items.forEach((item) => names.delete(item)); },
    contains(item) { return names.has(item); },
  };
}

function fakeElement(tag = 'div') {
  return {
    tagName: tag.toUpperCase(),
    children: [],
    classList: fakeClassList(),
    disabled: false,
    textContent: '',
    title: '',
    append(...children) { this.children.push(...children); },
    addEventListener() {},
    setAttribute() {},
  };
}

function fakeClock() {
  let now = 0;
  let nextId = 1;
  const timeouts = new Map();
  return {
    setTimeout(fn, ms) {
      const id = nextId++;
      timeouts.set(id, { fn, at: now + ms });
      return id;
    },
    clearTimeout(id) {
      timeouts.delete(id);
    },
    advance(ms) {
      now += ms;
      for (const [id, timer] of [...timeouts]) {
        if (timer.at <= now) {
          timeouts.delete(id);
          timer.fn();
        }
      }
    },
    pending: () => timeouts.size,
  };
}

function withFakePage(run) {
  const previous = {
    document: globalThis.document,
    window: globalThis.window,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
  };
  const clock = fakeClock();
  const cards = [];
  const piles = new Map(PILES.map((id) => {
    const pile = fakeElement();
    pile.children = [fakeElement(), fakeElement()];
    cards.push(...pile.children);
    return [id, pile];
  }));
  globalThis.document = { createElement: (tag) => fakeElement(tag) };
  globalThis.window = { addEventListener() {} };
  globalThis.setTimeout = clock.setTimeout;
  globalThis.clearTimeout = clock.clearTimeout;
  try {
    return run({ clock, cards, piles });
  } finally {
    if (previous.document === undefined) delete globalThis.document;
    else globalThis.document = previous.document;
    if (previous.window === undefined) delete globalThis.window;
    else globalThis.window = previous.window;
    globalThis.setTimeout = previous.setTimeout;
    globalThis.clearTimeout = previous.clearTimeout;
  }
}

test('Classic hint marks are scoped to Classic and distinguish source from destination', () => {
  assert.match(historyCss, /:root\[data-theme="classic"\] \.card\.is-hint-source\s*\{/);
  assert.match(historyCss, /:root\[data-theme="classic"\] \.pile\.is-hint-source::after\s*\{/);
  assert.match(historyCss, /:root\[data-theme="classic"\] \.pile\.is-hint-destination::after\s*\{/);
  assert.match(historyCss, /:root\[data-theme="classic"\] \.pile-tableau\.is-hint-destination::after\s*\{/);

  const source = historyCss.match(
    /:root\[data-theme="classic"\] \.pile\.is-hint-source::after\s*\{([^}]+)\}/,
  )?.[1] ?? '';
  const destination = historyCss.match(
    /:root\[data-theme="classic"\] \.pile\.is-hint-destination::after\s*\{([^}]+)\}/,
  )?.[1] ?? '';
  assert.match(source, /border:\s*3px solid var\(--highlight\)/);
  assert.match(destination, /border:\s*3px dashed rgb\(255 248 227/);
  assert.match(source, /box-shadow:/);
  assert.doesNotMatch(destination, /animation:\s*hint-pulse\s+900ms/);
});

test('the Classic destination frame follows the top card, not the whole column', () => {
  const rule = historyCss.match(
    /:root\[data-theme="classic"\] \.pile-tableau\.is-hint-destination::after\s*\{([^}]+)\}/,
  )?.[1] ?? '';
  assert.match(rule, /inset:\s*auto/);
  assert.match(
    rule,
    /top:\s*calc\(var\(--down\) \* var\(--step-down\) \+ var\(--up\) \* var\(--step-up\) - 5px\)/,
  );
  assert.match(rule, /width:\s*calc\(var\(--card-w\) \+ 10px\)/);
  assert.match(rule, /height:\s*calc\(var\(--card-h\) \+ 10px\)/);
});

test('Classic hint motion is gentle and stops under reduced motion', () => {
  assert.match(historyCss, /animation:\s*classic-hint-pulse 1800ms ease-in-out infinite alternate/);
  assert.match(historyCss, /@keyframes classic-hint-pulse/);
  assert.match(
    historyCss,
    /@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?:root\[data-theme="classic"\] \.pile\.is-hint-destination::after[\s\S]*?animation:\s*none/,
  );
});

test('the Classic status band is styled without changing its text metrics', () => {
  const rule = historyCss.match(
    /:root\[data-theme="classic"\] \.status:not\(:empty\)\s*\{([^}]+)\}/,
  )?.[1] ?? '';
  assert.match(rule, /color:\s*#fff8e6/);
  assert.match(rule, /background:/);
  assert.doesNotMatch(rule, /(?:font-size|font-weight|line-height|padding|margin|min-height|border)\s*:/);
});

test('a hint stays for five seconds, then clears; making a move clears it at once', () => {
  assert.equal(HINT_MS, 5000);
  withFakePage(({ clock, cards, piles }) => {
    const store = createStore();
    const game = {
      store,
      slots: { history: fakeElement() },
      announce() {},
      renderer: { pileElement: (id) => piles.get(id) },
    };
    const history = installHistory(game);
    store.newGame({ seed: 1, drawCount: 1 });

    const marked = () => [...cards, ...piles.values()].filter(
      (el) => el.classList.contains('is-hint-source') || el.classList.contains('is-hint-destination'),
    ).length;

    assert.ok(history.hint());
    assert.ok(marked() > 0, 'a shown hint marks the board');
    clock.advance(HINT_MS - 1);
    assert.ok(marked() > 0, 'the hint is still there just before five seconds');
    clock.advance(1);
    assert.equal(marked(), 0, 'the hint clears after five seconds');

    assert.ok(history.hint());
    assert.ok(marked() > 0);
    clock.advance(500);
    const move = legalMoves(store.getState())[0];
    assert.ok(move);
    assert.equal(store.dispatch(move).ok, true);
    assert.equal(marked(), 0, 'a move clears the hint immediately');
    assert.equal(clock.pending(), 0, 'the cleared hint leaves no timer behind');
  });
});
