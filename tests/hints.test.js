import test from 'node:test';
import assert from 'node:assert/strict';
import { deal } from '../js/rules/deal.js';
import { createRandom } from '../js/rules/cards.js';
import { applyMove, isLegalMove, legalMoves } from '../js/rules/moves.js';
import { isWon } from '../js/rules/win.js';
import { findHint, findHints, createHintTracker, trackHistoryChange } from '../js/history/hints.js';
import { createHistory } from '../js/history/history.js';
import { createStore } from '../js/store.js';
import { move, position } from './helpers.js';

const key = (m) => JSON.stringify(m);

function scrambleHidden(state, random) {
  const hidden = [];
  for (const pile of [state.stock, state.waste, ...state.foundations, ...state.tableau]) {
    for (const card of pile) if (!card.faceUp) hidden.push(card);
  }
  for (let i = hidden.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [hidden[i], hidden[j]] = [hidden[j], hidden[i]];
  }
  let next = 0;
  const fill = (pile) => pile.map((card) => (card.faceUp ? { ...card } : { ...hidden[next++] }));
  return {
    ...state,
    stock: fill(state.stock),
    waste: fill(state.waste),
    foundations: state.foundations.map(fill),
    tableau: state.tableau.map(fill),
  };
}

test('every hint in random play is legal, and hidden cards and stock order do not change it', () => {
  let hints = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const random = createRandom(seed + 500);
    let state = deal({ seed, drawCount: seed % 2 ? 1 : 3 });
    for (let step = 0; step < 25; step++) {
      const legal = legalMoves(state);
      if (!legal.length) break;

      const list = findHints(state);
      assert.equal(new Set(list.map(key)).size, list.length, 'no duplicate hints');
      for (const hint of list) assert.ok(isLegalMove(state, hint), `${key(hint)} must be legal`);
      const scrambled = scrambleHidden(state, random);
      assert.deepEqual(findHints(scrambled), list, 'hidden cards and stock order must not matter');

      const hint = findHint(state);
      if (hint) {
        assert.equal(isLegalMove(state, hint), true);
        hints++;
      }

      const cardMoves = legal.filter((m) => m.type === 'move');
      const pool = cardMoves.length && random() < 0.65 ? cardMoves : legal;
      state = applyMove(state, pool[Math.floor(random() * pool.length)]);
    }
  }
  assert.ok(hints > 100, `only ${hints} hints were checked`);
});

test('a move that turns over a face-down card beats column moves and drawing', () => {
  const state = position({
    stock: 'S2',
    tableau: ['-H4 D8 S7', 'C9'],
  });
  const hint = findHint(state);
  assert.deepEqual(hint, move('tableau-0', 'tableau-1', 2));
  const all = findHints(state);
  assert.equal(key(all[0]), key(hint));
});

test('a safe foundation build beats useful column moves and drawing', () => {
  const state = position({
    stock: 'S2',
    waste: 'H8',
    foundations: ['H1'],
    tableau: ['H2', '-C5 C9', 'D8'],
  });
  assert.equal(key(findHint(state)), key(move('tableau-0', 'foundation-0')));
});

test('turning a card into a foundation is the first hint', () => {
  const state = position({
    stock: 'S2',
    waste: 'D6',
    foundations: ['H1'],
    tableau: ['-C9 H2', 'C7'],
  });
  assert.equal(key(findHint(state)), key(move('tableau-0', 'foundation-0')));
});

test('a useful column move beats drawing, and a draw is the last resort', () => {
  const withMove = position({ stock: 'S2', waste: 'D8', tableau: ['C9'] });
  assert.equal(key(findHint(withMove)), key(move('waste', 'tableau-0')));

  const onlyDraw = position({ stock: 'S2', tableau: ['C9'] });
  assert.deepEqual(findHint(onlyDraw), { type: 'draw' });
});

test('recycling is suggested when the stock is empty and the waste is not', () => {
  const state = position({ waste: 'S2' });
  assert.deepEqual(findHint(state), { type: 'recycle' });
});

test('foundation-to-tableau, king shuffles and equivalent-base shuffles are pointless', () => {
  const foundationBack = position({ foundations: ['H1'], tableau: ['S2'] });
  assert.ok(legalMoves(foundationBack).some((m) => m.type === 'move' && m.from === 'foundation-0'));
  assert.equal(findHint(foundationBack), null);

  const kings = position({ tableau: ['S13', 'H13'] });
  assert.ok(legalMoves(kings).some((m) => m.type === 'move'));
  assert.equal(findHint(kings), null);

  const shuffle = position({ tableau: ['S7', 'C7 D6'] });
  assert.ok(legalMoves(shuffle).some((m) => key(m) === key(move('tableau-1', 'tableau-0'))));
  assert.equal(findHints(shuffle).some((m) => key(m) === key(move('tableau-1', 'tableau-0'))), false);

  const freesBase = position({ waste: 'H6', tableau: ['S7', 'C7 D6'] });
  assert.equal(findHints(freesBase).some((m) => key(m) === key(move('tableau-1', 'tableau-0'))), true);
});

