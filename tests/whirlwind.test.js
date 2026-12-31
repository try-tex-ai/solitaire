import test from 'node:test';
import assert from 'node:assert/strict';
import { TIMING, startCelebration } from '../src/celebration/whirlwind.js';
import {
  SUIT_ORDER, createShow, resizeShow, sample, stillLayout, takeoffOrder,
} from '../src/celebration/whirlwind-physics.js';
import { extents } from '../src/celebration/physics.js';

const deck = SUIT_ORDER.flatMap((suit) =>
  Array.from({ length: 13 }, (_, i) => ({ suit, rank: i + 1 })));
const name = (card) => `${card.suit} ${card.rank}`;

function originsFor(width, height) {
  const gap = Math.max(3, Math.min(16, width * 0.012));
  const cardW = Math.min(200, Math.max(28, (width - 1 - 6 * gap) / 7), height * 0.15);
  const cardH = cardW * 1.4;
  const left = width - 4 * cardW - 5 * gap;
  return [0, 1, 2, 3].map((i) => ({
    x: left + i * (cardW + gap), y: height * 0.05, width: cardW, height: cardH,
  }));
}

const standardOrigins = originsFor(800, 600);
const make = (options = {}) => createShow({
  cards: deck, origins: standardOrigins, width: 800, height: 600, ...options,
});

function reach(item, angle = item.angle, width = item.width, height = item.height) {
  return extents(width, height, angle);
}

// ---- Motion ----

test('the show lasts between 8 and 12 seconds, with a still picture and a safety cap', () => {
  assert.ok(TIMING.total >= 8 && TIMING.total <= 12, `total ${TIMING.total}`);
  assert.ok(TIMING.safety > TIMING.total);
  assert.equal(TIMING.still, 5);
});

test('at time zero every card sits on its own foundation, face up and top card last', () => {
  const before = structuredClone(deck);
  const origins = structuredClone(standardOrigins);
  const show = make();
  assert.deepEqual(deck, before);
  assert.deepEqual(standardOrigins, origins);

  const items = sample(show, 0);
  assert.equal(items.length, 52);
  assert.equal(new Set(items.map((it) => name(it.card))).size, 52);
  const lastForPile = new Map();
  for (const item of items) {
    const pile = SUIT_ORDER.indexOf(item.card.suit);
    const origin = standardOrigins[pile];
    assert.ok(Math.abs(item.x - (origin.x + origin.width / 2)) < 1e-6);
    assert.ok(Math.abs(item.y - (origin.y + origin.height / 2)) < 1e-6);
    assert.ok(Math.abs(item.width - origin.width) < 1e-6);
    assert.ok(Math.abs(item.height - origin.height) < 1e-6);
    assert.equal(item.angle, 0);
    assert.equal(item.faceUp, true);
    assert.equal(item.alpha, 1);
    lastForPile.set(pile, item.card.rank);
  }
  // Cards are drawn in order, so the last one drawn on each pile is its king.
  for (const suit of SUIT_ORDER) assert.equal(lastForPile.get(SUIT_ORDER.indexOf(suit)), 13);
});

test('all 52 cards appear exactly once through the whole show', () => {
  const show = make();
  const times = [0, 0.2, 0.6, 1.1, 1.5, 2.4, 3.7, 4.8, 5.3, 6.2, 7.1, 7.9, 8.4, 9.0, 9.6];
  for (const width of [390, 800, 1920]) {
    const sized = make({ width, height: width === 390 ? 844 : width === 800 ? 600 : 1080 });
    for (const t of times) {
      const items = sample(sized, t);
      assert.equal(items.length, 52, `${width}px at ${t}s`);
      assert.equal(new Set(items.map((it) => name(it.card))).size, 52);
      for (const item of items) {
        assert.ok(Number.isFinite(item.x) && Number.isFinite(item.y));
        assert.ok(Number.isFinite(item.width) && item.width > 0);
        assert.ok(Number.isFinite(item.angle) && Number.isFinite(item.flip));
        assert.ok(item.alpha >= 0 && item.alpha <= 1);
      }
    }
    assert.deepEqual(sample(sized, TIMING.total), []);
    assert.deepEqual(sample(sized, TIMING.total + 1), []);
  }
});

