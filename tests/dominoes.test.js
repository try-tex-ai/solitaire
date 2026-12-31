import test from 'node:test';
import assert from 'node:assert/strict';
import { startCelebration } from '../src/celebration/dominoes.js';
import {
  TIMING, createSimulation, layoutDominoes, orderCards, poseAt, posesAt, resizeSimulation,
  sparklesAt, stillLayout,
} from '../src/celebration/dominoes-physics.js';
import { SUIT_ORDER } from '../src/celebration/physics.js';

const deck = SUIT_ORDER.flatMap((suit) =>
  Array.from({ length: 13 }, (_, i) => ({ suit, rank: i + 1 })));
const name = (card) => `${card.suit} ${card.rank}`;

function originsFor(width) {
  const cardWidth = Math.min(80, Math.max(32, width * 0.12));
  const gap = Math.max(6, Math.min(28, width * 0.02));
  const total = 4 * cardWidth + 3 * gap;
  const start = width - total - Math.max(14, width * 0.04);
  return [0, 1, 2, 3].map((i) => ({
    x: start + i * (cardWidth + gap),
    y: 18,
    width: cardWidth,
    height: cardWidth * 1.4,
  }));
}

function corners(pose) {
  const cos = Math.cos(pose.rotation);
  const sin = Math.sin(pose.rotation);
  const hw = pose.width / 2;
  const hh = pose.height / 2;
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => ({
    x: pose.x + x * cos - y * sin,
    y: pose.y + x * sin + y * cos,
  }));
}

// ---- Motion ----

test('the line alternates suits from kings down to aces and does not touch the input', () => {
  const before = structuredClone(deck);
  const ordered = orderCards(deck);
  assert.deepEqual(ordered.slice(0, 4).map(name),
    ['clubs 13', 'diamonds 13', 'hearts 13', 'spades 13']);
  assert.deepEqual(ordered.slice(-4).map(name),
    ['clubs 1', 'diamonds 1', 'hearts 1', 'spades 1']);
  assert.equal(new Set(ordered.map(name)).size, 52);
  assert.deepEqual(deck, before);
});

for (const [width, height] of [[320, 568], [390, 844], [740, 360], [1440, 900], [1920, 1080], [2560, 1440]]) {
  test(`at ${width}x${height} the whole deck lines up, falls and stays on the table`, () => {
    const sim = createSimulation({ cards: deck, origins: originsFor(width), width, height });
    assert.equal(sim.count, 52);
    assert.equal(sim.items.length, 52);
    assert.equal(new Set(sim.items.map((item) => name(item.card))).size, 52);
    assert.ok(sim.spacing > sim.cardWidth * 0.5);
    assert.ok(Number.isFinite(sim.pathLength));
    assert.ok(sim.total >= 8 && sim.total <= 12, `show lasted ${sim.total}s`);
    assert.ok(sim.lineUpEnd < sim.fallStart - 0.5, 'no pause before the fall');
    assert.equal(sim.flourishStart, sim.fallEnd);
    assert.equal(sim.fadeStart, sim.flourishStart + sim.flourishDuration);
    assert.ok(sim.safety > sim.total);

    for (let time = 0; time <= sim.total; time += 0.1) {
      for (const pose of posesAt(sim, time)) {
        if (!pose.visible) continue;
        for (const point of corners(pose)) {
          assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
          assert.ok(point.x >= -0.1 && point.x <= width + 0.1,
            `${width}x${height} t=${time.toFixed(2)} card left the side at x=${point.x}`);
          assert.ok(point.y >= -0.1 && point.y <= height + 0.1,
            `${width}x${height} t=${time.toFixed(2)} card left top/bottom at y=${point.y}`);
        }
      }
    }

    const final = posesAt(sim, sim.total - 0.01);
    assert.equal(final.length, 52);
    for (const pose of final) {
      assert.equal(pose.phase, 'fallen');
      assert.equal(pose.width, sim.cardWidth);
      assert.equal(pose.faceWidth, sim.cardWidth);
      assert.equal(pose.height, sim.cardHeight);
    }
  });
}

