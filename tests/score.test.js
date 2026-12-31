import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeck } from '../js/rules/cards.js';
import { applyMove, isLegalMove, legalMoves } from '../js/rules/moves.js';
import { isWon } from '../js/rules/win.js';
import { createStore } from '../js/store.js';
import { createHistory } from '../js/history/history.js';
import { POINTS, applyScore, scoreFor } from '../js/score/score.js';
import { createTimer, formatTime } from '../js/score/timer.js';
import { installScore } from '../js/score/index.js';
import { assertWhole, move, position, run } from './helpers.js';

// A position with every card that the named piles do not use put face down in the stock.
function whole(rest) {
  const state = position(rest);
  const used = new Set(
    [state.waste, ...state.foundations, ...state.tableau].flat().map((card) => card.id),
  );
  state.stock = createDeck()
    .filter((card) => !used.has(card.id))
    .map((card) => ({ ...card, faceUp: false }));
  return state;
}

function fakeClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    now: () => now,
    setInterval(fn, ms) {
      const id = nextId++;
      timers.set(id, { fn, ms, next: now + ms });
      return id;
    },
    clearInterval(id) {
      timers.delete(id);
    },
    pending: () => timers.size,
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let due = null;
        for (const [id, timer] of timers) {
          if (timer.next <= end && (!due || timer.next < due.at)) {
            due = { id, at: timer.next, timer };
          }
        }
        if (!due) break;
        now = due.at;
        due.timer.next += due.timer.ms;
        due.timer.fn();
      }
      now = end;
    },
  };
}

function fakeElement(tag) {
  return {
    tag,
    className: '',
    attributes: {},
    children: [],
    textContent: '',
    append(...nodes) {
      this.children.push(...nodes);
    },
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    getAttribute(name) {
      return this.attributes[name] ?? null;
    },
  };
}

function fakeDocument() {
  const listeners = new Map();
  const doc = {
    hidden: false,
    createElement: (tag) => fakeElement(tag),
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    setHidden(value) {
      doc.hidden = value;
      for (const fn of listeners.get('visibilitychange') ?? []) fn();
    },
  };
  return doc;
}

function findAll(root, predicate, found = []) {
  if (predicate(root)) found.push(root);
  for (const child of root.children ?? []) findAll(child, predicate, found);
  return found;
}

function setup() {
  const clock = fakeClock();
  const doc = fakeDocument();
  const store = createStore();
  const history = createHistory(store);
  const slot = fakeElement('div');
  const score = installScore(
    { store, slots: { score: slot } },
    {
      now: clock.now,
      setInterval: clock.setInterval,
      clearInterval: clock.clearInterval,
      document: doc,
    },
  );
  return { clock, doc, store, history, slot, score };
}

const freshScore = { score: 0, moves: 0, seconds: 0, started: false, scoreUndo: [], scoreRedo: [] };

test('the scoring table is standard Klondike and all in one place', () => {
  assert.deepEqual(POINTS, {
    toFoundation: 10,
    wasteToColumn: 5,
    turnOver: 5,
    foundationToColumn: -15,
  });
});

test('scoreFor gives the points for each kind of move', () => {
  const wasteToColumn = whole({ waste: 'H2', tableau: ['C3'] });
  const wasteMove = move('waste', 'tableau-0');
  assert.equal(isLegalMove(wasteToColumn, wasteMove), true);
  assert.equal(scoreFor(wasteToColumn, wasteMove), 5);

  const wasteToFoundation = whole({ waste: 'H1' });
  const wasteAce = move('waste', 'foundation-0');
  assert.equal(isLegalMove(wasteToFoundation, wasteAce), true);
  assert.equal(scoreFor(wasteToFoundation, wasteAce), 10);

  const tableauToFoundation = whole({ tableau: ['S1'] });
  const tableauAce = move('tableau-0', 'foundation-0');
  assert.equal(isLegalMove(tableauToFoundation, tableauAce), true);
  assert.equal(scoreFor(tableauToFoundation, tableauAce), 10);

  const turnAndFoundation = whole({ foundations: ['S1'], tableau: ['-H11 S2'] });
  const aceTwo = move('tableau-0', 'foundation-0');
  assert.equal(isLegalMove(turnAndFoundation, aceTwo), true);
  assert.equal(scoreFor(turnAndFoundation, aceTwo), 15, 'foundation +10 and turn over +5');

  const turnOnly = whole({ tableau: ['-S6 S8', 'H9'] });
  const columnMove = move('tableau-0', 'tableau-1');
  assert.equal(isLegalMove(turnOnly, columnMove), true);
  assert.equal(scoreFor(turnOnly, columnMove), 5);

  const backToColumn = whole({ foundations: ['S1 S2'], tableau: ['D3'] });
  const back = move('foundation-0', 'tableau-0');
  assert.equal(isLegalMove(backToColumn, back), true);
  assert.equal(scoreFor(backToColumn, back), -15);

  const plainColumnMove = whole({ tableau: ['S8', 'H9'] });
  assert.equal(scoreFor(plainColumnMove, columnMove), 0);

  const anyState = whole({});
  assert.equal(scoreFor(anyState, { type: 'draw' }), 0);
  assert.equal(scoreFor(anyState, { type: 'recycle' }), 0);
});

