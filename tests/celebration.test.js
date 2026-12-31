import test from 'node:test';
import assert from 'node:assert/strict';
import { TIMING, startCelebration } from '../src/celebration/celebration.js';
import {
  STEP, SUIT_ORDER, adaptSpacing, advance, canvasScale, createRandom, createSimulation, extents,
  isFinished, launchOrder, resizeSimulation, stillLayout,
} from '../src/celebration/physics.js';

const deck = SUIT_ORDER.flatMap((suit) =>
  Array.from({ length: 13 }, (_, i) => ({ suit, rank: i + 1 })));
const origins = [0, 1, 2, 3].map((i) => ({ x: 400 + i * 90, y: 10, width: 80, height: 112 }));
const name = (card) => `${card.suit} ${card.rank}`;

// ---- Motion ----

const simulate = (options = {}) => createSimulation({
  cards: deck, origins, width: 800, height: 600, random: createRandom(1), ...options,
});

test('kings leave first, one from each pile, and the input is left alone', () => {
  const before = structuredClone(deck);
  assert.deepEqual(launchOrder(deck).slice(0, 5).map(name),
    ['clubs 13', 'diamonds 13', 'hearts 13', 'spades 13', 'clubs 12']);
  assert.deepEqual(deck, before);
});

for (const [width, height] of [[320, 480], [390, 844], [800, 600], [2560, 1300]]) {
  test(`at ${width}x${height} every card flies once, above the floor, and leaves in time`, () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const boxes = origins.map((o, i) => ({ ...o, x: (width / 5) * (i + 0.2), width: width / 6 }));
      const sim = simulate({ width, height, origins: boxes, random: createRandom(seed) });
      const seen = [];
      let seconds = 0;
      while (!isFinished(sim)) {
        for (const { body, y, angle, index } of advance(sim, 1 / 60, 8)) {
          if (index === 0) seen.push(name(body.card));
          assert.ok(y + extents(body.width, body.height, angle).y <= height + 1e-6);
        }
        seconds += 1 / 60;
        assert.ok(seconds < TIMING.longestRun / 1000, `seed ${seed} still running`);
      }
      assert.equal(seen.length, 52);
      assert.equal(new Set(seen).size, 52);
      assert.ok(seconds > 7);
    }
  });
}

test('each card starts at the box of its own suit', () => {
  const sim = simulate({ cards: SUIT_ORDER.map((suit) => ({ suit, rank: 13 })) });
  const first = advance(sim, 1, 8).filter((stamp) => stamp.index === 0);
  assert.deepEqual(first.map((s) => s.body.card.suit), SUIT_ORDER);
  // The first picture may be one tiny step into the flight.
  first.forEach((s, i) => assert.ok(Math.abs(s.x - (origins[i].x + 40)) < 800 * STEP));
});

test('every bounce turns a falling card back up, more slowly', () => {
  const sim = simulate();
  let bounces = 0;
  while (!isFinished(sim)) {
    const before = new Map(sim.active.map((body) => [body, body.vy]));
    advance(sim, STEP, 8);
    for (const body of sim.active) {
      const vy = before.get(body);
      if (!(vy > 0 && body.vy < 0)) continue;
      bounces += 1;
      const landing = vy + 3.4 * 600 * STEP * 1.01;
      assert.ok(-body.vy < landing * 0.87);
    }
  }
  assert.ok(bounces >= 52);
});

test('the flight does not depend on the frame rate', () => {
  const fly = (fps) => {
    const sim = simulate();
    const stamps = [];
    for (let i = 0; i < fps * 4; i += 1) stamps.push(...advance(sim, 1 / fps, 8));
    return stamps.map((s) => [s.body.id, s.index, s.x, s.y]);
  };
  const [slow, fast] = [fly(20), fly(120)];
  const shared = Math.min(slow.length, fast.length);
  assert.ok(shared > 500 && Math.abs(slow.length - fast.length) < 40);
  assert.deepEqual(slow.slice(0, shared), fast.slice(0, shared));
});

