import test from 'node:test';
import assert from 'node:assert/strict';
import { TIMING, startCelebration } from '../src/celebration/flock.js';
import {
  CHOREOGRAPHY, TOTAL, createFlock, heartOutline, heartPoint, isFinishedFlock, resizeFlock,
  sampleFlock, stillFlock,
} from '../src/celebration/flock-physics.js';
import { createRandom, launchOrder } from '../src/celebration/physics.js';

const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'];
const deck = SUITS.flatMap((suit) =>
  Array.from({ length: 13 }, (_, i) => ({ suit, rank: i + 1 })));
const origins = [0, 1, 2, 3].map((i) => ({ x: 400 + i * 90, y: 10, width: 80, height: 112 }));
const name = (card) => `${card.suit} ${card.rank}`;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const makeFlock = (options = {}) => createFlock({
  cards: deck, origins, width: 800, height: 600, random: createRandom(5), ...options,
});

// ---- Motion ----

test('the show lasts between 8 and 12 seconds', () => {
  assert.ok(TOTAL >= 8 && TOTAL <= 12, `TOTAL was ${TOTAL}`);
  assert.ok(TIMING.longestRun >= TOTAL * 1000);
  assert.ok(TIMING.safety > TIMING.longestRun);
  assert.equal(TIMING.still, 5_000);
});

test('the highest cards leave each foundation first and the input is left alone', () => {
  const before = structuredClone(deck);
  const sim = makeFlock();
  assert.deepEqual(
    sim.birds.slice(0, 5).map((b) => name(b.card)),
    ['clubs 13', 'diamonds 13', 'hearts 13', 'spades 13', 'clubs 12'],
  );
  for (const bird of sim.birds) {
    assert.equal(bird.pile, SUITS.indexOf(bird.card.suit) % origins.length);
  }
  assert.deepEqual(deck, before);
});

test('nothing flies before its launch; each card starts flat on its own foundation', () => {
  const sim = makeFlock();
  const early = sampleFlock(sim, CHOREOGRAPHY.takeoffStart - 0.001);
  assert.equal(early.filter((s) => s.visible).length, 0);
  for (const bird of sim.birds.slice(0, 12)) {
    const [state] = sampleFlock(sim, bird.launchAt + 1e-4)
      .filter((s) => s.bird === bird);
    const box = origins[bird.pile];
    assert.ok(Math.abs(state.x - (box.x + box.width / 2)) < 1, 'not on its foundation');
    assert.ok(Math.abs(state.y - (box.y + box.height / 2)) < 1, 'not on its foundation');
    assert.ok(Math.abs(state.width - box.width) < 0.5, 'card should start at full size');
    assert.ok(Math.abs(state.fold) < 0.02, 'card should start flat');
  }
});

test('all 52 birds take off and fly inside the table, flapping and folding', () => {
  for (const [width, height] of [[390, 844], [1440, 900], [1920, 1080]]) {
    const boxes = [0, 1, 2, 3].map((i) => ({
      x: width * (0.4 + 0.1 * i), y: 40, width: width > 500 ? 135 : 44, height: width > 500 ? 189 : 62,
    }));
    const sim = createFlock({ cards: deck, origins: boxes, width, height, random: createRandom(9) });
    for (let t = 3.6; t <= CHOREOGRAPHY.shapeStart + 0.1; t += 0.2) {
      const states = sampleFlock(sim, t);
      assert.equal(states.filter((s) => s.visible).length, 52, `not all flying at ${t}`);
      for (const s of states) {
        assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y));
        assert.ok(s.x > 0 && s.x < width, `x ${s.x} off the table at ${t}`);
        assert.ok(s.y > 0 && s.y < height, `y ${s.y} off the table at ${t}`);
        assert.ok(Number.isFinite(s.heading) && Number.isFinite(s.fold));
        assert.ok(s.fold >= -0.56 && s.fold <= 1.06);
        assert.ok(s.width < boxes[0].width, 'birds should shrink once airborne');
      }
    }
  }
});

