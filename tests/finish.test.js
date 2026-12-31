import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createStore } from '../js/store.js';
import { createHistory } from '../js/history/history.js';
import { installScore } from '../js/score/index.js';
import { createPersistence } from '../js/persistence/index.js';
import { createStatsStore } from '../js/persistence/stats.js';
import { load, save } from '../js/persistence/storage.js';
import { SUITS, RANKS, createRandom } from '../js/rules/cards.js';
import { deal } from '../js/rules/deal.js';
import { applyMove, legalMoves, whyIllegal } from '../js/rules/moves.js';
import { FOUNDATIONS, TABLEAUS } from '../js/rules/piles.js';
import { stateProblems } from '../js/rules/validate.js';
import { isWon } from '../js/rules/win.js';
import { canFinish, nextFinishMove } from '../js/finish/rules.js';
import { FINISH_TIMING, createFinishRunner, finishStepMs } from '../js/finish/runner.js';
import { installFinish } from '../js/finish/index.js';
import { assertWhole } from './helpers.js';

function wonState(drawCount = 1, suitOrder = SUITS) {
  const foundations = suitOrder.map((suit) =>
    RANKS.map((rank) => ({ id: suit[0].toUpperCase() + rank, suit, rank, faceUp: true })),
  );
  return {
    version: 1,
    seed: 0,
    drawCount,
    stock: [],
    waste: [],
    foundations,
    tableau: [[], [], [], [], [], [], []],
  };
}

/**
 * A random sound position with the stock and waste empty and every column card face up.
 * It is made by undoing legal moves from a won game: kings go to empty columns, queens
 * onto the other colour's kings, and so on. Every state it makes is finishable.
 */
function reverseFinishable(seed, drawCount = 1) {
  const random = createRandom(seed);
  const suits = [...SUITS];
  for (let i = suits.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [suits[i], suits[j]] = [suits[j], suits[i]];
  }
  const state = wonState(drawCount, suits);

  const foundationIndex = Math.floor(random() * 4);
  const king = state.foundations[foundationIndex].pop();
  state.tableau[Math.floor(random() * 7)].push(king);

  const steps = Math.floor(random() * 48);
  let current = state;
  for (let i = 0; i < steps; i++) {
    const moves = legalMoves(current).filter(
      (move) =>
        move.type === 'move' &&
        move.from.startsWith('foundation-') &&
        move.to.startsWith('tableau-'),
    );
    if (!moves.length) break;
    current = applyMove(current, moves[Math.floor(random() * moves.length)]);
  }
  return current;
}

function completeByRules(state) {
  let current = state;
  const moves = [];
  while (!isWon(current)) {
    const move = nextFinishMove(current);
    assert.ok(move, 'the next finish move exists');
    assert.equal(whyIllegal(current, move), null, 'the finish move is legal');
    assert.ok(FOUNDATIONS.includes(move.to), 'the finish move goes to a foundation');
    assert.ok(TABLEAUS.includes(move.from), 'the finish move comes from a column');
    assert.equal(move.count, 1);
    current = applyMove(current, move);
    assertWhole(current, `after move ${moves.length + 1}`);
    moves.push(move);
  }
  return { state: current, moves };
}

function fakeClock() {
  let now = 0;
  let nextId = 1;
  const intervals = new Map();
  const timeouts = new Map();

  function nextEvent() {
    let nextAt = Infinity;
    for (const timer of intervals.values()) if (timer.next < nextAt) nextAt = timer.next;
    for (const timer of timeouts.values()) if (timer.at < nextAt) nextAt = timer.at;
    return nextAt;
  }

  function runDue() {
    for (const [id, timer] of [...timeouts]) {
      if (timer.at <= now) {
        timeouts.delete(id);
        timer.fn();
      }
    }
    for (const [id, timer] of [...intervals]) {
      if (!intervals.has(id) || timer.next > now) continue;
      timer.next += timer.ms;
      timer.fn();
    }
  }

  return {
    now: () => now,
    setTimeout(fn, ms) {
      const id = nextId++;
      timeouts.set(id, { fn, at: now + Math.max(0, Number(ms) || 0) });
      return id;
    },
    clearTimeout(id) {
      timeouts.delete(id);
    },
    setInterval(fn, ms) {
      const id = nextId++;
      intervals.set(id, { fn, ms, next: now + ms });
      return id;
    },
    clearInterval(id) {
      intervals.delete(id);
    },
    pendingTimeouts: () => timeouts.size,
    pendingIntervals: () => intervals.size,
    advance(ms) {
      const end = now + ms;
      for (let guard = 0; guard < 100000; guard++) {
        const nextAt = nextEvent();
        if (nextAt > end) break;
        now = Math.max(now, nextAt);
        runDue();
      }
      now = end;
    },
    advanceToIdle(limit = 60000) {
      const end = now + limit;
      for (let guard = 0; guard < 100000; guard++) {
        const nextAt = nextEvent();
        if (nextAt === Infinity) return now;
        if (nextAt > end) throw new Error('timers did not settle');
        now = Math.max(now, nextAt);
        runDue();
      }
      throw new Error('too many timer events');
    },
  };
}

