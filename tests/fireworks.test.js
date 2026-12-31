import test from 'node:test';
import assert from 'node:assert/strict';
import { TIMING, startCelebration } from '../src/celebration/fireworks.js';
import {
  BURST_PALETTE, STEP, SUIT_ORDER, adaptDetail, advanceFireworks,
  createFireworksSimulation, isFinished, resizeFireworksSimulation, rocketPoint,
} from '../src/celebration/fireworks-physics.js';
import { createRandom, launchOrder } from '../src/celebration/physics.js';

const deck = SUIT_ORDER.flatMap((suit) =>
  Array.from({ length: 13 }, (_, i) => ({ suit, rank: i + 1 })));
const origins = [0, 1, 2, 3].map((i) => ({ x: 400 + i * 90, y: 10, width: 80, height: 112 }));
const name = (card) => `${card.suit} ${card.rank}`;
const sizes = [[390, 844], [1440, 900], [1920, 1080], [2560, 1440]];

// ---- Motion ----

function simulate(options = {}) {
  return createFireworksSimulation({
    cards: deck, origins, width: 1440, height: 900, random: createRandom(1), ...options,
  });
}

test('a full deck runs every card and a twelve-shell finale in under twelve seconds', () => {
  let seconds = 0;
  const sim = simulate();
  const bursts = [];
  while (!isFinished(sim) && seconds < 20) {
    bursts.push(...advanceFireworks(sim, 1 / 60));
    seconds += 1 / 60;
  }
  assert.equal(bursts.length, 64);
  assert.equal(bursts.filter((b) => b.card).length, 52);
  assert.equal(bursts.filter((b) => b.kind === 'finale').length, 12);
  assert.equal(new Set(bursts.filter((b) => b.card).map((b) => name(b.card))).size, 52);
  assert.ok(seconds > 8, `too quick: ${seconds}`);
  assert.ok(seconds < 11, `too long: ${seconds}`);
  assert.ok(seconds < TIMING.longestRun / 1000);
});

for (const [width, height] of sizes) {
  test(`at ${width}x${height} every burst happens on the table and every card flies once`, () => {
    const boxes = origins.map((o, i) => ({
      ...o, x: width * 0.5 + i * width * 0.075, y: height * 0.025,
      width: Math.min(120, width * 0.075), height: Math.min(168, width * 0.105),
    }));
    for (let seed = 1; seed <= 8; seed += 1) {
      const sim = simulate({ width, height, origins: boxes, random: createRandom(seed) });
      const seen = new Set();
      const finale = [];
      while (!isFinished(sim)) {
        for (const burst of advanceFireworks(sim, 1 / 60)) {
          assert.ok(Number.isFinite(burst.x) && burst.x >= 0 && burst.x <= width, `x ${burst.x}`);
          assert.ok(Number.isFinite(burst.y) && burst.y >= 0 && burst.y <= height, `y ${burst.y}`);
          if (burst.card) {
            assert.ok(!seen.has(name(burst.card)), `duplicate ${name(burst.card)}`);
            seen.add(name(burst.card));
          } else {
            finale.push(burst);
          }
        }
      }
      assert.equal(seen.size, 52);
      assert.equal(finale.length, 12);
      assert.ok(finale.every((b) => b.kind === 'finale'));
    }
  });
}

test('kings leave first, one card for each suit, and each card starts at its own foundation', () => {
  const kings = SUIT_ORDER.map((suit) => ({ suit, rank: 13 }));
  const sim = createFireworksSimulation({
    cards: kings, origins, width: 1440, height: 900, random: createRandom(1),
  });
  advanceFireworks(sim, 0.35);
  const cardRockets = sim.rockets.filter((r) => r.card);
  assert.deepEqual(cardRockets.map((r) => r.card.suit), SUIT_ORDER);
  cardRockets.forEach((rocket, i) => {
    const point = rocketPoint(rocket, 0);
    assert.ok(Math.abs(point.x - (origins[i].x + 40)) < 1e-6);
    assert.ok(Math.abs(point.y - (origins[i].y + 56)) < 1e-6);
  });
});