test('the flock swoops and turns together over the table', () => {
  const sim = makeFlock();
  const a = sampleFlock(sim, 3.4);
  const b = sampleFlock(sim, 4.2);
  const mean = (states, key) => states.reduce((sum, s) => sum + s[key], 0) / states.length;
  assert.ok(Math.hypot(mean(b, 'x') - mean(a, 'x'), mean(b, 'y') - mean(a, 'y')) > 100,
    'the flock did not swoop');
  const turns = a.map((s, i) => Math.abs(wrap(b[i].heading - s.heading)));
  assert.ok(turns.reduce((sum, v) => sum + v, 0) / turns.length > 0.4,
    'the flock did not turn together');
  const heading = sampleFlock(sim, 3.9);
  const concentration = Math.hypot(
    heading.reduce((sum, s) => sum + Math.cos(s.heading), 0),
    heading.reduce((sum, s) => sum + Math.sin(s.heading), 0),
  ) / heading.length;
  assert.ok(concentration > 0.5, 'the birds are flying in all directions');
  const states = sampleFlock(sim, 3.2);
  const distinct = new Set(states.map((s) => Math.round(s.heading * 4)));
  assert.ok(distinct.size > 2, 'every bird faces the same way');
});

test('the flock forms a large, centred heart for a moment', () => {
  for (const [width, height] of [[390, 844], [800, 600], [1440, 900], [1920, 1080]]) {
    for (const seed of [1, 7, 19]) {
      const boxes = [0, 1, 2, 3].map((i) => ({
        x: width * (0.4 + 0.09 * i), y: 30, width: width > 500 ? 130 : 44, height: width > 500 ? 182 : 62,
      }));
      const sim = createFlock({ cards: deck, origins: boxes, width, height, random: createRandom(seed) });
      const hold = CHOREOGRAPHY.shapeStart + CHOREOGRAPHY.shapeStagger + CHOREOGRAPHY.shapeMorph + 0.6;
      assert.ok(hold < CHOREOGRAPHY.exitStart, 'heart should be held before it leaves');
      for (const t of [hold, CHOREOGRAPHY.exitStart - 0.1]) {
        const states = sampleFlock(sim, t);
        assert.equal(states.filter((s) => s.visible).length, 52);
        const xs = states.map((s) => s.x);
        const ys = states.map((s) => s.y);
        const left = Math.min(...xs);
        const right = Math.max(...xs);
        const top = Math.min(...ys);
        const bottom = Math.max(...ys);
        const spanX = right - left;
        const spanY = bottom - top;
        const cx = width / 2;
        assert.ok(Math.abs((left + right) / 2 - cx) < width * 0.05, 'heart is not centred');
        assert.ok(spanX > Math.min(width, height) * 0.34, 'heart is too small');
        assert.ok(spanX < width * 0.88 && spanY < height * 0.78, 'heart is too big');
        assert.ok(spanY / spanX > 0.72 && spanY / spanX < 1.05, 'heart proportions are wrong');
        for (const s of states) {
          assert.ok(s.x > 0 && s.x < width && s.y > 0 && s.y < height);
        }
        // Two lobes at the top, a dip between them, and the point at the bottom centre.
        const upper = states.filter((s) => s.y < top + spanY * 0.16);
        assert.ok(upper.some((s) => s.x < cx - spanX * 0.1), 'missing left lobe');
        assert.ok(upper.some((s) => s.x > cx + spanX * 0.1), 'missing right lobe');
        const nearCentre = states.filter((s) => Math.abs(s.x - cx) < spanX * 0.07);
        const centreTop = Math.min(...nearCentre.map((s) => s.y));
        assert.ok(centreTop > top + spanY * 0.07, 'no dip between the lobes');
        const tip = states.reduce((best, s) => (s.y > best.y ? s : best));
        assert.ok(Math.abs(tip.x - cx) < width * 0.08, 'the point is off centre');
        assert.ok(tip.y > bottom - spanY * 0.03);
      }
    }
  }
});