function fakeDocument() {
  return {
    hidden: false,
    createElement() {
      return {
        className: '',
        textContent: '',
        append() {},
        setAttribute() {},
        addEventListener() {},
      };
    },
    addEventListener() {},
  };
}

function fakeStorage(initial = {}) {
  const items = new Map(Object.entries(initial));
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => {
      items.set(key, String(value));
    },
    removeItem: (key) => {
      items.delete(key);
    },
  };
}

function openWorld(storage, options = {}) {
  const clock = options.clock ?? fakeClock();
  const store = createStore();
  const history = createHistory(store);
  const score = installScore(
    { store, slots: { score: { append() {} } } },
    {
      now: clock.now,
      setInterval: clock.setInterval,
      clearInterval: clock.clearInterval,
      document: fakeDocument(),
    },
  );
  const game = { store, history, score };
  const stats = createStatsStore(storage);
  const persistence = createPersistence(game, { stats, storage });
  store.subscribe((change) => persistence.recordChange(change));
  const runner = createFinishRunner(game, {
    setTimer: clock.setTimeout,
    clearTimer: clock.clearTimeout,
    reducedMotion: options.reducedMotion ?? (() => false),
  });
  return { game, store, history, score, stats, persistence, runner, clock };
}

function savedNearFinish(state) {
  return {
    version: 1,
    id: 'finish-test',
    counted: { played: false, won: false },
    state,
    history: { undo: [], redo: [] },
    score: { score: 0, moves: 0, seconds: 0, started: false, scoreUndo: [], scoreRedo: [] },
  };
}

function worldWithGame(state, options = {}) {
  const storage = options.storage ?? fakeStorage();
  save('game', savedNearFinish(state), storage);
  const world = openWorld(storage, options);
  assert.equal(world.persistence.resume(), true);
  return { ...world, storage };
}

test('canFinish needs an unfinished, empty stock and waste, and every column card face up', () => {
  assert.equal(canFinish(null), false);

  const near = reverseFinishable(2, 1);
  assertWhole(near);
  assert.equal(canFinish(near), true);

  const won = wonState();
  assertWhole(won);
  assert.equal(canFinish(won), false);

  for (const drawCount of [1, 3]) {
    const dealt = deal({ seed: 1, drawCount });
    assertWhole(dealt);
    assert.equal(canFinish(dealt), false);
    assert.equal(nextFinishMove(dealt), null);
  }

  const withStock = structuredClone(near);
  const stockCard = withStock.foundations.find((pile) => pile.length).pop();
  withStock.stock.push({ ...stockCard, faceUp: false });
  assertWhole(withStock);
  assert.equal(canFinish(withStock), false);

  const withWaste = structuredClone(near);
  const wasteCard = withWaste.foundations.find((pile) => pile.length).pop();
  withWaste.waste.push({ ...wasteCard, faceUp: true });
  assertWhole(withWaste);
  assert.equal(canFinish(withWaste), false);

  let faceDown = null;
  for (let seed = 1; seed < 50 && !faceDown; seed++) {
    const candidate = reverseFinishable(seed, 1);
    const column = candidate.tableau.find((pile) => pile.length >= 2);
    if (!column) continue;
    faceDown = structuredClone(candidate);
    faceDown.tableau.find((pile) => pile.length >= 2)[0] = {
      ...faceDown.tableau.find((pile) => pile.length >= 2)[0],
      faceUp: false,
    };
  }
  assert.ok(faceDown, 'a reverse position had a column long enough to hold a face-down card');
  assertWhole(faceDown);
  assert.equal(canFinish(faceDown), false);
  assert.equal(nextFinishMove(faceDown), null);

  assert.equal(canFinish({ ...won, foundations: won.foundations.map((pile, i) => (i === 0 ? pile.slice(0, 12) : pile)) }), false);
});

