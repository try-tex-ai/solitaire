import test from 'node:test';
import assert from 'node:assert/strict';
import { dropTargets, sendToFoundation } from '../js/input/click-logic.js';
import { cardLabel, pileLabel, pileTitle, selectionMessage } from '../js/input/labels.js';
import { move, position } from './helpers.js';

test('drop targets come from the legal moves for the picked cards', () => {
  const state = position({
    waste: 'H8',
    foundations: ['H7'],
    tableau: ['S9', 'S8', 'D7', ''],
  });
  const targets = dropTargets(state, { pile: 'waste', count: 1 });
  assert.deepEqual(targets.sort(), ['foundation-0', 'tableau-0']);
  assert.deepEqual(dropTargets(state, null), []);
  assert.deepEqual(dropTargets(position(), { pile: 'waste', count: 1 }), []);
});

test('a run of cards cannot be dropped on a foundation', () => {
  const state = position({
    foundations: ['S7'],
    tableau: ['C10 D9 S8', 'S10', 'H9', ''],
  });
  assert.deepEqual(dropTargets(state, { pile: 'tableau-0', count: 2 }), ['tableau-1']);
  assert.deepEqual(dropTargets(state, { pile: 'tableau-0', count: 1 }).sort(), ['foundation-0', 'tableau-2']);
});

test('double activation sends the top card to the first foundation that takes it', () => {
  const ace = position({ tableau: ['-S5 D1'] });
  assert.deepEqual(sendToFoundation(ace, 'tableau-0', 1), move('tableau-0', 'foundation-0'));
  assert.equal(sendToFoundation(ace, 'tableau-0', 0), null, 'a face-down card');

  const covered = position({ tableau: ['D1 H2'] });
  assert.equal(sendToFoundation(covered, 'tableau-0', 0), null, 'a card with another on it');

  const waste = position({ waste: 'C4 H8', foundations: ['H7'] });
  assert.deepEqual(sendToFoundation(waste, 'waste', 1), move('waste', 'foundation-0'));
  assert.deepEqual(sendToFoundation(waste, 'waste', null), move('waste', 'foundation-0'));
  assert.equal(sendToFoundation(waste, 'waste', 0), null, 'a fanned waste card under the top one');

  const secondFoundation = position({ foundations: ['H1'], waste: 'C1' });
  assert.deepEqual(sendToFoundation(secondFoundation, 'waste', 0), move('waste', 'foundation-1'));
});

test('nothing is sent when no foundation takes the card', () => {
  assert.equal(sendToFoundation(position({ waste: 'H8' }), 'waste', 0), null);
  assert.equal(sendToFoundation(position({ foundations: ['H1'] }), 'foundation-0', 0), null);
  assert.equal(sendToFoundation(position({ stock: '-S1' }), 'stock', 0), null);
  assert.equal(sendToFoundation(position(), 'nowhere', 0), null);
});

test('piles, cards and selections have sensible names', () => {
  assert.equal(pileTitle('stock'), 'Stock');
  assert.equal(pileTitle('foundation-2'), 'Foundation 3');
  assert.equal(pileTitle('tableau-6'), 'Column 7');

  const state = position({
    stock: '-S1 -H2',
    waste: 'C4 H8',
    foundations: ['H1'],
    tableau: ['-S2 S10 H9', ''],
  });
  assert.equal(pileLabel(state, 'stock'), 'Stock, 2 face-down cards');
  assert.equal(pileLabel(state, 'waste'), 'Waste, 2 cards, top card 8 of Hearts');
  assert.equal(pileLabel(state, 'foundation-0'), 'Foundation 1, Ace of Hearts');
  assert.equal(pileLabel(state, 'tableau-0'), 'Column 1, 3 cards, top card 9 of Hearts');
  assert.equal(pileLabel(state, 'tableau-1'), 'Column 2, empty');
  assert.equal(pileLabel(position(), 'stock'), 'Stock, empty');
  assert.equal(pileLabel(position({ waste: 'S1' }), 'stock'), 'Stock, empty, turn over waste');

  assert.equal(cardLabel(state, 'tableau-0', 0), 'Face-down card, Column 1, card 1 of 3');
  assert.equal(cardLabel(state, 'tableau-0', 2), '9 of Hearts, Column 1, card 3 of 3');
  assert.equal(cardLabel(state, 'waste', 1), '8 of Hearts, Waste');

  assert.equal(selectionMessage(state, { pile: 'waste', count: 1 }), 'Picked up 8 of Hearts from Waste.');
  assert.equal(selectionMessage(state, { pile: 'tableau-0', count: 2 }), 'Picked up 2 cards from Column 1.');
});
