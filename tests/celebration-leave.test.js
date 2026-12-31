import test from 'node:test';
import assert from 'node:assert/strict';
import { TIMING, startCelebration } from '../src/celebration/celebration.js';
import { SUIT_ORDER } from '../src/celebration/physics.js';

const deck = SUIT_ORDER.flatMap((suit) =>
  Array.from({ length: 13 }, (_, i) => ({ suit, rank: i + 1 })));
const origins = [0, 1, 2, 3].map((i) => ({ x: 400 + i * 90, y: 10, width: 80, height: 112 }));
const key = (card) => `${card.suit}-${card.rank}`;

function pretendPage({ prefersReduced = false } = {}) {
  let now = 1000;
  let nextId = 1;
  const listeners = [];
  const timers = new Map();
  const frames = new Map();
  const observers = new Set();
  const makeCanvas = () => {
    const calls = [];
    const ctx = new Proxy({}, {
      get: (target, name) => target[name] ?? ((...args) => { calls.push([name, ...args]); }),
      set: (target, name, value) => { target[name] = value; return true; },
    });
    return {
      style: {}, width: 300, height: 150, calls, setAttribute() {}, getContext: () => ctx,
      remove() { container.children = container.children.filter((child) => child !== this); },
    };
  };
  const win = {
    devicePixelRatio: 2,
    addEventListener: (type, fn) => listeners.push({ type, fn }),
    removeEventListener: (type, fn) => {
      const i = listeners.findIndex((item) => item.type === type && item.fn === fn);
      if (i >= 0) listeners.splice(i, 1);
    },
    setTimeout: (fn, ms) => { timers.set(nextId, { fn, at: now + ms }); return nextId++; },
    clearTimeout: (id) => timers.delete(id),
    requestAnimationFrame: (fn) => { frames.set(nextId, fn); return nextId++; },
    cancelAnimationFrame: (id) => frames.delete(id),
    getComputedStyle: (el) => ({ position: el.style.position || 'static' }),
    matchMedia: () => ({ matches: prefersReduced }),
    ResizeObserver: class {
      constructor(fn) { this.fn = fn; }
      observe() { observers.add(this); }
      disconnect() { observers.delete(this); }
    },
  };
  const container = {
    ownerDocument: { defaultView: win, createElement: makeCanvas },
    style: { position: '' }, clientWidth: 800, clientHeight: 600, children: [],
    append(child) { this.children.push(child); },
  };
  return {
    container,
    frames,
    timers,
    canvas: () => container.children[0],
    pass(ms, { frameMs = 16, withFrames = true } = {}) {
      const end = now + ms;
      while (now < end) {
        now += frameMs;
        for (const [id, timer] of [...timers]) {
          if (timer.at <= now && timers.delete(id)) timer.fn();
        }
        if (!withFrames) continue;
        const due = [...frames.values()];
        frames.clear();
        due.forEach((fn) => fn(now));
      }
    },
    send(type, details = {}) {
      const event = {
        target: container, stopped: false, prevented: false, ...details,
        stopPropagation() { this.stopped = true; },
        preventDefault() { this.prevented = true; },
      };
      listeners.filter((listener) => listener.type === type).forEach((listener) => listener.fn(event));
      return event;
    },
    resize(width, height) {
      container.clientWidth = width;
      container.clientHeight = height;
      observers.forEach((observer) => observer.fn());
    },
    assertClean() {
      assert.equal(container.children.length, 0, 'canvas left');
      assert.equal(listeners.length, 0, 'listener left');
      assert.equal(timers.size, 0, 'timer left');
      assert.equal(frames.size, 0, 'frame left');
      assert.equal(observers.size, 0, 'observer left');
      assert.equal(container.style.position, '', 'position not restored');
    },
  };
}

function play(options = {}, pageOptions = {}) {
  const page = pretendPage(pageOptions);
  const count = { done: 0 };
  const celebration = startCelebration({
    container: page.container,
    cards: deck,
    origins,
    onDone: () => { count.done += 1; },
    ...options,
  });
  return { page, count, celebration };
}