test('the spiral turns, tightens and gives nearer cards more size and later paint order', () => {
  const show = make();
  const radius = (t) => {
    const items = sample(show, t);
    return items.reduce((sum, it) => sum + Math.hypot(it.x - 400, it.y - 300), 0) / items.length;
  };
  const early = radius(1.6);
  const mid = radius(3.2);
  const late = radius(4.6);
  assert.ok(early > mid && mid > late, `${early} > ${mid} > ${late}`);

  const items = sample(show, 3.2);
  const widths = items.map((it) => it.width);
  assert.ok(Math.max(...widths) > Math.min(...widths) * 1.6, 'depth size difference');
  // Far cards are painted first: depth and width do not decrease along the list.
  for (let i = 1; i < items.length; i += 1) {
    assert.ok(items[i].depth >= items[i - 1].depth - 1e-9);
    assert.ok(items[i].width >= items[i - 1].width - 1e-9);
    assert.ok(items[i].key >= items[i - 1].key - 1e-9);
  }
});

test('every card turns over to show backs and faces, then lands face up', () => {
  const show = make();
  const previous = new Map(sample(show, 0).map((it) => [name(it.card), it.faceUp]));
  const changes = new Map();
  let sawBacks = 0;
  let sawFaces = 0;
  for (let t = 0.04; t <= TIMING.ringEnd; t += 0.04) {
    const items = sample(show, t);
    const backs = items.filter((it) => !it.faceUp).length;
    if (backs > 0) sawBacks += 1;
    if (backs < 52) sawFaces += 1;
    for (const item of items) {
      const key = name(item.card);
      if (previous.get(key) !== item.faceUp) changes.set(key, (changes.get(key) ?? 0) + 1);
      previous.set(key, item.faceUp);
    }
  }
  assert.ok(sawBacks > 20 && sawFaces > 20);
  assert.equal(changes.size, 52);
  for (const [card, count] of changes) assert.ok(count >= 2, `${card} only turned ${count} times`);
  for (const item of sample(show, TIMING.ringEnd)) {
    assert.equal(item.faceUp, true);
    assert.ok(Math.cos(item.flip) > 0.999);
  }
});

test('the ring is large, even, complete, face up and inside the canvas at every size', () => {
  for (const [width, height] of [[320, 568], [390, 844], [740, 360], [1440, 900], [1920, 1080], [2560, 1440]]) {
    const origins = originsFor(width, height);
    const show = createShow({ cards: deck, origins, width, height });
    const ring = stillLayout(show);
    assert.equal(ring.length, 52);
    assert.equal(new Set(ring.map((it) => name(it.card))).size, 52);
    assert.ok(ring.every((it) => it.faceUp));
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const item of ring) {
      const r = reach(item);
      minX = Math.min(minX, item.x - r.x);
      maxX = Math.max(maxX, item.x + r.x);
      minY = Math.min(minY, item.y - r.y);
      maxY = Math.max(maxY, item.y + r.y);
      assert.ok(item.width >= origins[0].width * 0.6, `${width}x${height} ring card too small`);
      assert.ok(Math.abs(item.width / item.height - origins[0].width / origins[0].height) < 1e-6);
    }
    assert.ok(minX >= -0.01 && maxX <= width + 0.01, `${width}x${height} x ${minX}..${maxX}`);
    assert.ok(minY >= -0.01 && maxY <= height + 0.01, `${width}x${height} y ${minY}..${maxY}`);
    assert.ok(maxX - minX >= width * 0.7 || maxY - minY >= height * 0.7, `${width}x${height} ring too small`);

    const gaps = ring.map((item, i) => {
      const next = ring[(i + 1) % ring.length];
      return Math.hypot(next.x - item.x, next.y - item.y);
    });
    assert.ok(Math.max(...gaps) / Math.min(...gaps) < 1.15, `${width}x${height} uneven ring`);
  }
});

test('the ring holds still for a moment before the cards drift away and fade', () => {
  const show = make();
  const held = sample(show, TIMING.ringEnd);
  const later = sample(show, TIMING.holdEnd);
  const radius = (items) => items.reduce((s, it) => s + Math.hypot(it.x - 400, it.y - 300), 0) / items.length;
  assert.ok(Math.abs(radius(held) - radius(later)) < 1e-6);
  for (const item of later) {
    assert.equal(item.alpha, 1);
    assert.equal(item.faceUp, true);
    const twin = held.find((it) => it.index === item.index);
    assert.ok(Math.abs(item.x - twin.x) < 1e-6 && Math.abs(item.y - twin.y) < 1e-6);
  }
  const drifting = sample(show, (TIMING.holdEnd + TIMING.total) / 2);
  assert.ok(radius(drifting) > radius(later) + 10);
  assert.ok(drifting.some((it) => it.alpha < 0.95));
  const almostDone = sample(show, TIMING.total - 0.05);
  assert.ok(almostDone.every((it) => it.alpha < 0.08));
  assert.deepEqual(sample(show, TIMING.total), []);
});