test('resizing keeps flying cards and the piles in proportion', () => {
  const sim = simulate();
  advance(sim, 1, 8);
  const { x, y } = sim.active[0];
  resizeSimulation(sim, 400, 300);
  assert.equal(sim.active[0].x, x / 2);
  assert.equal(sim.active[0].y, y / 2);
  assert.equal(sim.origins[0].x + 40, (origins[0].x + 40) / 2);
});

test('missing or empty origins still give a visible card', () => {
  for (const boxes of [undefined, [], [null], [{ x: 0, y: 0, width: 0, height: 0 }]]) {
    const [first] = advance(simulate({ origins: boxes }), STEP * 2, 8);
    assert.ok(first.body.width > 0 && first.body.height > 0 && Number.isFinite(first.x));
  }
});

test('the canvas is sharp but bounded', () => {
  assert.equal(canvasScale(390, 844, 3), 3);
  assert.equal(canvasScale(390, 844, 5), 3);
  assert.equal(canvasScale(1440, 900, 2), 2);
  assert.equal(canvasScale(800, 600, undefined), 1);
  const big = canvasScale(3840, 2160, 3);
  assert.ok(3840 * 2160 * big * big <= 8_300_001);
  assert.ok(Number.isFinite(canvasScale(0, 0, 2)));
});

test('slow frames thin the trail and quick ones restore it', () => {
  let factor = 1;
  for (let i = 0; i < 50; i += 1) factor = adaptSpacing(factor, 0.05);
  assert.equal(factor, 4);
  for (let i = 0; i < 200; i += 1) factor = adaptSpacing(factor, 0.016);
  assert.equal(factor, 1);
});

test('the still picture shows the top card of each suit, inside the canvas', () => {
  for (const [width, height] of [[320, 480], [800, 300], [1920, 1080]]) {
    const items = stillLayout({ cards: deck, origins, width, height });
    assert.deepEqual(items.map((item) => name(item.card)), SUIT_ORDER.map((s) => `${s} 13`));
    for (const item of items) {
      const reach = extents(item.width, item.height, item.angle);
      assert.ok(item.x - reach.x >= 0 && item.x + reach.x <= width);
      assert.ok(item.y - reach.y >= 0 && item.y + reach.y <= height);
    }
  }
});

// ---- On a pretend page ----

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
      get: (target, key) => target[key] ?? ((...args) => { calls.push([key, ...args]); }),
      set: (target, key, value) => { target[key] = value; return true; },
    });
    return {
      style: {}, width: 300, height: 150, calls, setAttribute() {}, getContext: () => ctx,
      remove() { container.children = container.children.filter((c) => c !== this); },
    };
  };
  const win = {
    devicePixelRatio: 2,
    addEventListener: (type, fn) => listeners.push({ type, fn }),
    removeEventListener: (type, fn) => {
      const i = listeners.findIndex((l) => l.type === type && l.fn === fn);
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
    /** Let time pass; frames can be withheld, as in a hidden tab. */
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
      listeners.filter((l) => l.type === type).forEach((l) => l.fn(event));
      return event;
    },
    resize(width, height) {
      container.clientWidth = width;
      container.clientHeight = height;
      observers.forEach((o) => o.fn());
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
    container: page.container, cards: deck, origins, onDone: () => { count.done += 1; }, ...options,
  });
  return { page, count, celebration };
}

function assertEndedOnce({ page, count, celebration }) {
  assert.equal(count.done, 1);
  page.assertClean();
  celebration.stop();
  page.send('pointerdown');
  page.send('click');
  page.send('keydown', { key: 'Escape' });
  page.pass(30_000);
  assert.equal(count.done, 1);
  page.assertClean();
}

test('it ends by itself', () => {
  const run = play();
  assert.equal(run.page.container.style.position, 'relative');
  run.page.pass(8000);
  assert.equal(run.count.done, 0);
  assert.ok(run.page.canvas().calls.some(([call]) => call === 'drawImage'));
  run.page.pass(7000);
  assertEndedOnce(run);
});

