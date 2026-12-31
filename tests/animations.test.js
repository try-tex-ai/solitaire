import test from 'node:test';
import assert from 'node:assert/strict';
import { deal } from '../js/rules/deal.js';
import { applyMove } from '../js/rules/moves.js';
import { SUITS } from '../js/rules/cards.js';
import { cards, move, position, run } from './helpers.js';
import {
  TIMING, allCards, celebrationOrigins, planAnimations, tableauDealOrder, winStep,
} from '../js/animations/plan.js';

const rect = (left, top) => ({ left, top, width: 80, height: 112 });

/** A pretend layout, so the pure planner can be given card boxes. */
function layout(state) {
  const places = {};
  const stack = (pile, left, top, stepX = 0, stepY = 0) => {
    pile.forEach((card, i) => {
      places[card.id] = rect(left + i * stepX, top + i * stepY);
    });
  };
  stack(state.stock, 0, 0);
  const spread = state.drawCount === 3 ? Math.min(3, state.waste.length) : 1;
  state.waste.forEach((card, i) => {
    const fan = Math.max(0, i - (state.waste.length - spread));
    places[card.id] = rect(100 + fan * 14, 0);
  });
  state.foundations.forEach((pile, i) => stack(pile, 300 + i * 90, 0));
  state.tableau.forEach((pile, i) => stack(pile, i * 90, 140, 0, 24));
  return places;
}

test('a deal comes out a row at a time, left to right', () => {
  const state = deal({ seed: 123 });
  const order = tableauDealOrder(state);
  assert.equal(order.length, 28);
  const expected = [];
  for (let row = 0; row < 7; row++) {
    for (let column = 0; column < 7; column++) {
      const card = state.tableau[column][row];
      if (card) expected.push(card.id);
    }
  }
  assert.deepEqual(order, expected);
  assert.equal(new Set(order).size, 28);
});

test('the first deal sends every tableau card out of the stock', () => {
  const state = deal({ seed: 7 });
  const after = layout(state);
  const dealOrigin = rect(12, 34);
  const plan = planAnimations({ cause: 'new', previous: null, state, after, dealOrigin });

  const order = tableauDealOrder(state);
  assert.deepEqual(plan.map((entry) => entry.id), order);
  plan.forEach((entry, i) => {
    assert.equal(entry.dx, dealOrigin.left - after[entry.id].left);
    assert.equal(entry.dy, dealOrigin.top - after[entry.id].top);
    assert.equal(entry.delay, i * TIMING.dealStagger);
    assert.equal(entry.duration, TIMING.deal);
    assert.equal(entry.flip, null);
  });
  const stockIds = new Set(state.stock.map((card) => card.id));
  assert.ok(plan.every((entry) => !stockIds.has(entry.id)));
});

test('a new game also sweeps cards left in other piles back to the stock', () => {
  const previous = position({ stock: 'HA', waste: 'C2', foundations: ['H7'], tableau: ['-S6 S8'] });
  const state = position({ stock: 'HA C2 H7 S6', tableau: ['S8'] });
  const before = layout(previous);
  before.C2 = rect(500, 200); // pretend it was lying somewhere else
  const after = layout(state);
  const plan = planAnimations({
    cause: 'new', previous, state, before, after, dealOrigin: rect(0, 0),
  });
  const back = plan.find((entry) => entry.id === 'C2');
  assert.ok(back, 'C2 returns to the stock');
  assert.equal(back.delay, 0);
  assert.equal(back.dx, 500 - after.C2.left);
  assert.equal(back.dy, 200 - after.C2.top);
  assert.ok(plan.some((entry) => entry.id === 'H7' && entry.delay === 0));
  assert.ok(plan.some((entry) => entry.id === 'S6' && entry.delay === 0));
  // S8 is dealt from the stock, not slid from the old column.
  const dealt = plan.find((entry) => entry.id === 'S8');
  assert.equal(dealt.dx, 0 - after.S8.left);
  // A card that was already at the stock does not move.
  assert.ok(!plan.some((entry) => entry.id === 'HA'));
});

test('drawing slides the drawn cards from the stock to the waste, in order', () => {
  const beforeState = deal({ seed: 123, drawCount: 3 });
  const afterState = applyMove(beforeState, { type: 'draw' });
  const before = layout(beforeState);
  const after = layout(afterState);
  const plan = planAnimations({
    cause: 'move', move: { type: 'draw' }, previous: beforeState, state: afterState, before, after,
  });
  assert.equal(plan.length, 3);
  const drawn = afterState.waste.map((card) => card.id);
  assert.deepEqual(plan.map((entry) => entry.id), drawn);
  plan.forEach((entry, i) => {
    assert.equal(entry.delay, i * TIMING.drawStagger);
    assert.equal(entry.duration, TIMING.draw);
    assert.equal(entry.dx, before[entry.id].left - after[entry.id].left);
    assert.equal(entry.dy, before[entry.id].top - after[entry.id].top);
  });
});

