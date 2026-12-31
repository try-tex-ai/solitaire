import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../js/store.js';
import { createHistory } from '../js/history/history.js';
import { createRandom, SUITS, RANKS } from '../js/rules/cards.js';
import { legalMoves } from '../js/rules/moves.js';
import { isWon } from '../js/rules/win.js';

function playRandom(store, seed, steps) {
  const random = createRandom(seed);
  const states = [store.getState()];
  for (let i = 0; i < steps; i++) {
    const moves = legalMoves(store.getState());
    if (!moves.length) break;
    const cardMoves = moves.filter((move) => move.type === 'move');
    const pool = cardMoves.length && random() < 0.65 ? cardMoves : moves;
    const chosen = pool[Math.floor(random() * pool.length)];
    const result = store.dispatch(chosen);
    assert.equal(result.ok, true);
    states.push(store.getState());
  }
  return states;
}

test('draws and recycling are undoable and redoable', () => {
  const store = createStore();
  const history = createHistory(store);
  store.newGame({ seed: 5, drawCount: 1 });
  const states = [store.getState()];
  while (store.getState().stock.length) {
    assert.equal(store.dispatch({ type: 'draw' }).ok, true);
    states.push(store.getState());
  }
  assert.equal(store.dispatch({ type: 'recycle' }).ok, true);
  states.push(store.getState());
  assert.equal(store.getState().waste.length, 0);
  assert.equal(store.dispatch({ type: 'draw' }).ok, true);
  states.push(store.getState());

  for (let i = states.length - 2; i >= 0; i--) {
    assert.equal(history.undo(), true);
    assert.equal(store.getState(), states[i]);
  }
  assert.equal(history.canUndo(), false);
  for (let i = 1; i < states.length; i++) {
    assert.equal(history.redo(), true);
    assert.equal(store.getState(), states[i]);
  }
  assert.equal(history.canRedo(), false);
});

test('a new move clears redo, and a new game clears both', () => {
  const store = createStore();
  const history = createHistory(store);
  store.newGame({ seed: 6 });
  store.dispatch({ type: 'draw' });
  store.dispatch({ type: 'draw' });
  assert.equal(history.undo(), true);
  assert.equal(history.canRedo(), true);
  assert.equal(history.canUndo(), true);

  store.dispatch({ type: 'draw' });
  assert.equal(history.canRedo(), false);
  assert.equal(history.redo(), false);
  assert.equal(history.canUndo(), true);

  history.undo();
  assert.equal(history.canRedo(), true);
  store.newGame({ seed: 7 });
  assert.equal(history.canUndo(), false);
  assert.equal(history.canRedo(), false);
  assert.equal(history.undo(), false);
  assert.equal(history.redo(), false);
});

test('undoing a long random game step by step gives back each earlier state, and redo returns to the end', () => {
  for (const { seed, drawCount, steps } of [
    { seed: 11, drawCount: 1, steps: 300 },
    { seed: 23, drawCount: 3, steps: 300 },
  ]) {
    const store = createStore();
    const history = createHistory(store);
    store.newGame({ seed, drawCount });
    const states = playRandom(store, seed + 100, steps);
    assert.ok(states.length > 150, `only ${states.length} states for seed ${seed}`);
    const end = store.getState();

    for (let i = states.length - 2; i >= 0; i--) {
      assert.equal(history.undo(), true);
      assert.equal(store.getState(), states[i]);
      assert.equal(history.canRedo(), true);
    }
    assert.equal(history.canUndo(), false);
    assert.equal(history.undo(), false);
    assert.equal(store.getState(), states[0]);
    assert.equal(JSON.stringify(store.getState()), JSON.stringify(states[0]));

    for (let i = 1; i < states.length; i++) {
      assert.equal(history.redo(), true);
      assert.equal(store.getState(), states[i]);
    }
    assert.equal(history.canRedo(), false);
    assert.equal(history.redo(), false);
    assert.equal(store.getState(), end);
  }
});

test('a snapshot keeps a long history through JSON and restore', () => {
  const store = createStore();
  const history = createHistory(store);
  store.newGame({ seed: 31, drawCount: 3 });
  const states = playRandom(store, 31, 80);
  history.undo();
  history.undo();
  const savedState = JSON.parse(JSON.stringify(store.getState()));
  const saved = JSON.parse(JSON.stringify(history.snapshot()));

  store.newGame({ seed: 32 });
  assert.equal(history.canUndo(), false);
  assert.equal(history.canRedo(), false);
  store.replace(savedState, { cause: 'load' });
  history.restore(saved);
  assert.equal(history.canUndo(), true);
  assert.equal(history.canRedo(), true);

  history.redo();
  history.redo();
  assert.deepEqual(store.getState(), states.at(-1));
  for (let i = states.length - 2; i >= 0; i--) {
    assert.equal(history.undo(), true);
    assert.deepEqual(store.getState(), states[i]);
  }
  assert.equal(history.canUndo(), false);
});

test('the winning move can be undone and redone', () => {
  const store = createStore();
  const history = createHistory(store);
  const nearWon = {
    version: 1,
    seed: 1,
    drawCount: 1,
    stock: [],
    waste: [],
    foundations: SUITS.map((suit) => RANKS
      .filter((rank) => !(suit === 'spades' && rank === 13))
      .map((rank) => ({ id: suit[0].toUpperCase() + rank, suit, rank, faceUp: true }))),
    tableau: [[{ id: 'S13', suit: 'spades', rank: 13, faceUp: true }], [], [], [], [], [], []],
  };
  store.replace(nearWon, { cause: 'load' });
  history.restore({ undo: [], redo: [] });
  assert.deepEqual(store.dispatch({ type: 'move', from: 'tableau-0', to: 'foundation-3', count: 1 }), { ok: true });
  assert.equal(isWon(store.getState()), true);
  assert.equal(history.undo(), true);
  assert.equal(isWon(store.getState()), false);
  assert.equal(history.redo(), true);
  assert.equal(isWon(store.getState()), true);
});