test('scoreFor accepts nonsense without throwing', () => {
  assert.equal(scoreFor(null, { type: 'move', from: 'tableau-0', to: 'foundation-0', count: 1 }), 0);
  assert.equal(scoreFor({}, { type: 'move', from: 'nowhere', to: 'foundation-0', count: 1 }), 0);
  assert.equal(scoreFor({}, null), 0);
});

test('the score never drops below zero', () => {
  assert.equal(applyScore(0, -15), 0);
  assert.equal(applyScore(10, -15), 0);
  assert.equal(applyScore(10, 10), 20);
});

test('moves, score, undo and redo follow the store and history', () => {
  const { store, history, score } = setup();
  const state = whole({ tableau: ['S1', 'S2', 'D3'] });
  assertWhole(state);
  store.replace(state, { cause: 'load' });
  score.restore(freshScore);
  assert.deepEqual(score.get(), { score: 0, moves: 0, seconds: 0 });

  assert.equal(store.dispatch(move('tableau-0', 'foundation-0')).ok, true);
  assert.deepEqual(score.get(), { score: 10, moves: 1, seconds: 0 });
  assert.equal(store.dispatch(move('tableau-1', 'foundation-0')).ok, true);
  assert.deepEqual(score.get(), { score: 20, moves: 2, seconds: 0 });
  assert.equal(store.dispatch(move('foundation-0', 'tableau-2')).ok, true);
  assert.deepEqual(score.get(), { score: 5, moves: 3, seconds: 0 });

  assert.equal(history.undo(), true);
  assert.deepEqual(score.get(), { score: 20, moves: 2, seconds: 0 });
  assert.equal(history.undo(), true);
  assert.deepEqual(score.get(), { score: 10, moves: 1, seconds: 0 });
  assert.equal(history.redo(), true);
  assert.deepEqual(score.get(), { score: 20, moves: 2, seconds: 0 });
  assert.equal(history.redo(), true);
  assert.deepEqual(score.get(), { score: 5, moves: 3, seconds: 0 });

  history.undo();
  history.undo();
  history.undo();
  assert.deepEqual(score.get(), { score: 0, moves: 0, seconds: 0 });
  assert.equal(history.canUndo(), false);

  for (let i = 0; i < 3; i++) assert.equal(history.redo(), true);
  assert.deepEqual(score.get(), { score: 5, moves: 3, seconds: 0 });

  history.undo();
  assert.equal(store.dispatch(move('foundation-0', 'tableau-2')).ok, true);
  assert.equal(history.canRedo(), false);
  assert.deepEqual(score.get(), { score: 5, moves: 3, seconds: 0 });
});

test('a penalty clamped at zero does not turn into points when undone', () => {
  const { store, history, score } = setup();
  const state = whole({ foundations: ['S1 S2'], tableau: ['D3'] });
  assertWhole(state);
  store.replace(state, { cause: 'load' });
  score.restore(freshScore);

  assert.equal(store.dispatch(move('foundation-0', 'tableau-0')).ok, true);
  assert.equal(score.get().score, 0, 'never below zero');
  assert.equal(history.undo(), true);
  assert.equal(score.get().score, 0, 'back to the score before the penalty');
  assert.equal(history.redo(), true);
  assert.equal(score.get().score, 0);
});