test('the wind is repeatable and resizing keeps the piles and the ring in view', () => {
  const first = make();
  const second = make();
  for (const t of [0, 0.7, 2.2, 4.8, 5.8, 6.2, 8.6]) {
    assert.deepEqual(sample(first, t), sample(second, t));
  }

  const show = make();
  const before = structuredClone(show.origins);
  assert.equal(resizeShow(show, 400, 300), true);
  show.origins.forEach((box, i) => {
    assert.ok(Math.abs((box.x + box.width / 2) - (before[i].x + before[i].width / 2) / 2) < 1e-6);
    assert.ok(Math.abs((box.y + box.height / 2) - (before[i].y + before[i].height / 2) / 2) < 1e-6);
    assert.equal(box.width, before[i].width);
    assert.equal(box.height, before[i].height);
  });
  assert.equal(resizeShow(show, 0, 0), false);
  assert.equal(show.width, 400);
  assert.equal(sample(show, 6.5).length, 52);
  for (const item of stillLayout(show)) {
    const r = reach(item);
    assert.ok(item.x - r.x >= -0.01 && item.x + r.x <= 400.01);
    assert.ok(item.y - r.y >= -0.01 && item.y + r.y <= 300.01);
  }
});

test('missing or empty origins still lift four piles and keep the ring inside the canvas', () => {
  for (const origins of [undefined, [], [null], [{ x: 0, y: 0, width: 0, height: 0 }]]) {
    const show = createShow({ cards: deck, origins, width: 390, height: 844 });
    const items = sample(show, 0);
    assert.equal(items.length, 52);
    assert.ok(items.every((it) => it.width > 0 && Number.isFinite(it.x) && Number.isFinite(it.y)));
    for (const item of stillLayout(show)) {
      const r = reach(item);
      assert.ok(item.x - r.x >= -0.01 && item.x + r.x <= 390.01);
      assert.ok(item.y - r.y >= -0.01 && item.y + r.y <= 844.01);
    }
  }
});