test('many random nearly finished positions all finish legally from nextFinishMove', () => {
  let longest = 0;
  let shortest = 52;
  for (let seed = 1; seed <= 300; seed++) {
    const drawCount = seed % 2 ? 1 : 3;
    const state = reverseFinishable(seed, drawCount);
    assertWhole(state, `seed ${seed} draw ${drawCount}`);
    assert.equal(canFinish(state), true, `seed ${seed} draw ${drawCount}`);
    assert.deepEqual(stateProblems(state), []);

    const remaining = state.tableau.flat().length;
    longest = Math.max(longest, remaining);
    shortest = Math.min(shortest, remaining);

    const { state: end, moves } = completeByRules(state);
    assert.equal(isWon(end), true, `seed ${seed} draw ${drawCount}`);
    assert.equal(moves.length, remaining);
    assert.deepEqual(legalMoves(end), []);
    assertWhole(end);
  }
  assert.ok(longest >= 20, `longest finish had ${longest} cards`);
  assert.ok(shortest <= 5, `shortest finish had ${shortest} cards`);
});

test('the worst case, all 52 cards face up in four full columns, also finishes', () => {
  const pairs = [
    ['spades', 'hearts'],
    ['clubs', 'diamonds'],
    ['hearts', 'spades'],
    ['diamonds', 'clubs'],
  ];
  const tableau = pairs.map(([first, second]) =>
    RANKS.slice().reverse().map((rank, i) => {
      const suit = i % 2 === 0 ? first : second;
      return { id: suit[0].toUpperCase() + rank, suit, rank, faceUp: true };
    }),
  );
  const state = {
    version: 1,
    seed: 0,
    drawCount: 1,
    stock: [],
    waste: [],
    foundations: [[], [], [], []],
    tableau: [...tableau, [], [], []],
  };
  assertWhole(state);
  assert.equal(canFinish(state), true);
  const { state: end, moves } = completeByRules(state);
  assert.equal(moves.length, 52);
  assert.equal(isWon(end), true);
});

test('finishStepMs keeps a real run between roughly two and five seconds', () => {
  assert.equal(finishStepMs(0), 0);
  for (let count = 1; count <= 52; count++) {
    const delay = finishStepMs(count);
    assert.ok(delay >= FINISH_TIMING.minStepMs && delay <= FINISH_TIMING.maxStepMs, `${count}: ${delay}`);
  }
  for (let count = 20; count <= 52; count++) {
    const total = count * finishStepMs(count);
    assert.ok(total >= 2000 && total <= 5000, `${count} cards take ${total}ms`);
  }
  assert.ok(4 * finishStepMs(4) < 20 * finishStepMs(20));
});

