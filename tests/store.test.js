import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../js/store.js';
import { createHistory } from '../js/history/history.js';
import { deal } from '../js/rules/deal.js';
import { legalMoves } from '../js/rules/moves.js';

function watched() {
  const store = createStore();
  const changes = [];
  store.subscribe((c) => changes.push(c));
  return { store, changes };
}

test('a new game, a move and an illegal move', () => {
  const { store, changes } = watched();
  assert.equal(store.getState(), null);
  assert.equal(store.dispatch({ type: 'draw' }).ok, false);
  assert.equal(changes.length, 0);

  store.newGame({ seed: 1, drawCount: 3 });
  const first = store.getState();
  assert.deepEqual(changes[0], { cause: 'new', move: null, state: first, previous: null });

  assert.deepEqual(store.dispatch({ type: 'draw' }), { ok: true });
  assert.deepEqual(changes[1].move, { type: 'draw' });
  assert.equal(changes[1].cause, 'move');
  assert.equal(changes[1].previous, first);
  assert.equal(changes[1].state, store.getState());
  assert.equal(first.waste.length, 0);

  const before = store.getState();
  assert.deepEqual(store.dispatch({ type: 'recycle' }), { ok: false, reason: 'The stock is not empty yet.' });
  assert.equal(store.getState(), before);
  assert.equal(changes.length, 2);
});

test('nobody can change the state but the store', () => {
  const { store } = watched();
  store.newGame({ seed: 1 });
  assert.throws(() => { store.getState().drawCount = 3; }, TypeError);
  assert.throws(() => store.getState().stock.pop(), TypeError);
  assert.throws(() => { store.getState().tableau[0][0].faceUp = false; }, TypeError);
});

test('subscribers can stop, and one that fails does not stop the others', (t) => {
  const store = createStore();
  const errors = t.mock.method(console, 'error', () => {});
  let calls = 0;
  store.subscribe(() => { throw new Error('broken'); });
  const stop = store.subscribe(() => calls++);
  store.newGame({ seed: 1 });
  stop();
  store.newGame({ seed: 2 });
  assert.equal(calls, 1);
  assert.equal(errors.mock.callCount(), 2);
});

test('when a subscriber makes a move, everyone still hears of the changes in order', () => {
  const store = createStore();
  const heard = [];
  store.subscribe(({ cause }) => { if (cause === 'new') store.dispatch({ type: 'draw' }); });
  store.subscribe(({ cause }) => heard.push(cause));
  store.newGame({ seed: 1 });
  assert.deepEqual(heard, ['new', 'move']);
});

test('replace keeps the object, and refuses a bad state or cause', () => {
  const { store, changes } = watched();
  const state = deal({ seed: 9 });
  store.replace(state, { cause: 'load' });
  assert.equal(store.getState(), state);
  assert.equal(changes[0].cause, 'load');
  assert.throws(() => store.replace({ ...state, stock: [] }, { cause: 'load' }), /missing cards/);
  assert.throws(() => store.replace(state, { cause: 'move' }), /cause/);
  assert.equal(changes.length, 1);
});

test('undo and redo walk back and forth through the very same states', () => {
  const { store, changes } = watched();
  const history = createHistory(store);
  store.newGame({ seed: 3 });
  assert.equal(history.undo(), false);
  const states = [store.getState()];
  for (let i = 0; i < 40; i++) {
    const moves = legalMoves(store.getState());
    store.dispatch(moves[(i * 7) % moves.length]);
    states.push(store.getState());
  }
  for (let i = 39; i >= 0; i--) {
    assert.ok(history.undo());
    assert.equal(store.getState(), states[i]);
    assert.equal(changes.at(-1).cause, 'undo');
  }
  assert.equal(history.canUndo(), false);
  for (let i = 1; i <= 40; i++) {
    assert.ok(history.redo());
    assert.equal(store.getState(), states[i]);
  }
  assert.equal(history.redo(), false);

  history.undo();
  store.dispatch(legalMoves(store.getState())[0]);
  assert.equal(history.canRedo(), false, 'a new move drops the redo list');

  const saved = JSON.parse(JSON.stringify(history.snapshot()));
  store.replace(structuredClone(store.getState()), { cause: 'load' });
  assert.equal(history.canUndo(), false);
  history.restore(saved);
  assert.ok(history.undo());
  assert.deepEqual(store.getState(), states[39]);
});