test('a rocket arcs above its straight line and stays on the canvas', () => {
  for (const [width, height] of sizes) {
    const boxes = origins.map((o, i) => ({
      ...o, x: width * 0.5 + i * width * 0.075, y: height * 0.025,
      width: Math.min(120, width * 0.075), height: Math.min(168, width * 0.105),
    }));
    const sim = simulate({ width, height, origins: boxes, random: createRandom(4) });
    advanceFireworks(sim, 0.08);
    const rocket = sim.rockets[0];
    assert.ok(rocket);
    const start = rocketPoint(rocket, 0);
    const end = rocketPoint(rocket, 1);
    const middle = rocketPoint(rocket, 0.5);
    const straightY = (start.y + end.y) / 2;
    assert.ok(middle.y < straightY, 'no arc');
    for (let i = 0; i <= 100; i += 1) {
      const point = rocketPoint(rocket, i / 100);
      assert.ok(point.x >= 0 && point.x <= width, `x ${point.x} at ${width}`);
      assert.ok(point.y >= 0 && point.y <= height, `y ${point.y} at ${height}`);
    }
  }
});

test('each burst scatters all four suits in reds, golds and creams', () => {
  const sim = simulate();
  let events = [];
  while (events.length === 0) advanceFireworks(sim, 1 / 60).forEach((b) => events.push(b));
  const first = events[0];
  const fresh = sim.particles.slice(-first.particles);
  assert.deepEqual(new Set(fresh.map((p) => p.suit)), new Set(SUIT_ORDER));
  assert.deepEqual(new Set(fresh.map((p) => p.colourFamily)), new Set(['red', 'gold', 'cream']));
  for (const particle of fresh) {
    assert.ok(Number.isFinite(particle.x) && Number.isFinite(particle.y));
    assert.ok(Number.isFinite(particle.vx) && Number.isFinite(particle.vy));
    assert.ok(particle.size > 0 && particle.life > 1);
    assert.ok(BURST_PALETTE.some((family) => family.colours.includes(particle.colour)));
  }
});

test('the finale shells are larger and denser than the card shells', () => {
  const sim = simulate();
  let largestCard = 0;
  let largestFinale = 0;
  while (!isFinished(sim)) {
    for (const burst of advanceFireworks(sim, 1 / 60)) {
      if (burst.card) largestCard = Math.max(largestCard, burst.particles);
      else largestFinale = Math.max(largestFinale, burst.particles);
    }
  }
  assert.ok(largestCard > 0);
  assert.ok(largestFinale > largestCard * 2);
});

test('the flight and bursts do not depend on the frame rate', () => {
  const run = (fps, seconds) => {
    const sim = createFireworksSimulation({
      cards: deck, origins, width: 1920, height: 1080, random: createRandom(7),
    });
    const seen = [];
    for (let i = 0; i < Math.round(seconds * fps); i += 1) {
      for (const burst of advanceFireworks(sim, 1 / fps)) {
        seen.push({ id: burst.id, time: burst.time, x: burst.x, y: burst.y });
      }
    }
    return seen;
  };
  const slow = run(20, 5);
  const fast = run(120, 5);
  const count = Math.min(slow.length, fast.length);
  assert.ok(count > 30);
  for (let i = 0; i < count; i += 1) {
    assert.equal(slow[i].id, fast[i].id);
    assert.ok(Math.abs(slow[i].time - fast[i].time) <= STEP * 1.01);
    assert.ok(Math.abs(slow[i].x - fast[i].x) < 1e-6);
    assert.ok(Math.abs(slow[i].y - fast[i].y) < 1e-6);
  }
});

test('resizing keeps origins, flying pieces and flashes in proportion', () => {
  const sim = simulate({ width: 800, height: 600 });
  advanceFireworks(sim, 2);
  const rocket = sim.rockets[0];
  const particle = sim.particles[0];
  const flash = sim.flashes[0];
  assert.ok(rocket && particle && flash);
  const before = {
    rocket: { ...rocket }, particle: { ...particle }, flash: { ...flash },
  };
  resizeFireworksSimulation(sim, 400, 300);
  assert.equal(sim.width, 400);
  assert.equal(sim.height, 300);
  assert.ok(Math.abs((sim.origins[0].x + 40) - (origins[0].x + 40) / 2) < 1e-6);
  assert.equal(sim.origins[0].y, origins[0].y);
  assert.equal(rocket.startX, before.rocket.startX / 2);
  assert.equal(rocket.targetX, before.rocket.targetX / 2);
  assert.equal(rocket.startY, before.rocket.startY / 2);
  assert.equal(rocket.targetY, before.rocket.targetY / 2);
  assert.equal(rocket.arc, before.rocket.arc / 2);
  assert.equal(particle.x, before.particle.x / 2);
  assert.equal(particle.y, before.particle.y / 2);
  assert.equal(particle.vx, before.particle.vx / 2);
  assert.equal(particle.vy, before.particle.vy / 2);
  assert.equal(flash.x, before.flash.x / 2);
  assert.equal(flash.y, before.flash.y / 2);
  assert.equal(flash.reach, before.flash.reach / 2);
});