test('emptying a column into another column is useful', () => {
  const state = position({ tableau: ['H8', 'C7 D6'] });
  assert.deepEqual(findHint(state), move('tableau-1', 'tableau-0', 2));
});

test('a foundation move that would strand a visible card is not suggested', () => {
  const state = position({
    foundations: ['H1 H2 H3 H4'],
    tableau: ['H5', 'C4'],
  });
  const hints = findHints(state);
  assert.equal(
    hints.some((m) => m.type === 'move' && m.to === 'foundation-0' && m.from === 'tableau-0'),
    false,
  );
  assert.equal(key(hints[0]), key(move('tableau-1', 'tableau-0')));
});

test('hints answer no useful move plainly with an empty list', () => {
  assert.deepEqual(findHints(position({ tableau: ['S13', 'H13'] })), []);
  assert.equal(findHint(null), null);
});

function followHints(state, drawCount, maxSteps = 1000) {
  const tracker = createHintTracker(state);
  let current = state;
  const path = [current];
  let steps = 0;
  while (steps < maxSteps) {
    if (isWon(current)) return { outcome: 'won', steps, state: current, path };
    const list = tracker.hints(current);
    if (!list.length) return { outcome: 'stopped', steps, state: current, path };
    for (const hint of list) assert.ok(isLegalMove(current, hint), `${key(hint)} must be legal`);
    const next = applyMove(current, list[0]);
    tracker.record(current, list[0], next);
    current = next;
    path.push(current);
    steps++;
  }
  return { outcome: 'max', steps, state: current, path };
}

test('following hints ends every game in 50 seeds of each draw setting, without loops', () => {
  const wins = {};
  const results = new Map();
  for (const drawCount of [1, 3]) {
    wins[drawCount] = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const result = followHints(deal({ seed, drawCount }), drawCount);
      assert.notEqual(result.outcome, 'max', `seed ${seed}, draw ${drawCount} looped`);
      assert.ok(result.steps <= 300, `seed ${seed}, draw ${drawCount} took ${result.steps} steps`);
      if (result.outcome === 'won') wins[drawCount]++;
      results.set(`${drawCount}:${seed}`, result);
    }
  }
  assert.equal(results.get('1:1').outcome, 'won', 'seed 1 draw one should still win');
  assert.equal(results.get('3:1').outcome, 'stopped', 'seed 1 draw three ends at a no-move position');
  assert.equal(results.get('1:6').outcome, 'stopped', 'seed 6 draw one ends at a no-move position');
  assert.equal(results.get('3:6').outcome, 'stopped', 'seed 6 draw three ends at a no-move position');
  assert.ok(results.get('3:6').steps >= 21, 'draw three did not give up before the next full pass');
  assert.ok(wins[1] >= 13, `draw one won only ${wins[1]} of 50, no better than before`);
  assert.ok(wins[3] >= 4, `draw three won only ${wins[3]} of 50, no better than before`);
  assert.ok(wins[1] + wins[3] > 0);
});

test('the tracker blocks moving back to a position already seen since progress', () => {
  const state = position({
    stock: 'S2',
    tableau: [
      'H13 S12 H11 C10 D9 C8 D7 C6 D5 C4 D3',
      'D13 C12 D11 S10 H9',
      '',
      '',
      'S8 H7 S6',
    ],
  });
  const tracker = createHintTracker(state);
  const forward = move('tableau-0', 'tableau-1', 6);
  assert.ok(tracker.hints(state).some((hint) => key(hint) === key(forward)));
  const after = applyMove(state, forward);
  tracker.record(state, forward, after);
  const next = tracker.hints(after);
  assert.equal(next.some((hint) => key(hint) === key(move('tableau-1', 'tableau-0', 6))), false);
  assert.ok(next.some((hint) => key(hint) === key(move('tableau-4', 'tableau-0', 3))));
});

test('a full stock pass with no card move ends the hints, without suggesting a recycle', () => {
  for (const drawCount of [1, 3]) {
    const start = position({ drawCount, stock: 'C2 D3 H4 S5' });
    const result = followHints(start, drawCount);
    assert.equal(result.outcome, 'stopped');
    assert.equal(result.state.stock.length, 0);
    assert.ok(result.state.waste.length > 0);
    assert.equal(result.steps, drawCount === 1 ? 4 : 2);
    assert.equal(result.path.some((state, i) => i > 0 && state.stock.length > result.path[i - 1].stock.length), false);
  }
});