test('random moves, undos and redos keep the score in step with a replay', () => {
  const { store, history, score } = setup();
  store.newGame({ seed: 42 });
  const initial = store.getState();
  let done = [];
  let undone = [];

  const replay = () => {
    let state = initial;
    let points = 0;
    for (const m of done) {
      points = applyScore(points, scoreFor(state, m));
      state = applyMove(state, m);
    }
    return { score: points, moves: done.length };
  };

  for (let step = 0; step < 60; step++) {
    if (step % 5 === 4 && undone.length) {
      assert.equal(history.redo(), true);
      done.push(undone.pop());
    } else if (step % 4 === 3 && done.length) {
      assert.equal(history.undo(), true);
      undone.push(done.pop());
    } else {
      const moves = legalMoves(store.getState());
      const chosen = moves[(step * 7 + 3) % moves.length];
      assert.equal(store.dispatch(chosen).ok, true);
      done.push(chosen);
      undone = [];
    }
    assert.deepEqual({ score: score.get().score, moves: score.get().moves }, replay(), `step ${step}`);
  }
});

test('the timer counts only while running, and formatTime pads minutes and seconds', () => {
  const clock = fakeClock();
  let ticks = 0;
  const timer = createTimer({
    now: clock.now,
    setInterval: clock.setInterval,
    clearInterval: clock.clearInterval,
    onTick: () => ticks++,
  });

  assert.equal(timer.isRunning(), false);
  clock.advance(5000);
  assert.equal(timer.getSeconds(), 0, 'does not run until started');
  assert.equal(clock.pending(), 0);

  timer.start();
  clock.advance(2500);
  assert.equal(timer.getSeconds(), 2);
  assert.ok(ticks >= 2, 'the display callback ticks');
  assert.equal(clock.pending(), 1);

  timer.stop();
  assert.equal(clock.pending(), 0);
  clock.advance(10000);
  assert.equal(timer.getSeconds(), 2, 'stopped time stands still');

  timer.start();
  clock.advance(1000);
  assert.equal(timer.getSeconds(), 3, 'resuming keeps the earlier seconds');

  timer.reset(125);
  assert.equal(timer.getSeconds(), 125);
  assert.equal(timer.isRunning(), false);
  clock.advance(4000);
  assert.equal(timer.getSeconds(), 125);

  assert.equal(formatTime(0), '00:00');
  assert.equal(formatTime(5), '00:05');
  assert.equal(formatTime(65), '01:05');
  assert.equal(formatTime(6000), '100:00');
  assert.equal(formatTime(-3), '00:00');
});

test('the timer starts with the first move and pauses while the tab is hidden', () => {
  const { clock, doc, store, score, slot } = setup();
  store.newGame({ seed: 0 });
  assert.deepEqual(score.get(), { score: 0, moves: 0, seconds: 0 });

  clock.advance(4000);
  assert.equal(score.get().seconds, 0, 'no time before the first move');
  assert.equal(clock.pending(), 0);

  assert.equal(store.dispatch({ type: 'draw' }).ok, true);
  assert.equal(score.get().moves, 1);
  clock.advance(3000);
  assert.equal(score.get().seconds, 3);

  const timeEl = findAll(slot, (el) => el.className === 'score-value score-value--time')[0];
  assert.equal(timeEl.textContent, '00:03');

  doc.setHidden(true);
  assert.equal(clock.pending(), 0, 'the ticking stops while hidden');
  clock.advance(10000);
  assert.equal(score.get().seconds, 3, 'hidden time is not counted');

  doc.setHidden(false);
  clock.advance(2000);
  assert.equal(score.get().seconds, 5);
  assert.equal(timeEl.textContent, '00:05');
});