test('missing origins still give four visible launch pads inside the canvas', () => {
  for (const boxes of [undefined, [], [null]]) {
    const sim = simulate({ origins: boxes, width: 390, height: 844 });
    assert.equal(sim.origins.length, 4);
    for (const box of sim.origins) {
      assert.ok(box.width > 0 && box.height > 0);
      assert.ok(box.x >= 0 && box.x + box.width <= 390);
      assert.ok(box.y >= 0 && box.y + box.height <= 844);
    }
    const events = advanceFireworks(sim, 1.2);
    assert.ok(events.length > 0);
    for (const burst of events) {
      assert.ok(burst.x >= 0 && burst.x <= 390);
      assert.ok(burst.y >= 0 && burst.y <= 844);
    }
  }
  const growing = simulate({ origins: [], width: 0, height: 0 });
  resizeFireworksSimulation(growing, 800, 600);
  assert.equal(growing.origins.length, 4);
  for (const box of growing.origins) {
    assert.ok(box.x >= 0 && box.x + box.width <= 800);
    assert.ok(box.y >= 0 && box.y + box.height <= 600);
  }
});

test('adaptive detail thins particles on slow frames and comes back', () => {
  let detail = 1;
  for (let i = 0; i < 10; i += 1) detail = adaptDetail(detail, 0.05);
  assert.ok(detail < 0.7);
  assert.ok(detail >= 0.55);
  for (let i = 0; i < 50; i += 1) detail = adaptDetail(detail, 0.016);
  assert.equal(detail, 1);
});

