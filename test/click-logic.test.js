import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveClick } from '../js/input/click-logic.js';
import { move, position } from './helpers.js';

const state = position({
  stock: '-S1', waste: 'C4 H8', foundations: ['D1'],
  tableau: ['-S2 S10 H9 S8', 'D9', 'D11', 'S9', ''],
});
const at = (pile, index = null) => ({ pile, index });

test('the stock draws, recycles, or does nothing', () => {
  assert.deepEqual(resolveClick(state, null, at('stock', 0)), { move: { type: 'draw' } });
  assert.deepEqual(resolveClick(position({ waste: 'S1' }), null, at('stock')), { move: { type: 'recycle' } });
  assert.deepEqual(resolveClick(position(), null, at('stock')), { selection: null });
});

test('the first click picks up a card and those on it', () => {
  assert.deepEqual(resolveClick(state, null, at('tableau-0', 2)), { selection: { pile: 'tableau-0', count: 2 } });
  assert.deepEqual(resolveClick(state, null, at('waste', 0)), { selection: { pile: 'waste', count: 1 } });
  assert.deepEqual(resolveClick(state, null, at('foundation-0', 0)), { selection: { pile: 'foundation-0', count: 1 } });
  for (const nothing of [at('tableau-0', 0), at('tableau-4'), at('foundation-1'), at('tableau-0')]) {
    assert.deepEqual(resolveClick(state, null, nothing), { selection: null });
  }
});

test('the second click puts the cards down', () => {
  assert.deepEqual(resolveClick(state, { pile: 'waste', count: 1 }, at('tableau-3', 0)), { move: move('waste', 'tableau-3') });
  assert.deepEqual(resolveClick(state, { pile: 'tableau-0', count: 3 }, at('tableau-2', 0)), { move: move('tableau-0', 'tableau-2', 3) });
});

test('the same card again puts it back; another in the column changes the choice', () => {
  const picked = { pile: 'tableau-0', count: 2 };
  assert.deepEqual(resolveClick(state, picked, at('tableau-0', 2)), { selection: null });
  assert.deepEqual(resolveClick(state, picked, at('tableau-0', 3)), { selection: { pile: 'tableau-0', count: 1 } });
});

test('an illegal destination gives the reason and picks up the card clicked', () => {
  const result = resolveClick(state, { pile: 'waste', count: 1 }, at('tableau-1', 0));
  assert.deepEqual(result.selection, { pile: 'tableau-1', count: 1 });
  assert.match(result.reason, /next lower card/);
  assert.equal(resolveClick(state, { pile: 'waste', count: 1 }, at('tableau-4')).selection, null);
});
