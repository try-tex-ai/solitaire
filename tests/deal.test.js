import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeck, shuffle } from '../js/rules/cards.js';
import { deal } from '../js/rules/deal.js';
import { assertWhole } from './helpers.js';

test('the deck is 52 different cards, 13 of each suit', () => {
  const deck = createDeck();
  assert.equal(new Set(deck.map((c) => c.id)).size, 52);
  for (const suit of ['clubs', 'diamonds', 'hearts', 'spades']) {
    assert.deepEqual(deck.filter((c) => c.suit === suit).map((c) => c.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  }
});

test('a seed repeats its shuffle, and another seed gives another', () => {
  const order = (seed) => shuffle(createDeck(), seed).map((c) => c.id).join();
  assert.equal(order(7), order(7));
  assert.notEqual(order(7), order(8));
  const deck = createDeck();
  shuffle(deck, 7);
  assert.deepEqual(deck, createDeck(), 'the given deck is not changed');
});

test('the shuffle puts every card everywhere about equally often', () => {
  const n = 5200;
  const counts = {};
  for (let seed = 0; seed < n; seed++) {
    const first = shuffle(createDeck(), seed)[0].id;
    counts[first] = (counts[first] ?? 0) + 1;
  }
  assert.equal(Object.keys(counts).length, 52);
  for (const [id, count] of Object.entries(counts)) assert.ok(count > 50 && count < 160, `${id}: ${count}`);
});

test('the deal: columns of 1 to 7 with the top card up, 24 cards in the stock', () => {
  for (const drawCount of [1, 3]) {
    const state = deal({ seed: 42, drawCount });
    assert.deepEqual(state.tableau.map((p) => p.length), [1, 2, 3, 4, 5, 6, 7]);
    for (const pile of state.tableau) {
      assert.deepEqual(pile.map((c) => c.faceUp), pile.map((_, i) => i === pile.length - 1));
    }
    assert.equal(state.stock.length, 24);
    assert.ok(state.stock.every((c) => !c.faceUp));
    assert.deepEqual(state.waste, []);
    assert.deepEqual(state.foundations, [[], [], [], []]);
    assert.equal(state.drawCount, drawCount);
    assert.equal(state.seed, 42);
    assertWhole(state);
    assert.deepEqual(JSON.parse(JSON.stringify(state)), state, 'plain data');
  }
});

test('the deal refuses bad options', () => {
  for (const seed of [-1, 1.5, 2 ** 32, '1', undefined]) assert.throws(() => deal({ seed }), /seed/);
  assert.throws(() => deal({ seed: 1, drawCount: 2 }), /drawCount/);
});