test('the heart is alive during the hold but stays put', () => {
  const sim = makeFlock();
  let moved = 0;
  let flapped = 0;
  const frames = [6.4, 6.7, 7.0, 7.3, 7.6, 7.9].map((t) => sampleFlock(sim, t));
  for (let k = 1; k < frames.length; k += 1) {
    frames[k].forEach((s, i) => {
      moved = Math.max(moved, Math.hypot(s.x - frames[0][i].x, s.y - frames[0][i].y));
      flapped = Math.max(flapped, Math.abs(s.fold - frames[k - 1][i].fold));
    });
  }
  assert.ok(moved > 0.3 && moved < 25, `heart drifted by ${moved}`);
  assert.ok(flapped > 0.05, 'wings should still beat');
});

test('the whole flock flies off the edge and the motion ends by itself', () => {
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    const boxes = [0, 1, 2, 3].map((i) => ({
      x: width * (0.4 + 0.1 * i), y: 30, width: 44, height: 62,
    }));
    const sim = createFlock({ cards: deck, origins: boxes, width, height, random: createRandom(2) });
    assert.equal(isFinishedFlock(sim, TOTAL - 0.05), false);
    assert.equal(isFinishedFlock(sim, TOTAL), true);
    const gone = sampleFlock(sim, TOTAL);
    assert.ok(gone.every((s) => !s.visible), 'some birds stayed behind');
    const leaving = sampleFlock(sim, TOTAL - 0.01);
    for (const s of leaving) {
      if (s.visible) assert.ok(s.x > width - s.width, 'bird still over the table');
    }
  }
});

test('resizing keeps the flock inside the new table and rebuilds the heart', () => {
  const sim = makeFlock();
  const hold = CHOREOGRAPHY.exitStart - 0.5;
  resizeFlock(sim, 400, 700);
  const after = sampleFlock(sim, hold);
  assert.equal(after.length, 52);
  for (const s of after) assert.ok(s.x > 0 && s.x < 400 && s.y > 0 && s.y < 700);
  const left = Math.min(...after.map((s) => s.x));
  const right = Math.max(...after.map((s) => s.x));
  assert.ok(Math.abs((left + right) / 2 - 200) < 20, 'heart is not centred after resizing');
  assert.ok(right - left > 140 && right - left < 400 * 0.88);
});

test('missing or empty origins still give a visible flock', () => {
  for (const boxes of [undefined, [], [null]]) {
    const sim = makeFlock({ origins: boxes });
    const states = sampleFlock(sim, CHOREOGRAPHY.exitStart - 0.4);
    assert.equal(states.filter((s) => s.visible).length, 52);
    assert.ok(states.every((s) => Number.isFinite(s.x) && Number.isFinite(s.y)));
  }
});

test('the heart curve and its slots are well behaved and repeatable', () => {
  assert.ok(Math.abs(heartPoint(0).x) < 1e-12);
  assert.ok(Math.abs(heartPoint(0).y + (5 + 2.538) / 32) < 1e-12);
  for (const theta of [0, 0.7, 1.7, Math.PI, 4.5]) {
    const p = heartPoint(theta);
    assert.ok(p.x >= -0.51 && p.x <= 0.51);
    assert.ok(p.y >= -0.46 && p.y <= 0.46);
  }
  const a = heartOutline(52, createRandom(4));
  const b = heartOutline(52, createRandom(4));
  assert.deepEqual(a, b);
  assert.equal(a.length, 52);
  assert.equal(heartOutline(0).length, 0);
  for (const slot of a) {
    assert.ok(Math.hypot(slot.tx, slot.ty) > 0.99 && Math.hypot(slot.tx, slot.ty) < 1.01);
  }
});

test('the reduced-motion pose is a still heart of all 52 cards', () => {
  const sim = makeFlock();
  const states = stillFlock(sim);
  assert.equal(states.length, 52);
  assert.ok(states.every((s) => s.visible));
  const xs = states.map((s) => s.x);
  const ys = states.map((s) => s.y);
  assert.ok(Math.min(...ys) < 600 * 0.25 && Math.max(...ys) > 600 * 0.7);
  assert.ok(Math.max(...xs) - Math.min(...xs) > 300);
  assert.ok(states.every((s) => Math.abs(s.fold) < 0.7 && s.flapAmp < 0.5));
});