test('the runner finishes through the store with score, moves, timer, statistics and save in step', () => {
  const startState = reverseFinishable(123, 1);
  const cardsLeft = startState.tableau.flat().length;
  assert.ok(cardsLeft >= 20);
  const { store, score, stats, runner, clock, storage } = worldWithGame(startState);

  const changes = [];
  store.subscribe((change) => changes.push(change));

  assert.equal(runner.isAvailable(), true);
  assert.equal(runner.start(), true);
  assert.equal(runner.isRunning(), true);
  assert.equal(clock.pendingTimeouts(), 1);

  const finishedAt = clock.advanceToIdle();
  assert.equal(runner.isRunning(), false);
  assert.equal(clock.pendingTimeouts(), 0);
  assert.equal(clock.pendingIntervals(), 0);
  assert.ok(finishedAt >= 2000 && finishedAt <= 5000, `run took ${finishedAt}ms`);

  assert.equal(isWon(store.getState()), true);
  assertWhole(store.getState());
  assert.equal(changes.length, cardsLeft);
  for (const change of changes) {
    assert.equal(change.cause, 'move');
    assert.equal(whyIllegal(change.previous, change.move), null);
    assert.ok(FOUNDATIONS.includes(change.move.to));
    assert.deepEqual(applyMove(change.previous, change.move), change.state);
    assertWhole(change.state);
  }

  assert.deepEqual(
    { score: score.get().score, moves: score.get().moves },
    { score: cardsLeft * 10, moves: cardsLeft },
  );
  assert.equal(score.get().seconds, Math.floor(finishedAt / 1000));
  assert.equal(stats.get().played, 1);
  assert.equal(stats.get().won, 1);
  assert.equal(stats.get().streak, 1);
  assert.equal(stats.get().fewestMoves, cardsLeft);

  const saved = load('game', storage);
  assert.equal(isWon(saved.state), true);
  assert.deepEqual(saved.counted, { played: true, won: true });
  assert.equal(saved.history.undo.length, cardsLeft);
  assert.equal(saved.score.moves, cardsLeft);
  assert.equal(saved.score.score, cardsLeft * 10);

  const seconds = score.get().seconds;
  clock.advance(5000);
  assert.equal(score.get().seconds, seconds, 'the timer stops at the win');
});

test('pressing start twice does nothing extra, and stopping keeps a sound finishable position', () => {
  const startState = reverseFinishable(2, 1);
  const cardsLeft = startState.tableau.flat().length;
  const step = finishStepMs(cardsLeft);
  const { store, score, runner, clock } = worldWithGame(startState);

  assert.equal(runner.start(), true);
  assert.equal(runner.start(), false);
  assert.equal(clock.pendingTimeouts(), 1);
  assert.equal(runner.isAvailable(), true);

  clock.advance(step * 3);
  const stopped = store.getState();
  assert.equal(isWon(stopped), false);
  assert.equal(score.get().moves, 3);
  assertWhole(stopped);

  assert.equal(runner.isRunning(), true);
  assert.equal(runner.stop(), true);
  assert.equal(runner.stop(), false);
  assert.equal(runner.isRunning(), false);
  assert.equal(clock.pendingTimeouts(), 0);
  assert.equal(runner.isAvailable(), true);
  assert.equal(store.getState(), stopped);

  clock.advance(10000);
  assert.equal(store.getState(), stopped, 'no more cards move after stopping');
  assert.equal(score.get().moves, 3);
  assertWhole(store.getState());

  assert.equal(runner.start(), true);
  clock.advanceToIdle();
  assert.equal(isWon(store.getState()), true);
  assert.equal(score.get().moves, cardsLeft);
});

test('undo during the run stops it, undoes one card, and finish can resume', () => {
  const startState = reverseFinishable(123, 3);
  const cardsLeft = startState.tableau.flat().length;
  const step = finishStepMs(cardsLeft);
  const { store, history, score, stats, runner, clock } = worldWithGame(startState);

  assert.equal(runner.start(), true);
  clock.advance(step * 3);
  assert.equal(score.get().moves, 3);
  assert.equal(runner.isRunning(), true);

  assert.equal(history.undo(), true);
  assert.equal(runner.isRunning(), false);
  assert.equal(clock.pendingTimeouts(), 0);
  assert.equal(score.get().moves, 2);
  assert.equal(score.get().score, 20);
  assert.equal(canFinish(store.getState()), true);
  assert.equal(runner.isAvailable(), true);
  assertWhole(store.getState());

  clock.advance(5000);
  assert.equal(score.get().moves, 2, 'the stopped run does not move again');

  assert.equal(runner.start(), true);
  clock.advanceToIdle();
  assert.equal(isWon(store.getState()), true);
  assert.equal(score.get().moves, cardsLeft);
  assert.equal(score.get().score, cardsLeft * 10);
  assert.equal(stats.get().played, 1);
  assert.equal(stats.get().won, 1);
});