test('draw three also slides the older waste cards back into a neat stack', () => {
  let state = deal({ seed: 123, drawCount: 3 });
  state = applyMove(state, { type: 'draw' });
  const next = applyMove(state, { type: 'draw' });
  const before = layout(state);
  const after = layout(next);
  const plan = planAnimations({
    cause: 'move', move: { type: 'draw' }, previous: state, state: next, before, after,
  });
  const older = state.waste.map((card) => card.id);
  assert.equal(plan.length, 5); // the bottom of the fan did not move
  assert.ok(!plan.some((entry) => entry.id === older[0]));
  for (const id of older.slice(1)) {
    const entry = plan.find((item) => item.id === id);
    assert.ok(entry, 'the rest of the old fan closes at once');
    assert.equal(entry.delay, 0);
    assert.equal(entry.dx, before[id].left - after[id].left);
  }
  const fresh = next.waste.slice(-3).map((card) => card.id);
  assert.deepEqual(
    fresh.map((id) => plan.find((item) => item.id === id).delay),
    [0, TIMING.drawStagger, 2 * TIMING.drawStagger],
  );
});

test('recycling sends the waste back to the stock', () => {
  const beforeState = position({ waste: 'H7 D8 C9' });
  const afterState = applyMove(beforeState, { type: 'recycle' });
  const before = layout(beforeState);
  const after = layout(afterState);
  const plan = planAnimations({
    cause: 'move', move: { type: 'recycle' }, previous: beforeState, state: afterState, before, after,
  });
  assert.equal(plan.length, 3);
  assert.deepEqual(plan.map((entry) => entry.id).sort(), ['C9', 'D8', 'H7']);
  ['H7', 'D8', 'C9'].forEach((id, i) => {
    const entry = plan.find((item) => item.id === id);
    assert.equal(entry.duration, TIMING.recycle);
    assert.equal(entry.delay, i * TIMING.recycleStagger);
    assert.equal(entry.dx, before[id].left - after[id].left);
    assert.equal(entry.dy, before[id].top - after[id].top);
  });
});

test('a move slides the cards and turns the exposed card over', () => {
  const beforeState = position({ tableau: ['-H13 S12', 'D13'] });
  const afterState = applyMove(beforeState, move('tableau-0', 'tableau-1'));
  const before = layout(beforeState);
  const after = layout(afterState);
  const plan = planAnimations({
    cause: 'move', move: move('tableau-0', 'tableau-1'),
    previous: beforeState, state: afterState, before, after,
  });

  const moved = plan.find((entry) => entry.id === 'S12');
  assert.equal(moved.dx, before.S12.left - after.S12.left);
  assert.equal(moved.dy, before.S12.top - after.S12.top);
  assert.equal(moved.duration, TIMING.move);
  assert.equal(moved.delay, 0);
  assert.equal(moved.flip, null);

  const turned = plan.find((entry) => entry.id === 'H13');
  assert.equal(turned.flip, 'up');
  assert.equal(turned.dx, 0);
  assert.equal(turned.dy, 0);
  assert.equal(turned.duration, TIMING.flip);
  assert.equal(turned.delay, 0);
  // The card already sitting there did not move or turn.
  assert.ok(!plan.some((entry) => entry.id === 'D13'));
});

test('undo slides the cards back and turns the card face down again', () => {
  const beforeState = position({ tableau: ['-H13 S12', 'D13'] });
  const afterState = applyMove(beforeState, move('tableau-0', 'tableau-1'));
  const plan = planAnimations({
    cause: 'undo', move: move('tableau-0', 'tableau-1'),
    previous: afterState, state: beforeState, before: layout(afterState), after: layout(beforeState),
  });
  assert.equal(plan.find((entry) => entry.id === 'S12').dx, 90);
  assert.equal(plan.find((entry) => entry.id === 'H13').flip, 'down');
});

test('an undone run keeps its move timing and stagger', () => {
  const beforeState = position({ tableau: ['-C5 S12 H11', 'H13'] });
  const theMove = { type: 'move', from: 'tableau-0', to: 'tableau-1', count: 2 };
  const afterState = applyMove(beforeState, theMove);
  const plan = planAnimations({
    cause: 'undo', move: theMove,
    previous: afterState, state: beforeState, before: layout(afterState), after: layout(beforeState),
  });
  assert.equal(plan.find((entry) => entry.id === 'S12').delay, 0);
  assert.equal(plan.find((entry) => entry.id === 'H11').delay, TIMING.moveStagger);
});

