import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMove, isLegalMove, legalMoves, turnedOverCard, whyIllegal } from '../js/rules/moves.js';
import { getPile } from '../js/rules/piles.js';
import { freeze, ids, move, position, run } from './helpers.js';

const legal = (state, m) => assert.equal(whyIllegal(state, m), null);
function illegal(state, m, reason) {
  assert.match(whyIllegal(state, m) ?? 'legal', reason);
  assert.equal(isLegalMove(state, m), false);
  assert.throws(() => applyMove(state, m), reason);
}

test('draw one takes the top card of the stock', () => {
  const state = freeze(position({ stock: '-S1 -S2 -S3', waste: 'H9' }));
  const next = applyMove(state, { type: 'draw' });
  assert.equal(ids(next.stock), '-S1 -S2');
  assert.equal(ids(next.waste), 'H9 S3');
});

test('draw three turns three cards one after another, so the third is on top', () => {
  const next = applyMove(position({ stock: '-S1 -S2 -S3 -S4', drawCount: 3 }), { type: 'draw' });
  assert.equal(ids(next.stock), '-S1');
  assert.equal(ids(next.waste), 'S4 S3 S2');
});

test('draw three takes what is left when there are fewer than three', () => {
  for (const [stock, waste] of [['-S1 -S2', 'H9 S2 S1'], ['-S1', 'H9 S1']]) {
    const next = applyMove(position({ stock, waste: 'H9', drawCount: 3 }), { type: 'draw' });
    assert.equal(ids(next.stock), '');
    assert.equal(ids(next.waste), waste);
  }
});

test('an empty stock cannot be drawn from', () => {
  illegal(position({ waste: 'S1' }), { type: 'draw' }, /stock is empty/);
});

test('recycling turns the waste over, and the cards come again in the same order', () => {
  for (const drawCount of [1, 3]) {
    const start = position({ stock: '-S1 -S2 -S3 -S4 -S5', drawCount });
    const passes = [];
    let state = start;
    for (let pass = 0; pass < 4; pass++) {
      while (state.stock.length) state = applyMove(state, { type: 'draw' });
      passes.push(ids(state.waste));
      state = applyMove(freeze(state), { type: 'recycle' });
      assert.deepEqual(state, start);
    }
    assert.equal(new Set(passes).size, 1);
  }
});

test('recycling needs an empty stock and some waste', () => {
  illegal(position({ stock: '-S1', waste: 'S2' }), { type: 'recycle' }, /not empty/);
  illegal(position(), { type: 'recycle' }, /no cards/);
});

test('a column takes the next lower card of the other colour', () => {
  const at = (from, to) => position({ waste: from, tableau: [to] });
  for (const [from, to] of [['H7', 'S8'], ['D7', 'C8'], ['S7', 'H8'], ['C1', 'D2'], ['H12', 'C13']]) {
    legal(at(from, to), move('waste', 'tableau-0'));
  }
  for (const [from, to] of [['H7', 'D8'], ['H7', 'H8'], ['S7', 'C8'], ['H7', 'S7'], ['H7', 'S9'], ['H8', 'S7'], ['H13', 'S1']]) {
    illegal(at(from, to), move('waste', 'tableau-0'), /next lower card of the other colour/);
  }
});

test('an empty column takes a king, alone or with a run, and nothing else', () => {
  legal(position({ waste: 'S13' }), move('waste', 'tableau-0'));
  const state = position({ tableau: ['', '-D4 S13 H12 S11', 'H5'] });
  legal(state, move('tableau-1', 'tableau-0', 3));
  illegal(state, move('tableau-1', 'tableau-0', 2), /king/);
  illegal(state, move('tableau-2', 'tableau-0'), /king/);
  illegal(position({ waste: 'H12' }), move('waste', 'tableau-0'), /king/);
});

test('a run moves as one, keeps its order and turns over the card beneath', () => {
  const state = freeze(position({ tableau: ['-C2 -D4 S9 H8 C7', 'D10'] }));
  const next = applyMove(state, move('tableau-0', 'tableau-1', 3));
  assert.equal(ids(next.tableau[0]), '-C2 D4');
  assert.equal(ids(next.tableau[1]), 'D10 S9 H8 C7');
  assert.equal(turnedOverCard(state, move('tableau-0', 'tableau-1', 3)).id, 'D4');
});

test('part of a run may move, and then nothing is turned over', () => {
  const state = position({ tableau: ['-D4 S9 H8 C7', 'S9', 'D8'] });
  const next = applyMove(state, move('tableau-0', 'tableau-1', 2));
  assert.equal(ids(next.tableau[0]), '-D4 S9');
  assert.equal(turnedOverCard(state, move('tableau-0', 'tableau-1', 2)), null);
  assert.equal(ids(applyMove(state, move('tableau-0', 'tableau-2'))[`tableau`][2]), 'D8 C7');
});