test('undo and redo after a completed finish rewind and restore cards without restarting', () => {
  const startState = reverseFinishable(2, 1);
  const cardsLeft = startState.tableau.flat().length;
  const { store, history, score, runner, clock } = worldWithGame(startState);

  assert.equal(runner.start(), true);
  clock.advanceToIdle();
  assert.equal(isWon(store.getState()), true);

  const won = store.getState();
  assert.equal(history.undo(), true);
  assert.equal(isWon(store.getState()), false);
  assert.equal(canFinish(store.getState()), true);
  assert.equal(runner.isRunning(), false);
  assert.equal(clock.pendingTimeouts(), 0);
  assert.equal(score.get().moves, cardsLeft - 1);
  assertWhole(store.getState());

  assert.equal(history.redo(), true);
  assert.equal(store.getState(), won);
  assert.equal(runner.isRunning(), false);
  assert.equal(clock.pendingTimeouts(), 0);
});

test('a new game, a load or a manual move during the run stops it', () => {
  const startState = reverseFinishable(2, 1);
  const step = finishStepMs(startState.tableau.flat().length);

  {
    const { store, runner, clock } = worldWithGame(startState);
    runner.start();
    clock.advance(step * 2);
    store.newGame({ seed: 77, drawCount: 1 });
    assert.equal(runner.isRunning(), false);
    assert.equal(clock.pendingTimeouts(), 0);
    assert.deepEqual(store.getState(), deal({ seed: 77, drawCount: 1 }));
    assertWhole(store.getState());
    clock.advance(5000);
    assert.deepEqual(store.getState(), deal({ seed: 77, drawCount: 1 }));
  }

  {
    const { store, runner, clock } = worldWithGame(startState);
    runner.start();
    clock.advance(step * 2);
    const manual = nextFinishMove(store.getState());
    assert.equal(store.dispatch(manual).ok, true);
    assert.equal(runner.isRunning(), false);
    assert.equal(clock.pendingTimeouts(), 0);
    const after = store.getState();
    clock.advance(5000);
    assert.equal(store.getState(), after);
    assertWhole(after);
  }

  {
    const { store, runner, clock } = worldWithGame(startState);
    runner.start();
    clock.advance(step * 2);
    const loaded = deal({ seed: 5, drawCount: 3 });
    store.replace(loaded, { cause: 'load' });
    assert.equal(runner.isRunning(), false);
    assert.equal(clock.pendingTimeouts(), 0);
    assert.deepEqual(store.getState(), loaded);
    clock.advance(5000);
    assert.deepEqual(store.getState(), loaded);
  }
});

test('reloading in the middle resumes the same cards, score and history without starting itself', () => {
  const startState = reverseFinishable(123, 1);
  const cardsLeft = startState.tableau.flat().length;
  const step = finishStepMs(cardsLeft);
  const storage = fakeStorage();
  const first = worldWithGame(startState, { storage });

  first.runner.start();
  first.clock.advance(step * 3);
  const midState = first.store.getState();
  assert.equal(first.score.get().moves, 3);
  assert.equal(first.score.get().score, 30);

  const saved = load('game', storage);
  assert.deepEqual(saved.state, midState);
  assert.equal(saved.history.undo.length, 3);
  assert.equal(saved.score.moves, 3);
  assert.equal(saved.score.score, 30);
  assert.deepEqual(saved.counted, { played: true, won: false });

  const second = openWorld(storage);
  assert.equal(second.persistence.resume(), true);
  assert.deepEqual(second.store.getState(), midState);
  assert.equal(second.score.get().moves, 3);
  assert.equal(second.score.get().score, 30);
  assert.equal(second.history.canUndo(), true);
  assert.equal(second.history.canRedo(), false);
  assert.equal(second.runner.isRunning(), false);
  assert.equal(second.clock.pendingTimeouts(), 0);
  assert.equal(second.runner.isAvailable(), true);

  // The reloaded undo history still walks back through the auto-finish moves.
  assert.equal(second.history.undo(), true);
  assert.equal(second.score.get().moves, 2);
  assert.equal(second.score.get().score, 20);
  assert.equal(canFinish(second.store.getState()), true);
  assert.equal(second.history.redo(), true);
  assert.deepEqual(second.store.getState(), midState);

  assert.equal(second.runner.start(), true);
  second.clock.advanceToIdle();
  assert.equal(isWon(second.store.getState()), true);
  assert.equal(second.score.get().moves, cardsLeft);
  assert.equal(second.score.get().score, cardsLeft * 10);
  assert.equal(second.stats.get().played, 1);
  assert.equal(second.stats.get().won, 1);
  const after = load('game', storage);
  assert.equal(isWon(after.state), true);
  assert.deepEqual(after.counted, { played: true, won: true });
});