test('take-off order runs each suit from king down to ace without changing the plan', () => {
  const show = make();
  const before = structuredClone(show);
  const order = takeoffOrder(show);
  assert.deepEqual(show, before);
  assert.equal(order.length, 52);
  for (const suit of SUIT_ORDER) {
    assert.deepEqual(
      order.filter((item) => item.card.suit === suit).map((item) => item.card.rank),
      [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
    );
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
    framesRun: 0,
    elapsed: 0,
    firstFrameAt: null,
    now: () => now,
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
        due.forEach((fn) => {
          this.framesRun += 1;
          this.firstFrameAt ??= now;
          this.elapsed = (now - this.firstFrameAt) / 1000;
          fn(now);
        });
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
    container: page.container,
    cards: deck,
    origins: standardOrigins,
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

function trackedPlay(options = {}, pageOptions = {}) {
  const page = pretendPage(pageOptions);
  const count = { done: 0 };
  const leaves = [];
  const drawnAt = new Map();
  let events = [];
  const celebration = startCelebration({
    container: page.container,
    cards: deck,
    origins: standardOrigins,
    onCardLeave: (card) => {
      leaves.push({
        ...card, key: name(card), frame: page.framesRun, elapsed: page.elapsed,
      });
      events.push(['leave', name(card)]);
    },
    drawCard: (ctx, card) => {
      drawnAt.set(name(card), page.framesRun);
      events.push(['draw', name(card)]);
    },
    onDone: () => { count.done += 1; },
    ...options,
  });
  return {
    page, count, celebration, leaves, drawnAt,
    events: () => events,
  };
}

test('it ends by itself after about ten seconds', () => {
  const run = play();
  assert.equal(run.page.container.style.position, 'relative');
  run.page.pass(7000);
  assert.equal(run.count.done, 0);
  const images = run.page.canvas().calls.filter(([call]) => call === 'drawImage').length;
  assert.ok(images > 52 * 10, `only ${images} card pictures drawn`);
  run.page.pass(3000);
  assertEndedOnce(run);
});

test('it ends in time on a very slow phone and in a hidden tab', () => {
  const slow = play();
  slow.page.pass(TIMING.safety * 1000 + 500, { frameMs: 300 });
  assertEndedOnce(slow);
  const hidden = play();
  hidden.page.pass(TIMING.safety * 1000 + 500, { withFrames: false });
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

test('reduced motion shows a calm still ring, then ends', () => {
  for (const run of [
    play({ reducedMotion: true }),
    play({}, { prefersReduced: true }),
  ]) {
    assert.equal(run.page.frames.size, 0);
    const { calls } = run.page.canvas();
    assert.equal(calls.filter(([call]) => call === 'drawImage').length, 52);
    const painted = calls.length;
    run.page.pass(TIMING.still * 1000 - 100);
    assert.equal(calls.length, painted);
    assert.equal(run.count.done, 0);
    run.page.pass(200);
    assertEndedOnce(run);
  }
  const chosen = play({ reducedMotion: false }, { prefersReduced: true });
  assert.equal(chosen.page.frames.size, 1);
  chosen.celebration.stop();
});

test('each card is reported once, top-down by suit, in its first moving frame', () => {
  const run = trackedPlay();
  assert.equal(run.leaves.length, 0);
  assert.equal(run.page.canvas().calls.filter(([call]) => call === 'drawImage').length, 0);

  run.page.pass(16);
  assert.equal(run.page.framesRun, 1);
  assert.equal(run.leaves.length, 0);

  while (run.leaves.length < 52) run.page.pass(16);
  assert.equal(run.leaves.length, 52);
  assert.equal(new Set(run.leaves.map((card) => card.key)).size, 52);
  assert.equal(run.drawnAt.size, 52);

  for (const suit of SUIT_ORDER) {
    assert.deepEqual(
      run.leaves.filter((card) => card.suit === suit).map((card) => card.rank),
      [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
      suit,
    );
  }

  const show = make();
  const delayByCard = new Map(show.items.map((item) => [name(item.card), item.delay]));
  for (const card of run.leaves) {
    assert.equal(run.drawnAt.get(card.key), card.frame, `${card.key} not drawn in its leave frame`);
    const delay = delayByCard.get(card.key);
    assert.ok(card.elapsed > delay, `${card.key} reported early at ${card.elapsed}s`);
    assert.ok(card.elapsed - 0.016 <= delay + 1e-9, `${card.key} reported late at ${card.elapsed}s`);
  }

  run.page.pass(TIMING.total * 1000 + 1000);
  assert.equal(run.leaves.length, 52);
  assertEndedOnce(run);
});

test('a late frame reports every card due since the last one in take-off order', () => {
  const run = trackedPlay();
  run.page.pass(16);
  assert.equal(run.leaves.length, 0);

  run.page.pass(250, { withFrames: false });
  run.page.pass(16);
  assert.equal(run.leaves.length, 20);
  assert.equal(run.drawnAt.size, 20);
  assert.ok(run.leaves.every((card) => card.frame === 2));
  for (const suit of SUIT_ORDER) {
    assert.deepEqual(
      run.leaves.filter((card) => card.suit === suit).map((card) => card.rank),
      [13, 12, 11, 10, 9],
    );
  }

  run.page.pass(500, { withFrames: false });
  run.page.pass(16);
  assert.equal(run.leaves.length, 52);
  assert.equal(run.drawnAt.size, 52);
  assert.equal(new Set(run.leaves.map((card) => card.key)).size, 52);
  for (const suit of SUIT_ORDER) {
    assert.deepEqual(
      run.leaves.filter((card) => card.suit === suit).map((card) => card.rank),
      [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
    );
  }
  run.celebration.stop();
});

test('stopping ends reporting, including when called from inside the callback', () => {
  const quiet = trackedPlay();
  quiet.page.pass(300);
  const beforeStop = quiet.leaves.length;
  assert.ok(beforeStop > 0 && beforeStop < 52);
  quiet.celebration.stop();
  quiet.page.pass(20_000);
  assert.equal(quiet.leaves.length, beforeStop);
  assertEndedOnce(quiet);

  const page = pretendPage();
  let done = 0;
  let leaves = 0;
  let celebration = null;
  celebration = startCelebration({
    container: page.container,
    cards: deck,
    origins: standardOrigins,
    onCardLeave: () => {
      leaves += 1;
      celebration.stop();
    },
    onDone: () => { done += 1; },
  });
  page.pass(16);
  page.pass(16);
  assert.equal(leaves, 1);
  assert.equal(done, 1);
  page.pass(20_000);
  assert.equal(leaves, 1);
  assert.equal(done, 1);
  page.assertClean();
  assertEndedOnce({ page, count: { done }, celebration });
});

test('reduced motion reports the whole still picture in its first frame', () => {
  for (const run of [
    trackedPlay({ reducedMotion: true }),
    trackedPlay({}, { prefersReduced: true }),
  ]) {
    assert.equal(run.page.framesRun, 0);
    assert.equal(run.leaves.length, 52);
    assert.equal(run.drawnAt.size, 52);
    assert.ok(run.leaves.every((card) => card.frame === 0));
    assert.ok(run.leaves.every((card) => run.drawnAt.get(card.key) === 0));
    const events = run.events();
    const lastLeave = events.map(([type]) => type).lastIndexOf('leave');
    const firstDraw = events.findIndex(([type]) => type === 'draw');
    assert.ok(lastLeave < firstDraw, 'a card was drawn before the piles reported it');
    for (const suit of SUIT_ORDER) {
      assert.deepEqual(
        run.leaves.filter((card) => card.suit === suit).map((card) => card.rank),
        [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
      );
    }
    run.page.pass(TIMING.still * 1000 + 100);
    assert.equal(run.leaves.length, 52);
    assertEndedOnce(run);
  }
});

test('an error thrown by onCardLeave does not break or freeze the show', () => {
  const page = pretendPage();
  let attempted = 0;
  let drawn = 0;
  let done = 0;
  const celebration = startCelebration({
    container: page.container,
    cards: deck,
    origins: standardOrigins,
    drawCard: () => { drawn += 1; },
    onCardLeave: () => {
      attempted += 1;
      throw new Error('listener failed');
    },
    onDone: () => { done += 1; },
  });
  page.pass(TIMING.total * 1000 + 1000);
  assert.equal(attempted, 52);
  assert.equal(drawn, 52);
  assertEndedOnce({ page, count: { done }, celebration });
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
    run.page.pass(TIMING.safety * 1000);
    assertEndedOnce(run);
  }
});

test('drawCard replaces the face art, once per card, and drawCardBack replaces the backs', () => {
  const drawn = [];
  const backs = [];
  const run = play({
    drawCard: (ctx, card, w, h) => drawn.push([name(card), w, h]),
    drawCardBack: (ctx, w, h) => backs.push([w, h]),
  });
  const canvas = run.page.canvas();
  run.page.pass(TIMING.total * 1000 + 500);
  assert.equal(drawn.length, 52);
  assert.equal(new Set(drawn.map(([key]) => key)).size, 52);
  assert.ok(drawn.every(([, w, h]) => w > 0 && h > 0 && Math.abs(h / w - 1.4) < 1e-6));
  assert.equal(backs.length, 1, 'the back sprite is drawn once and reused');
  assert.ok(backs[0][0] > 0 && backs[0][1] > 0);
  assert.ok(Math.abs(backs[0][1] / backs[0][0] - 1.4) < 1e-6);
  const images = canvas.calls.filter(([call]) => call === 'drawImage');
  assert.ok(images.length >= 52 * 20);
  assertEndedOnce(run);
});

test('without drawCardBack the backs are still drawn by code', () => {
  const run = play();
  const canvas = run.page.canvas();
  run.page.pass(TIMING.total * 1000 + 500);
  assert.ok(canvas.calls.some(([call]) => call === 'drawImage'));
  assertEndedOnce(run);
});

test('a failing drawCard does not leave the game covered', () => {
  const page = pretendPage();
  let done = 0;
  assert.throws(() => startCelebration({
    container: page.container,
    cards: deck,
    origins: standardOrigins,
    onDone: () => { done += 1; },
    drawCard: () => { throw new Error('no art'); },
  }), /no art/);
  assert.equal(done, 1);
  page.assertClean();
});

test('a failing drawCardBack does not leave the game covered', () => {
  const page = pretendPage();
  let done = 0;
  startCelebration({
    container: page.container,
    cards: deck,
    origins: standardOrigins,
    onDone: () => { done += 1; },
    drawCardBack: () => { throw new Error('no back art'); },
  });
  assert.throws(() => page.pass(3000), /no back art/);
  assert.equal(done, 1);
  page.assertClean();
});

test('starting again on the same container ends the first one', () => {
  const run = play();
  let second = 0;
  const again = startCelebration({
    container: run.page.container, cards: deck, origins: standardOrigins,
    onDone: () => { second += 1; },
  });
  assert.equal(run.count.done, 1);
  assert.equal(run.page.container.children.length, 1);
  assert.equal(second, 0);
  again.stop();
  assert.equal(second, 1);
  assertEndedOnce(run);
});
