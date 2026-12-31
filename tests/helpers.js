import assert from 'node:assert/strict';
import { createDeck } from '../js/rules/cards.js';
import { stateProblems } from '../js/rules/validate.js';

const SUITS = { C: 'clubs', D: 'diamonds', H: 'hearts', S: 'spades' };

/** 'H12' is a face-up queen of hearts, '-H12' a face-down one. */
export function card(text) {
  const faceUp = !text.startsWith('-');
  const id = faceUp ? text : text.slice(1);
  return { id, suit: SUITS[id[0]], rank: Number(id.slice(1)), faceUp };
}
export const cards = (text) => text.split(' ').filter(Boolean).map(card);
export const ids = (pile) => pile.map((c) => (c.faceUp ? c.id : `-${c.id}`)).join(' ');
export const run = (suit, to) => Array.from({ length: to }, (_, i) => suit + (i + 1)).join(' ');

/**
 * A position given as text, for testing single moves. The cards not named are left out,
 * so it is not a whole game.
 */
export function position({ stock = '', waste = '', foundations = [], tableau = [], drawCount = 1 } = {}) {
  return {
    version: 1,
    seed: 0,
    drawCount,
    stock: cards(stock),
    waste: cards(waste),
    foundations: [0, 1, 2, 3].map((i) => cards(foundations[i] ?? '')),
    tableau: [0, 1, 2, 3, 4, 5, 6].map((i) => cards(tableau[i] ?? '')),
  };
}

export const move = (from, to, count = 1) => ({ type: 'move', from, to, count });

const ALL = createDeck().map((c) => c.id).sort().join();

/** All 52 cards exactly once (counted here, not by the game's own check), and a sound state. */
export function assertWhole(state, note) {
  const found = [state.stock, state.waste, ...state.foundations, ...state.tableau].flat().map((c) => c.id);
  assert.equal(found.sort().join(), ALL, note);
  assert.deepEqual(stateProblems(state), [], note);
}

export function freeze(value) {
  if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(freeze);
  return value;
}