test('reduced motion steps through all the states without waiting', () => {
  const startState = reverseFinishable(123, 1);
  const cardsLeft = startState.tableau.flat().length;
  const { store, score, runner, clock } = worldWithGame(startState, {
    reducedMotion: () => true,
  });

  assert.equal(runner.start(), true);
  const finishedAt = clock.advanceToIdle();
  assert.equal(finishedAt, 0);
  assert.equal(isWon(store.getState()), true);
  assert.equal(score.get().moves, cardsLeft);
  assert.equal(clock.pendingTimeouts(), 0);
});

test('the Finish button colours come from the theme custom properties', () => {
  const css = readFileSync(fileURLToPath(new URL('../css/finish.css', import.meta.url)), 'utf8');
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(rules, /#[0-9a-f]{3,8}\b/i, 'no fixed hex colours');
  assert.doesNotMatch(rules, /\brgba?\(/i, 'no fixed rgb colours');
  for (const name of ['--highlight', '--highlight-ink', '--win-shadow', '--drop-hover-ring']) {
    assert.match(rules, new RegExp(`var\\(${name}\\)`), name);
  }
});

function fakeElement(tag) {
  const classes = new Set();
  const attributes = new Map();
  const listeners = new Map();
  const element = {
    tagName: tag.toUpperCase(),
    children: [],
    hidden: false,
    disabled: false,
    type: '',
    className: '',
    textContent: '',
    title: '',
    parentElement: null,
    classList: {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      contains: (name) => classes.has(name),
      toggle(name, force) {
        const on = force === undefined ? !classes.has(name) : Boolean(force);
        if (on) classes.add(name);
        else classes.delete(name);
        return on;
      },
    },
    append(...nodes) {
      for (const node of nodes) {
        node.parentElement = element;
        element.children.push(node);
      }
    },
    contains(node) {
      return node === element || element.children.some((child) => child.contains?.(node));
    },
    setAttribute(name, value) {
      attributes.set(name, String(value));
    },
    getAttribute(name) {
      return attributes.has(name) ? attributes.get(name) : null;
    },
    removeAttribute(name) {
      attributes.delete(name);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    fire(type, event = {}) {
      for (const fn of listeners.get(type) ?? []) fn(event);
    },
    closest() {
      return null;
    },
  };
  return element;
}

function finishDom() {
  const titleBox = fakeElement('div');
  const heading = fakeElement('h1');
  const toolbar = fakeElement('header');
  const table = fakeElement('main');
  const body = fakeElement('body');
  titleBox.append(heading);
  toolbar.children.push(titleBox, fakeElement('button'));
  heading.closest = (selector) => (selector === '.toolbar-title' ? titleBox : null);
  toolbar.querySelector = (selector) => (selector === 'h1' ? heading : null);
  table.closest = (selector) => (selector === '.table' ? table : null);

  const buttons = [];
  const listeners = new Map();
  const document = {
    body,
    createElement(tag) {
      const element = fakeElement(tag);
      if (tag === 'button') buttons.push(element);
      return element;
    },
    querySelector(selector) {
      if (selector === '.toolbar') return toolbar;
      if (selector === '.table') return table;
      return null;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    fire(type, event) {
      for (const fn of listeners.get(type) ?? []) fn(event);
    },
  };
  return { titleBox, heading, toolbar, table, body, buttons, document, listeners };
}

function withFinish(game, run) {
  const dom = finishDom();
  const hadDocument = 'document' in globalThis;
  const previousDocument = globalThis.document;
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  globalThis.document = dom.document;
  globalThis.setTimeout = () => 1;
  globalThis.clearTimeout = () => {};
  let finish;
  try {
    finish = installFinish(game);
    return run({ ...dom, finish });
  } finally {
    if (hadDocument) globalThis.document = previousDocument;
    else delete globalThis.document;
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
}

test('the Finish button lives in the toolbar title, hidden until the board can finish', () => {
  const store = createStore();
  const announced = [];
  const game = { store, announce: (text) => announced.push(text) };
  const near = reverseFinishable(2, 1);

  withFinish(game, ({ titleBox, heading, table, buttons, document, finish }) => {
    assert.equal(buttons.length, 1);
    const button = buttons[0];
    assert.equal(titleBox.children.includes(button), true, 'the button sits in the toolbar title');
    assert.equal(table.children.includes(button), false, 'the button is no longer below the board');
    assert.equal(button.hidden, true, 'hidden before the first deal');

    store.replace(near, { cause: 'load' });
    assert.equal(button.hidden, false);
    assert.equal(button.textContent, 'Finish');
    assert.equal(button.disabled, false);
    assert.equal(button.getAttribute('aria-label'), 'Finish the game automatically');
    assert.equal(button.getAttribute('aria-keyshortcuts'), 'A');
    assert.equal(button.title, 'Finish the game automatically (A)');
    assert.equal(heading.classList.contains('is-finish-ready'), true);

    // Clicking starts the run and keeps the Finishing… state.
    button.fire('click');
    assert.equal(finish.isRunning(), true);
    assert.equal(button.textContent, 'Finishing…');
    assert.equal(button.disabled, true);
    assert.equal(button.getAttribute('aria-busy'), 'true');
    assert.equal(heading.classList.contains('is-finish-ready'), true);

    // Escape still stops the run and gives the title back to the heading's text.
    let prevented = false;
    document.fire('keydown', {
      key: 'Escape',
      repeat: false,
      defaultPrevented: false,
      isComposing: false,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      target: fakeElement('body'),
      preventDefault() { prevented = true; },
    });
    assert.equal(prevented, true);
    assert.equal(finish.isRunning(), false);
    assert.equal(button.textContent, 'Finish');
    assert.equal(button.getAttribute('aria-busy'), null);
    assert.equal(announced.includes('Finish stopped.'), true);

    // The A key still starts it.
    let keyPrevented = false;
    document.fire('keydown', {
      key: 'a',
      repeat: false,
      defaultPrevented: false,
      isComposing: false,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      target: fakeElement('body'),
      preventDefault() { keyPrevented = true; },
    });
    assert.equal(keyPrevented, true);
    assert.equal(finish.isRunning(), true);
    finish.stop();

    store.newGame({ seed: 5, drawCount: 1 });
    assert.equal(button.hidden, true);
    assert.equal(heading.classList.contains('is-finish-ready'), false);
  });
});

test('the Finish button is out of flow over the title, so the toolbar cannot change size', () => {
  const css = readFileSync(fileURLToPath(new URL('../css/finish.css', import.meta.url)), 'utf8');
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const buttonRule = rules.match(/\.finish-button\s*\{([^}]*)\}/)[1];
  assert.match(buttonRule, /position:\s*absolute/, 'out of the toolbar flow');
  assert.match(buttonRule, /width:\s*max-content/, 'never wraps its label');
  assert.match(rules, /\.toolbar-title\s*\{[^}]*position:\s*relative/s, 'anchored to the title');
  assert.match(rules, /\.finish-button\[hidden\]\s*\{[^}]*display:\s*none/s);
  assert.match(rules, /h1\.is-finish-ready/, 'the title fades while the button shows');
  assert.match(rules, /:root\[data-theme\][^{]*is-finish-ready[^{]*\{[^}]*color:\s*transparent/s);
  assert.doesNotMatch(rules, /h1\s+\.finish-button/, 'theme rules reach the button as a sibling of the heading');
  assert.match(rules, /\.finish-button:active:not\(:disabled\)\s*\{[^}]*translateY\(-50%\)/s, 'pressing keeps it centred');
  assert.doesNotMatch(rules, /infinite/i, 'nothing flashes');

  const html = readFileSync(fileURLToPath(new URL('../index.html', import.meta.url)), 'utf8');
  assert.match(html, /<div class="toolbar-title"><h1>Klondike<\/h1><\/div>/);
});