test('undoing a draw or a recycle keeps the draw and recycle timing and order', () => {
  const beforeDraw = deal({ seed: 123, drawCount: 3 });
  const afterDraw = applyMove(beforeDraw, { type: 'draw' });
  const undoDraw = planAnimations({
    cause: 'undo', move: { type: 'draw' },
    previous: afterDraw, state: beforeDraw, before: layout(afterDraw), after: layout(beforeDraw),
  });
  const drawn = afterDraw.waste.slice(-3).map((card) => card.id);
  drawn.forEach((id, i) => {
    const entry = undoDraw.find((item) => item.id === id);
    assert.equal(entry.delay, i * TIMING.drawStagger);
    assert.equal(entry.duration, TIMING.draw);
  });

  const beforeRecycle = position({ waste: 'H7 D8 C9' });
  const afterRecycle = applyMove(beforeRecycle, { type: 'recycle' });
  const undoRecycle = planAnimations({
    cause: 'undo', move: { type: 'recycle' },
    previous: afterRecycle, state: beforeRecycle, before: layout(afterRecycle), after: layout(beforeRecycle),
  });
  ['H7', 'D8', 'C9'].forEach((id, i) => {
    const entry = undoRecycle.find((item) => item.id === id);
    assert.equal(entry.delay, i * TIMING.recycleStagger);
    assert.equal(entry.duration, TIMING.recycle);
  });
});

test('cards dropped where they were dragged to do not fly again', () => {
  const beforeState = position({ tableau: ['-H13 S12', 'D13'] });
  const theMove = move('tableau-0', 'tableau-1');
  const afterState = applyMove(beforeState, theMove);
  const after = layout(afterState);
  const before = { ...layout(beforeState) };
  // The drag has already carried S12 to its new column, a hair off centre.
  before.S12 = rect(after.S12.left + 0.4, after.S12.top - 0.3);
  const plan = planAnimations({
    cause: 'move', move: theMove, previous: beforeState, state: afterState, before, after,
  });
  assert.ok(!plan.some((entry) => entry.id === 'S12'), 'no second flight for the dropped card');
  assert.ok(plan.some((entry) => entry.id === 'H13' && entry.flip === 'up'));
});

test('reduced motion and loading a saved game animate nothing', () => {
  const first = deal({ seed: 123 });
  const second = applyMove(first, { type: 'draw' });
  const args = {
    cause: 'move', move: { type: 'draw' }, previous: first, state: second,
    before: layout(first), after: layout(second),
  };
  assert.deepEqual(planAnimations({ ...args, reducedMotion: true }), []);
  assert.deepEqual(planAnimations({ ...args, cause: 'load', move: null }), []);
  assert.deepEqual(
    planAnimations({ cause: 'new', state: first, after: layout(first), dealOrigin: rect(0, 0), reducedMotion: true }),
    [],
  );
  assert.ok(planAnimations({ cause: 'new', state: first, after: layout(first), dealOrigin: rect(0, 0) }).length > 0);
});

test('celebration origins are sorted by suit, not by foundation', () => {
  const foundations = [cards(run('S', 13)), cards(run('H', 13)), cards(run('C', 13)), cards(run('D', 13))];
  const boxes = [rect(1, 1), rect(2, 2), rect(3, 3), rect(4, 4)];
  const origins = celebrationOrigins(foundations, boxes);
  assert.deepEqual(origins, [boxes[2], boxes[3], boxes[1], boxes[0]]);
  assert.equal(origins.length, SUITS.length);
  // A foundation without a top card still gets a box of its own.
  assert.deepEqual(celebrationOrigins([[], [], [], []], boxes), boxes);
});

test('a win is celebrated once, and not for an undo, new game or restored game', () => {
  assert.equal(winStep({ cause: 'move', won: true, active: false }), 'celebrate');
  assert.equal(winStep({ cause: 'move', won: true, active: true }), 'keep');
  assert.equal(winStep({ cause: 'undo', won: true, active: true }), 'clear');
  assert.equal(winStep({ cause: 'new', won: true, active: true }), 'clear');
  assert.equal(winStep({ cause: 'load', won: true, active: false }), 'message');
  assert.equal(winStep({ cause: 'load', won: true, active: true }), 'message');
  assert.equal(winStep({ cause: 'redo', won: true, active: false }), 'message');
  assert.equal(winStep({ cause: 'move', won: false, active: true }), 'clear');
  assert.equal(winStep({ cause: 'undo', won: false, active: false }), 'clear');
  assert.equal(winStep({ cause: 'new', won: false, active: false }), 'clear');
});

test('allCards lists a whole deal exactly once', () => {
  const ids = allCards(deal({ seed: 3 })).map((card) => card.id);
  assert.equal(ids.length, 52);
  assert.equal(new Set(ids).size, 52);
});