test('cards hop, stand on edge, tip in a wave and land face up', () => {
  const sim = createSimulation({ cards: deck, origins: originsFor(1440), width: 1440, height: 900 });
  const first = sim.items[0];
  const last = sim.items[sim.items.length - 1];

  assert.equal(poseAt(sim, last, 0).visible, false);
  const hop = poseAt(sim, first, first.hopDelay + sim.hopDuration / 2);
  assert.equal(hop.phase, 'hop');
  assert.ok(hop.visible && Number.isFinite(hop.y));

  const standing = poseAt(sim, first, sim.lineUpEnd);
  assert.equal(standing.phase, 'standing');
  assert.ok(standing.faceWidth < sim.cardWidth * 0.6, 'standing card is not on edge');
  assert.ok(standing.height > sim.cardHeight * 1.15, 'standing card does not stand tall');
  assert.equal(poseAt(sim, first, (sim.lineUpEnd + sim.fallStart) / 2).phase, 'standing');

  const falling = poseAt(sim, first, first.fallTime + sim.fallDuration * 0.45);
  assert.equal(falling.phase, 'falling');
  assert.ok(falling.fallProgress > 0 && falling.fallProgress < 1);

  for (let i = 1; i < sim.items.length; i += 1) {
    assert.ok(sim.items[i].fallTime > sim.items[i - 1].fallTime);
  }
  const wave = sim.fallStart + 0.7;
  assert.equal(poseAt(sim, first, wave).phase, 'fallen');
  assert.equal(poseAt(sim, last, wave).phase, 'standing');

  const fallen = poseAt(sim, last, sim.fadeStart + 0.01);
  assert.equal(fallen.phase, 'fallen');
  assert.equal(fallen.width, sim.cardWidth);
  assert.equal(fallen.faceWidth, sim.cardWidth);
  assert.equal(fallen.height, sim.cardHeight);
});

test('the golden flourish follows the line, then ends before the fade', () => {
  const sim = createSimulation({ cards: deck, origins: originsFor(1440), width: 1440, height: 900 });
  assert.deepEqual(sparklesAt(sim, sim.flourishStart - 0.01), []);
  const sparks = sparklesAt(sim, sim.flourishStart + 0.32);
  assert.ok(sparks.length > 0);
  for (const spark of sparks) {
    assert.ok(Number.isFinite(spark.x) && Number.isFinite(spark.y));
    assert.ok(spark.size > 0 && spark.alpha > 0 && spark.alpha <= 1);
  }
  assert.deepEqual(sparklesAt(sim, sim.fadeStart + 0.2), []);

  const early = posesAt(sim, sim.flourishStart + 0.12).filter((pose) => pose.glow > 0.2);
  const late = posesAt(sim, sim.flourishStart + 0.42).filter((pose) => pose.glow > 0.2);
  assert.ok(early.length > 0 && late.length > 0);
  assert.ok(early.some((pose, i) => early[i].glow !== late[i]?.glow));
});

test('a resize rebuilds the line, keeps the clock and keeps every card visible', () => {
  const sim = createSimulation({ cards: deck, origins: originsFor(800), width: 800, height: 600 });
  const resized = resizeSimulation(sim, 390, 844);
  assert.equal(resized.width, 390);
  assert.equal(resized.height, 844);
  assert.equal(resized.items.length, 52);
  assert.equal(resized.total, sim.total);
  resized.items.forEach((item, i) => {
    assert.equal(item.hopDelay, sim.items[i].hopDelay);
    assert.equal(item.fallTime, sim.items[i].fallTime);
  });
  for (const pose of posesAt(resized, resized.total - 0.01)) {
    assert.equal(pose.phase, 'fallen');
    for (const point of corners(pose)) {
      assert.ok(point.x >= -0.1 && point.x <= 390.1);
      assert.ok(point.y >= -0.1 && point.y <= 844.1);
    }
  }
});

test('the still layout is calm, face up, and complete', () => {
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    const { sim, poses } = stillLayout({ cards: deck, origins: originsFor(width), width, height });
    assert.equal(poses.length, 52);
    assert.equal(sim.total >= 8 && sim.total <= 12, true);
    for (const pose of poses) {
      assert.equal(pose.phase, 'fallen');
      assert.equal(pose.width, sim.cardWidth);
      assert.equal(pose.height, sim.cardHeight);
      assert.equal(pose.glow, 0);
    }
  }
});