test('Classic cascade reports every card once, top down by suit, before drawing it', () => {
  const left = [];
  const drawn = [];
  const log = [];
  const run = play({
    onCardLeave: (card) => {
      assert.deepEqual(Object.keys(card).sort(), ['rank', 'suit']);
      left.push(key(card));
      log.push(`leave:${key(card)}`);
    },
    drawCard: (ctx, card) => {
      drawn.push(key(card));
      log.push(`draw:${key(card)}`);
    },
  });
  assert.equal(left.length, 0, 'nothing is reported before the first frame');
  run.page.pass(15_000);
  assert.equal(run.count.done, 1);
  run.page.assertClean();
  assert.equal(left.length, 52);
  assert.equal(new Set(left).size, 52);
  assert.equal(drawn.length, 52);
  for (const suit of SUIT_ORDER) {
    assert.deepEqual(
      left.filter((id) => id.startsWith(`${suit}-`)).map((id) => Number(id.split('-')[1])),
      [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
    );
  }
  for (const id of new Set(drawn)) {
    assert.ok(log.indexOf(`leave:${id}`) >= 0, `${id} was drawn before being reported`);
    assert.ok(log.indexOf(`leave:${id}`) < log.indexOf(`draw:${id}`), `${id} drew before leaving`);
  }
});

test('Classic cascade handles slow frames without losing or repeating a card', () => {
  const left = [];
  const drawn = [];
  const run = play({
    onCardLeave: (card) => left.push(key(card)),
    drawCard: (ctx, card) => drawn.push(key(card)),
  });
  run.page.pass(15_000, { frameMs: 50 });
  assert.equal(run.count.done, 1);
  assert.equal(left.length, 52);
  assert.equal(new Set(left).size, 52);
  assert.equal(new Set(drawn).size, 52);
  run.page.assertClean();
});

test('reduced motion reports every card in the still picture in its first frame only', () => {
  const left = [];
  const run = play({
    reducedMotion: true,
    onCardLeave: (card) => left.push(key(card)),
  });
  assert.equal(run.page.frames.size, 0);
  assert.deepEqual(left, SUIT_ORDER.map((suit) => `${suit}-13`));
  run.page.pass(TIMING.still - 100);
  assert.equal(left.length, 4);
  run.page.pass(200);
  assert.equal(run.count.done, 1);
  assert.equal(left.length, 4, 'the still picture is redrawn without reporting again');
  run.page.assertClean();
});

test('reduced motion reports only the cards the still picture shows', () => {
  const left = [];
  const cards = [
    { suit: 'clubs', rank: 1 },
    { suit: 'clubs', rank: 2 },
    { suit: 'hearts', rank: 1 },
    { suit: 'spades', rank: 7 },
  ];
  const run = play({
    cards,
    reducedMotion: true,
    onCardLeave: (card) => left.push(key(card)),
  });
  assert.deepEqual(left, ['clubs-2', 'hearts-1', 'spades-7']);
  run.page.pass(TIMING.still + 100);
  assert.equal(run.count.done, 1);
  assert.deepEqual(left, ['clubs-2', 'hearts-1', 'spades-7']);
  run.page.assertClean();
});

test('an error thrown by onCardLeave does not break the show', () => {
  for (const reducedMotion of [false, true]) {
    let calls = 0;
    const run = play({
      reducedMotion,
      onCardLeave: () => {
        calls += 1;
        throw new Error('the caller failed');
      },
    });
    run.page.pass(reducedMotion ? TIMING.still + 200 : 15_000);
    assert.equal(run.count.done, 1);
    assert.equal(calls, reducedMotion ? 4 : 52);
    run.page.assertClean();
  }
});

test('onCardLeave is never called after stop() or onDone', () => {
  let calls = 0;
  const early = play({ onCardLeave: () => { calls += 1; } });
  early.celebration.stop();
  assert.equal(calls, 0);
  assert.equal(early.count.done, 1);
  early.page.pass(30_000);
  assert.equal(calls, 0);
  early.page.assertClean();

  calls = 0;
  const later = play({ onCardLeave: () => { calls += 1; } });
  later.page.pass(1000);
  const beforeStop = calls;
  assert.ok(beforeStop > 0 && beforeStop < 52);
  later.celebration.stop();
  later.page.pass(30_000);
  assert.equal(later.count.done, 1);
  assert.equal(calls, beforeStop);
  later.page.assertClean();
});

test('stopping from inside onCardLeave ends the show and stops reporting', () => {
  let calls = 0;
  let run = null;
  const page = pretendPage();
  const count = { done: 0 };
  const celebration = startCelebration({
    container: page.container,
    cards: deck,
    origins,
    onDone: () => { count.done += 1; },
    onCardLeave: () => {
      calls += 1;
      run.celebration.stop();
    },
  });
  run = { page, count, celebration };
  run.page.pass(100);
  assert.equal(calls, 1);
  assert.equal(count.done, 1);
  run.page.assertClean();
});

test('a hidden tab with no frames ends without reporting cards it never drew', () => {
  const left = [];
  const run = play({ onCardLeave: (card) => left.push(key(card)) });
  run.page.pass(17_000, { withFrames: false });
  assert.equal(run.count.done, 1);
  assert.equal(left.length, 0);
  run.page.assertClean();
});