test('every frame of the show is finite at a range of frame rates', () => {
  for (const fps of [12, 30, 60, 120]) {
    for (const [width, height] of [[320, 568], [1440, 900], [2560, 1440]]) {
      const sim = makeFlock({
        width, height,
        origins: origins.map((o, i) => ({ ...o, x: (width / 5) * (i + 1) })),
      });
      for (let t = 0; t <= TOTAL + 0.5; t += 1 / fps) {
        for (const s of sampleFlock(sim, t)) {
          assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.heading));
          assert.ok(Number.isFinite(s.fold) && Number.isFinite(s.bank));
        }
      }
    }
  }
});

// ---- On a pretend page ----

function pretendPage({ prefersReduced = false, dpr = 2, width = 800, height = 600 } = {}) {
  let now = 1000;
  let nextId = 1;
  const listeners = [];
  const timers = new Map();
  const frames = new Map();
  const observers = new Set();
  const canvases = [];
  const makeContext = (calls) => new Proxy({}, {
    get: (target, key) => {
      if (key in target) return target[key];
      if (key === 'createRadialGradient' || key === 'createLinearGradient') {
        return () => ({ addColorStop() {} });
      }
      return (...args) => { calls.push([key, ...args]); };
    },
    set: (target, key, value) => { target[key] = value; return true; },
  });
  const makeCanvas = (draws) => {
    const calls = draws ?? [];
    const ctx = makeContext(calls);
    const element = {
      style: {}, width: 300, height: 150, calls, setAttribute() {}, getContext: () => ctx,
      remove() { container.children = container.children.filter((c) => c !== this); },
    };
    canvases.push(element);
    return element;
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
    ownerDocument: { defaultView: win, createElement: () => makeCanvas() },
    style: { position: '' }, clientWidth: width, clientHeight: height, children: [],
    append(child) { this.children.push(child); },
  };
  return {
    container,
    frames,
    timers,
    canvases,
    listenerCount: () => listeners.length,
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
      for (const canvas of canvases) assert.equal(canvas.width, 0, 'canvas memory left');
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

test('it runs for about ten seconds, then ends by itself', () => {
  const run = play();
  assert.equal(run.page.container.style.position, 'relative');
  let endedAt = 0;
  for (let elapsed = 0; elapsed < 13_000 && run.count.done === 0; elapsed += 100) {
    run.page.pass(100);
    endedAt = elapsed + 100;
  }
  assert.ok(endedAt >= 8000 && endedAt <= 12_000, `ended after ${endedAt} ms`);
  assertEndedOnce(run);
});

test('it draws a flock during the show', () => {
  const run = play();
  run.page.pass(3000);
  const calls = run.page.canvas().calls;
  assert.ok(calls.filter(([call]) => call === 'drawImage').length > 50, 'the birds were not drawn');
  assert.ok(calls.some(([call]) => call === 'clearRect'), 'the canvas was never cleared');
  assert.equal(run.count.done, 0);
  run.celebration.stop();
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

test('reduced motion shows a calm still picture, then ends', () => {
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

test('the canvas is sharp for high-density screens and bounded for huge ones', () => {
  const phone = play({}, { dpr: 3, width: 390, height: 844 });
  assert.equal(phone.page.canvas().width, 390 * 3);
  assert.equal(phone.page.canvas().height, 844 * 3);
  phone.celebration.stop();
  const huge = play({}, { dpr: 3, width: 3840, height: 2160 });
  const canvas = huge.page.canvas();
  assert.ok(canvas.width * canvas.height <= 8_400_000);
  assert.ok(canvas.width < 3840 * 2);
  huge.celebration.stop();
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
    run.page.pass(13_000);
    assertEndedOnce(run);
  }
});

test('drawCard supplies the card art, once per card', () => {
  const drawn = [];
  const run = play({ drawCard: (ctx, card, w, h) => drawn.push([name(card), w, h]) });
  run.page.pass(100);
  assert.equal(drawn.length, 52);
  assert.equal(new Set(drawn.map(([key]) => key)).size, 52);
  assert.ok(drawn.every(([, w, h]) => w > 0 && h > 0 && Math.abs(h / w - 1.4) < 0.01));
  assert.deepEqual(drawn[0], ['clubs 13', 80, 112]);
  run.page.resize(600, 500);
  run.page.pass(200);
  assert.equal(drawn.length, 52, 'card art should be drawn once and reused');
  run.celebration.stop();
});

test('a failing drawCard does not leave the game covered', () => {
  const page = pretendPage();
  let done = 0;
  assert.throws(() => startCelebration({
    container: page.container, cards: deck, origins,
    onDone: () => { done += 1; },
    drawCard: () => { throw new Error('no art'); },
  }), /no art/);
  assert.equal(done, 1);
  page.assertClean();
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

// ---- Leaving the foundations ----

const FPS_MS = 16;
const FPS_SECONDS = FPS_MS / 1000;

test('onCardLeave reports every card once, top-down per suit, as each is first drawn', () => {
  const page = pretendPage();
  const events = [];
  let frame = 0;
  const run = startCelebration({
    container: page.container, cards: deck, origins,
    onCardLeave: (card) => events.push({ key: name(card), frame }),
  });
  const ordered = launchOrder(deck);
  const spriteFor = new Map(ordered.map((card, i) => [name(card), page.canvases[1 + i]]));
  const calls = page.canvas().calls;
  const drawnAt = new Map();
  while (frame < 260 && events.length < deck.length) {
    const from = calls.length;
    frame += 1;
    page.pass(FPS_MS);
    const drawn = calls.slice(from).filter(([call]) => call === 'drawImage').map(([, image]) => image);
    for (const card of ordered) {
      const key = name(card);
      if (!drawnAt.has(key) && drawn.includes(spriteFor.get(key))) drawnAt.set(key, frame);
    }
  }
  run.stop();

  assert.equal(events.length, 52, 'not every card was reported');
  assert.equal(new Set(events.map((e) => e.key)).size, 52, 'a card was reported twice');
  const sim = makeFlock();
  for (const event of events) {
    const bird = sim.birds.find((b) => name(b.card) === event.key);
    const time = (event.frame - 1) * FPS_SECONDS;
    assert.ok(time + 1e-9 >= bird.launchAt, `${event.key} left before its take-off`);
    assert.ok((event.frame - 2) * FPS_SECONDS + 1e-9 < bird.launchAt,
      `${event.key} waited past its take-off`);
    assert.equal(drawnAt.get(event.key), event.frame,
      `${event.key} was reported in a frame it was not drawn in`);
  }
  for (const suit of SUITS) {
    const ranks = events
      .filter((e) => e.key.startsWith(`${suit} `))
      .map((e) => Number(e.key.split(' ')[1]));
    assert.deepEqual(ranks, [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
      `${suit} did not leave from the top down`);
  }
});

test('a late frame reports every card due since the last one, and reports none before', () => {
  const page = pretendPage();
  const events = [];
  let frame = 0;
  const run = startCelebration({
    container: page.container, cards: deck, origins,
    onCardLeave: (card) => events.push({ key: name(card), frame }),
  });
  const ordered = launchOrder(deck);
  const spriteFor = new Map(ordered.map((card, i) => [name(card), page.canvases[1 + i]]));
  const step = (ms) => {
    const from = page.canvas().calls.length;
    frame += 1;
    page.pass(ms, { frameMs: ms });
    return page.canvas().calls.slice(from)
      .filter(([call]) => call === 'drawImage')
      .map(([, image]) => image);
  };

  step(FPS_MS); // first frame: 0 seconds
  step(FPS_MS); // 0.016
  step(FPS_MS); // 0.032
  assert.equal(events.length, 0, 'a card left before its take-off');
  const drawn = step(80); // 0.112: two cards are due at once
  const due = makeFlock().birds
    .filter((bird) => bird.launchAt <= 0.112 + 1e-9)
    .map((bird) => name(bird.card));
  assert.ok(due.length >= 2, 'the test needs more than one card due in the late frame');
  assert.deepEqual(events.map((e) => e.key), due);
  assert.ok(events.every((e) => e.frame === frame));
  for (const key of due) assert.ok(drawn.includes(spriteFor.get(key)), `${key} was not drawn`);
  run.stop();
});

test('onCardLeave is never called after stop() or onDone, nor before the first frame', () => {
  const early = pretendPage();
  const earlyCards = [];
  const first = startCelebration({
    container: early.container, cards: deck, origins,
    onCardLeave: (card) => earlyCards.push(card),
  });
  assert.equal(earlyCards.length, 0);
  first.stop();
  early.pass(13_000);
  assert.equal(earlyCards.length, 0);
  early.assertClean();

  const mid = pretendPage();
  const midCards = [];
  const second = startCelebration({
    container: mid.container, cards: deck, origins,
    onCardLeave: (card) => midCards.push(card),
  });
  mid.pass(700);
  const seen = midCards.length;
  assert.ok(seen > 0 && seen < 52, `expected some but not all cards, got ${seen}`);
  second.stop();
  mid.pass(13_000);
  assert.equal(midCards.length, seen, 'called again after stop()');
  mid.assertClean();

  const end = pretendPage();
  const endCards = [];
  let atDone = -1;
  let done = 0;
  startCelebration({
    container: end.container, cards: deck, origins,
    onCardLeave: (card) => endCards.push(card),
    onDone: () => { done += 1; atDone = endCards.length; },
  });
  end.pass(13_000);
  assert.equal(done, 1);
  assert.equal(atDone, 52, 'a card was reported after onDone');
  assert.equal(endCards.length, 52);
  end.pass(5_000);
  assert.equal(endCards.length, 52);
  end.assertClean();
});

test('stopping from inside onCardLeave ends the show and reports no more', () => {
  const page = pretendPage();
  const cards = [];
  let done = 0;
  let celebration = null;
  celebration = startCelebration({
    container: page.container, cards: deck, origins,
    onCardLeave: (card) => {
      cards.push(name(card));
      celebration.stop();
    },
    onDone: () => { done += 1; },
  });
  page.pass(2_000);
  assert.equal(cards.length, 1);
  assert.equal(done, 1);
  page.pass(13_000);
  assert.equal(cards.length, 1);
  assert.equal(done, 1);
  page.assertClean();
});

test('reduced motion reports every card the still picture shows on its first frame', () => {
  for (const [options, pageOptions] of [
    [{ reducedMotion: true }, {}],
    [{}, { prefersReduced: true }],
  ]) {
    const page = pretendPage(pageOptions);
    const events = [];
    let done = 0;
    startCelebration({
      container: page.container, cards: deck, origins, ...options,
      onCardLeave: (card) => events.push(name(card)),
      onDone: () => { done += 1; },
    });
    assert.equal(events.length, 52, 'not reported in the first still frame');
    assert.equal(new Set(events).size, 52);
    const calls = page.canvas().calls;
    assert.ok(calls.filter(([call]) => call === 'drawImage').length >= 52,
      'the still picture was not drawn');
    for (const suit of SUITS) {
      const ranks = events
        .filter((key) => key.startsWith(`${suit} `))
        .map((key) => Number(key.split(' ')[1]));
      assert.deepEqual(ranks, [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    }
    page.resize(600, 500);
    page.pass(100);
    assert.equal(events.length, 52, 'a still redraw reported cards again');
    page.pass(TIMING.still + 200);
    assert.equal(done, 1);
    assert.equal(events.length, 52);
    page.assertClean();
  }
});

test('an error thrown by onCardLeave does not break or freeze the show', () => {
  const page = pretendPage();
  const seen = [];
  let done = 0;
  startCelebration({
    container: page.container, cards: deck, origins,
    onCardLeave: (card) => {
      seen.push(name(card));
      if (seen.length === 1 || seen.length === 7) throw new Error('callback failed');
    },
    onDone: () => { done += 1; },
  });
  page.pass(1_200);
  assert.ok(seen.length > 10 && seen.length < 52, `show stalled at ${seen.length} cards`);
  page.pass(13_000);
  assert.equal(seen.length, 52);
  assert.equal(new Set(seen).size, 52);
  assert.equal(done, 1);
  page.assertClean();
});