test('one card or no origins still gives a finite, visible show', () => {
  for (const [cards, origins] of [
    [[{ suit: 'hearts', rank: 1 }], undefined],
    [[{ suit: 'spades', rank: 13 }], []],
    [[{ suit: 'clubs', rank: 7 }], [{ x: 0, y: 0, width: 0, height: 0 }]],
  ]) {
    const sim = createSimulation({ cards, origins, width: 800, height: 600 });
    const midway = poseAt(sim, sim.items[0], sim.items[0].hopDelay + sim.hopDuration / 2);
    assert.ok(midway.visible);
    assert.ok(Number.isFinite(midway.x) && Number.isFinite(midway.y));
    assert.ok(midway.width > 0 && midway.height > 0);
    const final = poseAt(sim, sim.items[0], sim.total - 0.01);
    assert.equal(final.phase, 'fallen');
    assert.ok(final.x > 0 && final.x < 800 && final.y > 0 && final.y < 600);
  }
});

test('missing cards and a zero-size container are safe', () => {
  const sim = createSimulation({ cards: [], origins: [], width: 0, height: 0 });
  assert.equal(sim.count, 0);
  assert.deepEqual(posesAt(sim, 1), []);
  assert.doesNotThrow(() => layoutDominoes({ cards: [], origins: [], width: 0, height: 0 }));
});

// ---- On a pretend page ----

function pretendPage({
  prefersReduced = false, width = 800, height = 600, devicePixelRatio = 2,
} = {}) {
  let now = 1000;
  let nextId = 1;
  const listeners = [];
  const timers = new Map();
  const frames = new Map();
  const observers = new Set();
  const created = [];

  const makeCanvas = () => {
    const calls = [];
    const attrs = {};
    const ctx = new Proxy({}, {
      get: (target, key) => target[key] ?? ((...args) => { calls.push([key, ...args]); }),
      set: (target, key, value) => { target[key] = value; return true; },
    });
    const canvas = {
      style: {}, width: 300, height: 150, calls, attrs,
      setAttribute(key, value) { attrs[key] = value; },
      getContext: () => ctx,
      remove() { container.children = container.children.filter((child) => child !== canvas); },
    };
    created.push(canvas);
    return canvas;
  };

  const win = {
    devicePixelRatio,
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
    style: { position: '' }, clientWidth: width, clientHeight: height, children: [],
    append(child) { this.children.push(child); },
  };

  return {
    container,
    frames,
    timers,
    canvas: () => container.children[0],
    time: () => now,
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
    resize(newWidth, newHeight) {
      container.clientWidth = newWidth;
      container.clientHeight = newHeight;
      observers.forEach((o) => o.fn());
    },
    assertClean() {
      assert.equal(container.children.length, 0, 'canvas left');
      assert.equal(listeners.length, 0, 'listener left');
      assert.equal(timers.size, 0, 'timer left');
      assert.equal(frames.size, 0, 'frame left');
      assert.equal(observers.size, 0, 'observer left');
      assert.equal(container.style.position, '', 'position not restored');
      for (const canvas of created) assert.equal(canvas.width, 0, 'canvas memory not cleared');
    },
  };
}