test('departures are recorded when a rocket takes off, once and in launch order', () => {
  const sim = simulate();
  assert.equal(sim.departures.length, 0, 'reported before the show starts');
  const departed = [];
  while (departed.length < 52 && !isFinished(sim)) {
    const before = new Set(sim.rockets.map((rocket) => rocket.id));
    advanceFireworks(sim, 1 / 60);
    const fresh = sim.rockets.filter((rocket) => !before.has(rocket.id));
    const now = sim.departures.splice(0);
    assert.deepEqual(now.map(name), fresh.filter((r) => r.card).map((r) => name(r.card)));
    for (const rocket of fresh) {
      if (!rocket.card) continue;
      assert.ok(rocket.age > 0 && rocket.age <= 1 / 60 + 1e-9, `age ${rocket.age}`);
      assert.ok(rocket.age < rocket.flight);
    }
    departed.push(...now);
  }
  assert.equal(departed.length, 52);
  assert.equal(new Set(departed.map(name)).size, 52);
  for (const suit of SUIT_ORDER) {
    assert.deepEqual(
      departed.filter((card) => card.suit === suit).map((card) => card.rank),
      [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
      suit,
    );
  }
  while (!isFinished(sim)) advanceFireworks(sim, 1 / 60);
  assert.equal(sim.departures.length, 0, 'departures recorded after the last card');
});

test('a late advance reports every card due since the last one, in order', () => {
  const sim = simulate();
  advanceFireworks(sim, 0.5);
  const departed = sim.departures.splice(0);
  assert.ok(departed.length > 3, `only ${departed.length} cards reported`);
  assert.deepEqual(
    departed.map(name),
    launchOrder(deck).slice(0, departed.length).map(name),
  );
  assert.equal(new Set(departed.map(name)).size, departed.length);
});

test('the timeline is eight to twelve seconds and the still picture is calm', () => {
  assert.ok(TIMING.longestRun >= 8000 && TIMING.longestRun <= 11000);
  assert.ok(TIMING.fade >= 300 && TIMING.fade <= 1000);
  assert.equal(TIMING.still, 5000);
  assert.ok(TIMING.longestRun + TIMING.fade <= 12000);
  assert.equal(STEP, 1 / 120);
});

// ---- On a pretend page ----

function pretendPage({ prefersReduced = false, dpr = 2, width = 800, height = 600 } = {}) {
  let now = 1000;
  let nextId = 1;
  let frameCount = -1;
  const listeners = [];
  const timers = new Map();
  const frames = new Map();
  const observers = new Set();
  const created = [];
  const makeCanvas = () => {
    const calls = [];
    const gradient = {
      addColorStop: (...args) => calls.push(['addColorStop', ...args]),
    };
    const ctx = new Proxy({}, {
      get: (target, key) => {
        if (key in target) return target[key];
        if (key === 'createLinearGradient' || key === 'createRadialGradient') {
          return (...args) => { calls.push([key, ...args]); return gradient; };
        }
        return (...args) => { calls.push([key, ...args]); };
      },
      set: (target, key, value) => { target[key] = value; return true; },
    });
    const canvas = {
      style: {}, width: 300, height: 150, calls, attributes: {}, getContext: () => ctx,
      setAttribute(key, value) { this.attributes[key] = value; },
      remove() { container.children = container.children.filter((c) => c !== this); },
    };
    created.push(canvas);
    return canvas;
  };
  const win = {
    devicePixelRatio: dpr,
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
    created,
    get frame() { return frameCount; },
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
        due.forEach((fn) => { frameCount += 1; fn(now); });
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
      for (const canvas of created) assert.equal(canvas.width, 0, 'canvas memory left');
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

test('it ends by itself, on time, leaving the table showing through', () => {
  const run = play();
  assert.equal(run.page.container.style.position, 'relative');
  assert.equal(run.page.canvas().attributes['aria-hidden'], 'true');
  run.page.pass(7500);
  assert.equal(run.count.done, 0);
  assert.ok(run.page.canvas().calls.some(([call]) => call === 'drawImage'));
  assert.ok(run.page.canvas().calls.filter(([call]) => call === 'drawImage').length > 20);
  assert.ok(!run.page.canvas().calls.some(([call]) => call === 'fillRect'), 'full-screen fill');
  run.page.pass(4500);
  assertEndedOnce(run);
});

test('it ends by itself after eight to twelve seconds on the fake page', () => {
  const run = play();
  run.page.pass(8000);
  assert.equal(run.count.done, 0, 'ended too early');
  run.page.pass(4000);
  assertEndedOnce(run);
});

test('it ends in time on a very slow phone and in a hidden tab', () => {
  const slow = play();
  slow.page.pass(12_500, { frameMs: 250 });
  assertEndedOnce(slow);
  const hidden = play();
  hidden.page.pass(12_500, { withFrames: false });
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

test('reduced motion shows a calm still picture, then ends', () => {
  for (const run of [
    play({ reducedMotion: true }),
    play({}, { prefersReduced: true }),
  ]) {
    assert.equal(run.page.frames.size, 0);
    const { calls } = run.page.canvas();
    assert.ok(calls.length > 0);
    assert.ok(calls.some(([call]) => call === 'fillText'));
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

test('resizing refits the canvas, including high-density screens and zero size', () => {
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
  const dense = play({ reducedMotion: true }, { dpr: 5 });
  dense.page.resize(390, 844);
  assert.equal(dense.page.canvas().width, 1170);
  assert.equal(dense.page.canvas().height, 2532);
  dense.celebration.stop();
  assertEndedOnce(dense);
});

test('a show that starts at zero size comes to life when the container is resized', () => {
  const run = play({}, { width: 0, height: 0 });
  run.page.resize(800, 600);
  run.page.pass(1500);
  assert.equal(run.page.canvas().width, 1600);
  assert.equal(run.page.canvas().height, 1200);
  assert.ok(run.page.canvas().calls.some(([call]) => call === 'drawImage'));
  run.celebration.stop();
  assertEndedOnce(run);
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

// ---- Leaving cards ----

test('onCardLeave reports every card once, top-down, in the frame it first flies', () => {
  const page = pretendPage();
  const leaves = [];
  const draws = [];
  const count = { done: 0 };
  const celebration = startCelebration({
    container: page.container,
    cards: deck,
    origins,
    onCardLeave: (card) => leaves.push({ ...card, frame: page.frame }),
    drawCard: (ctx, card) => draws.push({ ...card, frame: page.frame }),
    onDone: () => { count.done += 1; },
  });
  assert.equal(leaves.length, 0, 'reported before the first frame');
  page.pass(16_000);

  assert.equal(leaves.length, 52);
  assert.equal(draws.length, 52, 'each card drawn once');
  assert.equal(new Set(leaves.map(name)).size, 52);
  for (const suit of SUIT_ORDER) {
    assert.deepEqual(
      leaves.filter((card) => card.suit === suit).map((card) => card.rank),
      [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
      suit,
    );
  }
  // The callback runs in the same frame in which the rocket card is first
  // drawn, and each card's report lines up with its first drawing.
  assert.deepEqual(leaves.map(name), draws.map(name));
  assert.deepEqual(leaves.map((card) => card.frame), draws.map((card) => card.frame));
  assert.ok(leaves.every((card) => card.frame >= 0));
  // Every card is reported at its own take-off, about one interval apart,
  // never all at once.
  assert.ok(leaves[51].frame - leaves[0].frame > 40);
  assertEndedOnce({ page, count, celebration });
});

test('onCardLeave is not called after stop() or after onDone', () => {
  // Stopped before the first frame.
  const earlyLeaves = [];
  const earlyPage = pretendPage();
  const earlyCount = { done: 0 };
  const earlyShow = startCelebration({
    container: earlyPage.container,
    cards: deck,
    origins,
    onCardLeave: (card) => earlyLeaves.push(name(card)),
    onDone: () => { earlyCount.done += 1; },
  });
  earlyShow.stop();
  assert.equal(earlyLeaves.length, 0);
  earlyPage.pass(20_000);
  assert.equal(earlyLeaves.length, 0);
  assertEndedOnce({ page: earlyPage, count: earlyCount, celebration: earlyShow });

  // Stopped in the middle of the show.
  const leaves = [];
  const page = pretendPage();
  const count = { done: 0 };
  const celebration = startCelebration({
    container: page.container,
    cards: deck,
    origins,
    onCardLeave: (card) => leaves.push(name(card)),
    onDone: () => { count.done += 1; },
  });
  page.pass(1500);
  const atStop = leaves.length;
  assert.ok(atStop > 10 && atStop < 52, `leaves at stop: ${atStop}`);
  celebration.stop();
  page.pass(20_000);
  page.resize(900, 700);
  assert.equal(leaves.length, atStop);
  assertEndedOnce({ page, count, celebration });

  // Let it finish by itself: nothing after onDone.
  const finishedLeaves = [];
  const donePage = pretendPage();
  const doneCount = { done: 0 };
  const doneShow = startCelebration({
    container: donePage.container,
    cards: deck,
    origins,
    onCardLeave: (card) => {
      assert.equal(doneCount.done, 0, 'reported after onDone');
      finishedLeaves.push(name(card));
    },
    onDone: () => { doneCount.done += 1; },
  });
  donePage.pass(16_000);
  assert.equal(finishedLeaves.length, 52);
  donePage.pass(20_000);
  assert.equal(finishedLeaves.length, 52);
  assertEndedOnce({ page: donePage, count: doneCount, celebration: doneShow });
});

test('reduced motion reports the still picture cards in its first frame, once', () => {
  const leaves = [];
  const draws = [];
  const page = pretendPage();
  const count = { done: 0 };
  const celebration = startCelebration({
    container: page.container,
    cards: deck,
    origins,
    reducedMotion: true,
    onCardLeave: (card) => leaves.push(name(card)),
    drawCard: (ctx, card) => draws.push(name(card)),
    onDone: () => { count.done += 1; },
  });
  assert.deepEqual(leaves, ['clubs 13', 'diamonds 13', 'hearts 13', 'spades 13']);
  assert.deepEqual(draws, leaves);
  assert.equal(count.done, 0, 'ended before returning');

  page.pass(1000);
  page.resize(500, 400);
  page.pass(1000);
  assert.equal(leaves.length, 4);
  page.pass(TIMING.still);
  assert.equal(leaves.length, 4);
  assertEndedOnce({ page, count, celebration });

  // A partial deck reports only the top card of each suit that is shown.
  const partial = [];
  const partialPage = pretendPage();
  const partialCount = { done: 0 };
  const partialShow = startCelebration({
    container: partialPage.container,
    cards: [
      { suit: 'clubs', rank: 12 }, { suit: 'clubs', rank: 13 }, { suit: 'hearts', rank: 5 },
    ],
    origins,
    reducedMotion: true,
    onCardLeave: (card) => partial.push(name(card)),
    onDone: () => { partialCount.done += 1; },
  });
  assert.deepEqual(partial, ['clubs 13', 'hearts 5']);
  partialPage.pass(TIMING.still + 100);
  assertEndedOnce({ page: partialPage, count: partialCount, celebration: partialShow });
});

test('an onCardLeave that throws does not break or freeze the show', () => {
  for (const reducedMotion of [false, true]) {
    const reported = [];
    const count = { done: 0 };
    const page = pretendPage();
    const celebration = startCelebration({
      container: page.container,
      cards: deck,
      origins,
      reducedMotion,
      onCardLeave: (card) => {
        reported.push(name(card));
        throw new Error('the board tripped');
      },
      onDone: () => { count.done += 1; },
    });
    page.pass(16_000);
    assert.equal(count.done, 1, `reduced motion: ${reducedMotion}`);
    assert.equal(reported.length, reducedMotion ? 4 : 52);
    assert.equal(new Set(reported).size, reported.length);
    assertEndedOnce({ page, count, celebration });
  }
});