test('the timer stops at a win, and undo lets it run until the win is redone', () => {
  const { clock, store, history, score } = setup();
  const beforeWin = whole({
    foundations: [run('S', 13), run('H', 13), run('D', 13), run('C', 12)],
    tableau: ['C13'],
  });
  assertWhole(beforeWin);
  store.replace(beforeWin, { cause: 'load' });
  score.restore({ ...freshScore, score: 100, moves: 10, seconds: 40, started: true, scoreUndo: [] });

  clock.advance(2000);
  assert.equal(score.get().seconds, 42, 'a restored game in progress runs');

  assert.equal(store.dispatch(move('tableau-0', 'foundation-3')).ok, true);
  assert.equal(isWon(store.getState()), true);
  assert.deepEqual(score.get(), { score: 110, moves: 11, seconds: 42 });
  assert.equal(clock.pending(), 0, 'the clock stops at the win');
  clock.advance(6000);
  assert.equal(score.get().seconds, 42);

  assert.equal(history.undo(), true);
  assert.equal(isWon(store.getState()), false);
  assert.deepEqual(score.get(), { score: 100, moves: 10, seconds: 42 });
  clock.advance(2000);
  assert.equal(score.get().seconds, 44, 'undoing the winning move lets the clock run');

  assert.equal(history.redo(), true);
  assert.equal(isWon(store.getState()), true);
  assert.deepEqual(score.get(), { score: 110, moves: 11, seconds: 44 });
  clock.advance(3000);
  assert.equal(score.get().seconds, 44, 'redoing the win stops the clock again');
});

test('a restored game brings back score, moves and time, and undo still works', () => {
  const first = setup();
  first.store.newGame({ seed: 0 });
  first.store.dispatch({ type: 'draw' });
  first.clock.advance(2000);
  assert.equal(
    first.store.dispatch(move('tableau-0', 'foundation-0')).ok,
    true,
  );
  first.clock.advance(3000);
  assert.deepEqual(first.score.get(), { score: 10, moves: 2, seconds: 5 });

  const state = JSON.parse(JSON.stringify(first.store.getState()));
  const historyData = JSON.parse(JSON.stringify(first.history.snapshot()));
  const scoreData = JSON.parse(JSON.stringify(first.score.snapshot()));

  const second = setup();
  second.store.replace(state, { cause: 'load' });
  second.history.restore(historyData);
  second.score.restore(scoreData);
  assert.deepEqual(second.score.get(), { score: 10, moves: 2, seconds: 5 });
  assert.equal(second.history.canUndo(), true);

  second.clock.advance(2000);
  assert.deepEqual(second.score.get(), { score: 10, moves: 2, seconds: 7 });

  assert.equal(second.history.undo(), true);
  assert.deepEqual(second.score.get(), { score: 0, moves: 1, seconds: 7 });
  assert.equal(second.history.redo(), true);
  assert.deepEqual(second.score.get(), { score: 10, moves: 2, seconds: 7 });
});

test('a restored won game does not start the clock again', () => {
  const won = whole({
    foundations: [run('S', 13), run('H', 13), run('D', 13), run('C', 13)],
  });
  assertWhole(won);
  assert.equal(isWon(won), true);

  const { clock, store, score } = setup();
  store.replace(won, { cause: 'load' });
  score.restore({ ...freshScore, score: 500, moves: 60, seconds: 90, started: true });
  assert.deepEqual(score.get(), { score: 500, moves: 60, seconds: 90 });
  assert.equal(clock.pending(), 0);
  clock.advance(5000);
  assert.equal(score.get().seconds, 90);
});

test('new game starts score, moves and the stopped clock from zero', () => {
  const { clock, store, score } = setup();
  store.newGame({ seed: 0 });
  store.dispatch({ type: 'draw' });
  clock.advance(4000);
  assert.equal(score.get().seconds, 4);

  store.newGame({ seed: 1 });
  assert.deepEqual(score.get(), { score: 0, moves: 0, seconds: 0 });
  assert.equal(clock.pending(), 0);
  clock.advance(5000);
  assert.equal(score.get().seconds, 0, 'the new game waits for its first move');
});

test('the display uses separate padded values and no live region', () => {
  const { store, score, slot } = setup();
  store.newGame({ seed: 0 });
  assert.equal(score.get().moves, 0);

  const labels = findAll(slot, (el) => el.className === 'score-label').map((el) => el.textContent);
  assert.deepEqual(labels, ['Score', 'Moves', 'Time']);
  assert.deepEqual(
    findAll(slot, (el) => el.className?.startsWith('score-value')).map((el) => el.textContent),
    ['0', '0', '00:00'],
  );
  assert.equal(findAll(slot, (el) => el.getAttribute?.('aria-live')).length, 0);

  const panel = findAll(slot, (el) => el.className === 'score-panel')[0];
  assert.equal(panel.getAttribute('role'), 'group');
});