function play(options = {}, pageOptions = {}) {
  const page = pretendPage(pageOptions);
  const count = { done: 0 };
  const celebration = startCelebration({
    container: page.container,
    cards: deck,
    origins: originsFor(page.container.clientWidth || 800),
    onDone: () => { count.done += 1; },
    ...options,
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

function playWithLeave(options = {}, pageOptions = {}) {
  const page = pretendPage(pageOptions);
  const startTime = page.time();
  const leaves = [];
  const count = { done: 0 };
  const celebration = startCelebration({
    container: page.container,
    cards: deck,
    origins: originsFor(page.container.clientWidth || 800),
    onCardLeave: (card) => { leaves.push({ card, at: page.time() }); },
    onDone: () => { count.done += 1; },
    ...options,
  });
  return { page, count, celebration, leaves, startTime };
}

const topDownRanks = [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

function assertTopDown(leaves) {
  for (const suit of SUIT_ORDER) {
    assert.deepEqual(
      leaves.filter((entry) => entry.card.suit === suit).map((entry) => entry.card.rank),
      topDownRanks,
      `${suit} did not leave from king to ace`,
    );
  }
}

test('onCardLeave reports every card once, top down, at its take-off', () => {
  const run = playWithLeave();
  run.page.pass(16);
  const frameOrigin = run.page.time();
  run.page.pass(4000);

  assert.equal(run.leaves.length, 52);
  assert.equal(new Set(run.leaves.map(({ card }) => name(card))).size, 52);
  assertTopDown(run.leaves);

  const sim = createSimulation({
    cards: deck, origins: originsFor(800), width: 800, height: 600,
  });
  const byName = new Map(sim.items.map((item) => [name(item.card), item]));
  for (const entry of run.leaves) {
    const item = byName.get(name(entry.card));
    const elapsed = entry.at === run.startTime ? 0 : (entry.at - frameOrigin) / 1000;
    assert.ok(elapsed + 1e-9 >= item.hopDelay,
      `${name(entry.card)} reported before its take-off`);
    if (elapsed > 0) {
      assert.ok(elapsed - 0.016 + 1e-9 < item.hopDelay,
        `${name(entry.card)} reported in a frame after its take-off`);
    }
    assert.equal(poseAt(sim, item, elapsed).visible, true);
    if (elapsed > 0) assert.equal(poseAt(sim, item, elapsed - 0.016).visible, false);
  }
  run.celebration.stop();
  assertEndedOnce(run);
});

test('a late frame reports every card due since the previous frame', () => {
  const run = playWithLeave();
  run.page.pass(16);
  run.page.pass(250, { frameMs: 250 });
  const frameAt = run.page.time();
  const sim = createSimulation({
    cards: deck, origins: originsFor(800), width: 800, height: 600,
  });
  const due = sim.items.filter((item) => item.hopDelay <= 0.25 + 1e-9);
  assert.equal(run.leaves.length, due.length);
  const late = run.leaves.filter((entry) => entry.at === frameAt);
  assert.ok(late.length > 1);
  assert.deepEqual(late.map(({ card }) => name(card)), due.slice(1).map((item) => name(item.card)));
  run.celebration.stop();
  assertEndedOnce(run);
});

test('reduced motion reports every card in the still picture on its first frame', () => {
  const run = playWithLeave({ reducedMotion: true });
  assert.equal(run.leaves.length, 52);
  assert.equal(new Set(run.leaves.map(({ card }) => name(card))).size, 52);
  assert.ok(run.leaves.every((entry) => entry.at === run.startTime));
  assertTopDown(run.leaves);
  run.page.pass(TIMING.still + 100);
  assert.equal(run.leaves.length, 52);
  assertEndedOnce(run);
});

test('stop() and onDone stop all later card reports', () => {
  const stopped = playWithLeave();
  stopped.page.pass(1000);
  const beforeStop = stopped.leaves.length;
  assert.ok(beforeStop > 0 && beforeStop < 52);
  stopped.celebration.stop();
  assertEndedOnce(stopped);
  assert.equal(stopped.leaves.length, beforeStop);

  const finished = playWithLeave();
  finished.page.pass(13_000);
  assert.equal(finished.count.done, 1);
  assert.equal(finished.leaves.length, 52);
  finished.page.pass(20_000);
  assert.equal(finished.leaves.length, 52);
  assertEndedOnce(finished);
});

test('stopping inside onCardLeave prevents any later reports', () => {
  const page = pretendPage();
  let stop = null;
  let done = 0;
  const calls = [];
  const handle = startCelebration({
    container: page.container,
    cards: deck,
    origins: originsFor(800),
    onCardLeave: (card) => {
      calls.push(card);
      stop?.stop();
    },
    onDone: () => { done += 1; },
  });
  stop = handle;
  page.pass(500);
  assert.equal(calls.length, 2);
  assert.equal(done, 1);
  page.pass(20_000);
  assert.equal(calls.length, 2);
  page.assertClean();
});

test('an error in onCardLeave does not break or freeze the show', () => {
  const page = pretendPage();
  let calls = 0;
  let done = 0;
  startCelebration({
    container: page.container,
    cards: deck,
    origins: originsFor(800),
    onCardLeave: () => {
      calls += 1;
      throw new Error('callback failed');
    },
    onDone: () => { done += 1; },
  });
  page.pass(13_000);
  assert.equal(calls, 52);
  assert.equal(done, 1);
  page.assertClean();
});

test('the canvas covers the table, is hidden from assistive tech and lasts 8 to 12 seconds', () => {
  const run = play();
  const canvas = run.page.canvas();
  assert.equal(canvas.attrs['aria-hidden'], 'true');
  assert.equal(canvas.style.position, 'absolute');
  assert.equal(canvas.style.zIndex, '1000');
  assert.equal(canvas.style.touchAction, 'none');
  assert.equal(run.page.container.style.position, 'relative');

  run.page.pass(8500);
  assert.equal(run.count.done, 0);
  assert.ok(canvas.calls.some(([call]) => call === 'drawImage'));
  run.page.pass(2600);
  assertEndedOnce(run);
});

test('it ends by itself on a very slow phone and in a hidden tab', () => {
  const slow = play();
  slow.page.pass(12_500, { frameMs: 250 });
  assertEndedOnce(slow);
  const hidden = play();
  hidden.page.pass(13_500, { withFrames: false });
  assertEndedOnce(hidden);
});

test('stop() ends it at once, even before the first frame, and calls onDone once', () => {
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

test('the click that won the game does not end the celebration', () => {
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

test('reduced motion shows a calm still picture, then ends', () => {
  for (const run of [
    play({ reducedMotion: true }),
    play({}, { prefersReduced: true }),
  ]) {
    assert.equal(run.page.frames.size, 0);
    const { calls } = run.page.canvas();
    assert.ok(calls.some(([call]) => call === 'drawImage'));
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
  assertEndedOnce(chosen);
});

test('no cards ends without a show, but not before returning', () => {
  const run = play({ cards: [] });
  assert.equal(run.count.done, 0);
  run.page.pass(20);
  assertEndedOnce(run);
});

test('resizing refits the canvas and redraws the still, even from nothing', () => {
  for (const reducedMotion of [false, true]) {
    const run = play({ reducedMotion });
    run.page.pass(1000);
    assert.equal(run.page.canvas().width, 1600);
    assert.equal(run.page.canvas().height, 1200);
    for (const [width, height] of [[400, 700], [0, 0], [500, 300]]) {
      run.page.resize(width, height);
      run.page.pass(100);
      assert.equal(run.page.canvas().width, Math.max(1, width * 2));
      assert.equal(run.page.canvas().height, Math.max(1, height * 2));
    }
    run.page.pass(13_000);
    assertEndedOnce(run);
  }

  const blank = play({ reducedMotion: true }, { width: 0, height: 0 });
  assert.equal(blank.page.canvas().calls.some(([call]) => call === 'drawImage'), false);
  blank.page.resize(800, 600);
  assert.ok(blank.page.canvas().calls.some(([call]) => call === 'drawImage'));
  blank.celebration.stop();
  assertEndedOnce(blank);
});

test('a high-density phone screen gets a sharp canvas', () => {
  const run = play({ reducedMotion: true }, { width: 390, height: 844, devicePixelRatio: 3 });
  assert.equal(run.page.canvas().width, 1170);
  assert.equal(run.page.canvas().height, 2532);
  run.celebration.stop();
  assertEndedOnce(run);
});

test('drawCard draws every card once, even across a resize', () => {
  const drawn = [];
  const run = play({
    drawCard: (ctx, card, width, height) => drawn.push([name(card), width, height]),
  });
  assert.equal(drawn.length, 52);
  assert.equal(new Set(drawn.map(([cardName]) => cardName)).size, 52);
  assert.deepEqual(drawn.slice(0, 4).map(([cardName]) => cardName),
    ['clubs 13', 'diamonds 13', 'hearts 13', 'spades 13']);
  for (const [, width, height] of drawn) {
    assert.ok(width > 0 && height > width);
  }
  run.page.pass(1000);
  run.page.resize(400, 700);
  run.page.pass(100);
  assert.equal(drawn.length, 52);
  run.page.pass(12_000);
  assertEndedOnce(run);
});

test('a failing drawCard cleans up and lets the error through', () => {
  const page = pretendPage();
  let done = 0;
  assert.throws(() => startCelebration({
    container: page.container,
    cards: deck,
    origins: originsFor(800),
    drawCard: () => { throw new Error('no art'); },
    onDone: () => { done += 1; },
  }), /no art/);
  assert.equal(done, 1);
  page.assertClean();
});

test('starting again on the same container ends the first one', () => {
  const run = play();
  let second = 0;
  const again = startCelebration({
    container: run.page.container,
    cards: deck,
    origins: originsFor(800),
    onDone: () => { second += 1; },
  });
  assert.equal(run.count.done, 1);
  assert.equal(run.page.container.children.length, 1);
  assert.equal(second, 0);
  again.stop();
  assert.equal(second, 1);
  assertEndedOnce({ ...run, celebration: run.celebration });
});