test('it ends in time on a very slow phone and in a hidden tab', () => {
  const slow = play();
  slow.page.pass(16_500, { frameMs: 250 });
  assertEndedOnce(slow);
  const hidden = play();
  hidden.page.pass(16_500, { withFrames: false });
  assertEndedOnce(hidden);
});

test('stop() ends it at once, even before the first frame', () => {
  for (const wait of [0, 500]) {
    const run = play();
    run.page.pass(wait);
    run.celebration.stop();
    assertEndedOnce(run);
  }
});

test('a click or tap ends it and does not reach the game', () => {
  const run = play();
  run.page.pass(500);
  const target = run.page.canvas();
  assert.equal(run.page.send('pointerdown', { target }).stopped, true);
  assert.equal(run.count.done, 0);
  assert.equal(run.page.send('click', { target }).stopped, true);
  assertEndedOnce(run);
});

test('a click outside the canvas ends it and is passed on', () => {
  const run = play();
  run.page.send('pointerdown');
  assert.equal(run.page.send('click').stopped, false);
  assertEndedOnce(run);
});

test('the click of the winning press does not end it', () => {
  const run = play();
  run.page.send('click');
  assert.equal(run.count.done, 0);
  run.celebration.stop();
});

test('Escape ends it, other keys do not', () => {
  const run = play();
  assert.equal(run.page.send('keydown', { key: 'a' }).stopped, false);
  assert.equal(run.count.done, 0);
  assert.equal(run.page.send('keydown', { key: 'Escape' }).stopped, true);
  assertEndedOnce(run);
});

test('reduced motion shows a still picture, then ends', () => {
  for (const run of [
    play({ reducedMotion: true }),
    play({}, { prefersReduced: true }),
  ]) {
    assert.equal(run.page.frames.size, 0);
    const { calls } = run.page.canvas();
    assert.ok(calls.length > 0);
    const painted = calls.length;
    run.page.pass(TIMING.still - 100);
    assert.equal(calls.length, painted);
    assert.equal(run.count.done, 0);
    run.page.pass(200);
    assertEndedOnce(run);
  }
  const chosen = play({ reducedMotion: false }, { prefersReduced: true });
  assert.equal(chosen.page.frames.size, 1);
  chosen.celebration.stop();
});

test('no cards: ends without a show, but not before returning', () => {
  const run = play({ cards: [] });
  assert.equal(run.count.done, 0);
  run.page.pass(20);
  assertEndedOnce(run);
});

test('resizing refits the canvas, also through nothing and back', () => {
  for (const reducedMotion of [false, true]) {
    const run = play({ reducedMotion });
    run.page.pass(1000);
    assert.equal(run.page.canvas().width, 1600);
    for (const [w, h] of [[400, 700], [0, 0], [500, 300]]) {
      run.page.resize(w, h);
      run.page.pass(100);
      assert.equal(run.page.canvas().width, Math.max(1, w * 2));
      assert.equal(run.page.canvas().height, Math.max(1, h * 2));
    }
    run.page.pass(16_000);
    assertEndedOnce(run);
  }
});

test('drawCard replaces the drawing, once per card', () => {
  const drawn = [];
  const run = play({ drawCard: (ctx, card, w, h) => drawn.push([name(card), w, h]) });
  run.page.pass(16_000);
  assert.equal(drawn.length, 52);
  assert.deepEqual(drawn[0], ['clubs 13', 80, 112]);
  assertEndedOnce(run);
});

test('a failing drawCard does not leave the game covered', () => {
  const run = play({ drawCard: () => { throw new Error('no art'); } });
  assert.throws(() => run.page.pass(100), /no art/);
  assertEndedOnce(run);
});

test('starting again on the same container ends the first one', () => {
  const run = play();
  let second = 0;
  const again = startCelebration({
    container: run.page.container, cards: deck, origins, onDone: () => { second += 1; },
  });
  assert.equal(run.count.done, 1);
  assert.equal(run.page.container.children.length, 1);
  assert.equal(second, 0);
  again.stop();
  assert.equal(second, 1);
  assertEndedOnce(run);
});