test('emptying a column turns nothing over', () => {
  const state = position({ tableau: ['H7', 'S8'] });
  assert.equal(turnedOverCard(state, move('tableau-0', 'tableau-1')), null);
  assert.deepEqual(applyMove(state, move('tableau-0', 'tableau-1')).tableau[0], []);
});

test('face-down cards and broken runs do not move', () => {
  illegal(position({ tableau: ['-S9 H8', 'D10'] }), move('tableau-0', 'tableau-1', 2), /face down/);
  illegal(position({ tableau: ['S9 D7', 'D10'] }), move('tableau-0', 'tableau-1', 2), /not in sequence/);
  illegal(position({ tableau: ['S9 C8', 'D10'] }), move('tableau-0', 'tableau-1', 2), /not in sequence/);
});

test('an empty foundation takes any ace and nothing else', () => {
  for (const i of [0, 1, 2, 3]) legal(position({ waste: 'H1' }), move('waste', `foundation-${i}`));
  illegal(position({ waste: 'H2' }), move('waste', 'foundation-0'), /ace/);
  illegal(position({ waste: 'H13' }), move('waste', 'foundation-0'), /ace/);
});

test('a foundation takes the next card of its suit', () => {
  const at = (waste) => position({ waste, foundations: ['H1 H2'] });
  legal(at('H3'), move('waste', 'foundation-0'));
  for (const waste of ['D3', 'S3', 'H4', 'H13']) illegal(at(waste), move('waste', 'foundation-0'), /next card of its suit/);
});

test('from a column to a foundation: one card, and the next is turned over', () => {
  const state = position({ foundations: ['H1'], tableau: ['-S5 H2', 'S3 H2'] });
  const next = applyMove(state, move('tableau-0', 'foundation-0'));
  assert.equal(ids(next.foundations[0]), 'H1 H2');
  assert.equal(ids(next.tableau[0]), 'S5');
  illegal(state, move('tableau-1', 'foundation-0', 2), /one card at a time/);
});

test('a card may come back from a foundation to a column, but not go to another foundation', () => {
  const state = position({ foundations: ['H1 H2', 'S1'], tableau: ['S3', 'D3'] });
  const next = applyMove(state, move('foundation-0', 'tableau-0'));
  assert.equal(ids(next.foundations[0]), 'H1');
  assert.equal(ids(next.tableau[0]), 'S3 H2');
  illegal(state, move('foundation-0', 'tableau-1'), /other colour/);
  illegal(state, move('foundation-1', 'foundation-2'), /already on a foundation/);
  illegal(state, move('foundation-0', 'tableau-0', 2), /Only the top card/);
});

test('only the top card of the waste can move, and nothing goes to the stock or waste', () => {
  const state = position({ stock: '-S5', waste: 'S9 H8', tableau: ['D10', 'S9'] });
  illegal(state, move('waste', 'tableau-0', 2), /Only the top card/);
  illegal(state, move('stock', 'tableau-0'), /Draw from the stock/);
  illegal(state, move('tableau-0', 'waste'), /cannot be put there/);
  illegal(state, move('waste', 'stock'), /cannot be put there/);
});

test('nonsense is refused and does not throw', () => {
  const state = position({ tableau: ['S9', 'D10'] });
  for (const m of [
    null, undefined, 5, 'draw', {}, { type: 'fly' }, { type: 'move' },
    move('tableau-0', 'tableau-0'), move('tableau-0', 'tableau-7'), move('tableau-9', 'tableau-1'),
    move('constructor', 'tableau-1'), move('tableau-0', 'tableau-1', 0), move('tableau-0', 'tableau-1', -1),
    move('tableau-0', 'tableau-1', 1.5), move('tableau-0', 'tableau-1', '1'), move('tableau-0', 'tableau-1', NaN),
    move('tableau-0', 'tableau-1', 2), move('tableau-3', 'tableau-1'), move('waste', 'tableau-1'),
    move('foundation-0', 'tableau-1'), { type: 'move', from: 'tableau-0', to: 'tableau-1' },
  ]) {
    assert.equal(isLegalMove(state, m), false, JSON.stringify(m));
    assert.throws(() => applyMove(state, m));
  }
});

test('legalMoves lists exactly the legal moves', () => {
  const state = position({
    stock: '-C9', waste: 'H7', foundations: ['D1 D2'],
    tableau: ['S8', '-S6 S3', '', '-H4 S13 H12', 'D13', 'H3', 'H5'],
  });
  assert.deepEqual(legalMoves(state), [
    { type: 'draw' },
    move('waste', 'tableau-0'),
    move('foundation-0', 'tableau-1'),
    move('tableau-3', 'tableau-2', 2),
    move('tableau-4', 'tableau-2'),
  ]);
});

test('after the win no move is legal', () => {
  const state = position({ foundations: [run('S', 13), run('H', 13), run('D', 13), run('C', 13)] });
  assert.deepEqual(legalMoves(state), []);
  illegal(state, move('foundation-0', 'tableau-0'), /already won/);
});

test('getPile refuses an unknown pile', () => assert.throws(() => getPile(position(), 'tableau-7'), /No such pile/));