test('draw three plays a waste card and still runs through the changed next pass', () => {
  const start = position({
    drawCount: 3,
    stock: 'H10 H12 C10 D11 S10 H9',
    waste: 'C9 S2',
    tableau: ['D3'],
  });
  const result = followHints(start, 3, 50);
  assert.equal(result.outcome, 'stopped');
  assert.deepEqual(result.path[1].tableau[0].at(-1), { id: 'S2', suit: 'spades', rank: 2, faceUp: true });
  const moves = result.path.slice(0, -1).map((state, i) => {
    const before = state;
    const after = result.path[i + 1];
    if (before.stock.length > after.stock.length) return 'draw';
    if (!before.stock.length && after.stock.length) return 'recycle';
    return 'move';
  });
  assert.equal(moves[0], 'move');
  const recycleAt = moves.indexOf('recycle');
  assert.ok(recycleAt > 0);
  assert.ok(moves.slice(recycleAt + 1).includes('draw'), 'draws continue after the recycle');
  assert.equal(result.state.stock.length, 0);
  assert.equal(result.state.waste.length, 7);
});

test('tracker memory follows undo, redo and history snapshot restore', () => {
  const store = createStore();
  const history = createHistory(store);
  const tracker = createHintTracker();
  store.subscribe((change) => trackHistoryChange(tracker, change));
  store.newGame({ seed: 6, drawCount: 3 });

  const states = [store.getState()];
  const hintLists = [];
  for (let i = 0; i < 25; i++) {
    const list = tracker.hints(store.getState());
    if (!list.length) break;
    hintLists.push(list);
    assert.deepEqual(store.dispatch(list[0]), { ok: true });
    states.push(store.getState());
  }
  assert.ok(states.length > 20);
  const finalHints = tracker.hints(store.getState());

  for (let i = states.length - 2; i >= 0; i--) {
    assert.equal(history.undo(), true);
    assert.deepEqual(tracker.hints(store.getState()), hintLists[i], `undo to ${i}`);
  }
  for (let i = 1; i < states.length; i++) {
    assert.equal(history.redo(), true);
    assert.deepEqual(
      tracker.hints(store.getState()),
      i === states.length - 1 ? finalHints : hintLists[i],
      `redo to ${i}`,
    );
  }

  history.undo();
  history.undo();
  const savedState = store.getState();
  const savedHistory = history.snapshot();
  const savedHints = tracker.hints(savedState);
  assert.deepEqual(Object.keys(savedHistory).sort(), ['redo', 'undo']);

  store.newGame({ seed: 1 });
  assert.equal(history.canUndo(), false);
  store.replace(savedState, { cause: 'load' });
  history.restore(savedHistory);
  tracker.rebuild(savedHistory.undo, store.getState());
  assert.deepEqual(tracker.hints(store.getState()), savedHints);

  const restoredIndex = states.length - 3;
  for (let i = restoredIndex + 1; i < states.length; i++) {
    assert.equal(history.redo(), true);
    assert.deepEqual(
      tracker.hints(store.getState()),
      i === states.length - 1 ? finalHints : hintLists[i],
      `redo after restore to ${i}`,
    );
  }
});

test('tracker hints ignore hidden cards and stock order after play', () => {
  const random = createRandom(777);
  let state = deal({ seed: 7, drawCount: 3 });
  const tracker = createHintTracker(state);
  for (let i = 0; i < 12; i++) {
    const hint = tracker.hints(state)[0];
    if (!hint) break;
    const next = applyMove(state, hint);
    tracker.record(state, hint, next);
    state = next;
  }
  const scrambled = scrambleHidden(state, random);
  assert.deepEqual(tracker.hints(scrambled), tracker.hints(state));
});

test('a restored position with no hint memory still finishes without looping', () => {
  const mid = followHints(deal({ seed: 6, drawCount: 3 }), 3).path[12];
  const tracker = createHintTracker(mid);
  let state = mid;
  let steps = 0;
  while (steps < 500) {
    if (isWon(state)) break;
    const list = tracker.hints(state);
    if (!list.length) break;
    const next = applyMove(state, list[0]);
    tracker.record(state, list[0], next);
    state = next;
    steps++;
  }
  assert.ok(steps < 500, 'a fresh tracker at a mid-game position looped');
  assert.equal(tracker.hints(state).length, 0);
  assert.equal(isWon(state), false);
});
