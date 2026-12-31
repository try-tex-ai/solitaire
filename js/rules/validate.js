// Checks a state that came from outside, such as a saved game. Never touches the page.
import { createDeck } from './cards.js';
import { STATE_VERSION } from './deal.js';
import { PILES, getPile, pileKind } from './piles.js';

/**
 * What is wrong with a state: an empty array when it is sound.
 * Checks the shape, that all 52 cards are present exactly once, which way up they are,
 * and that each foundation runs up from the ace in one suit.
 * Never throws, whatever it is given.
 * @returns {string[]}
 */
export function stateProblems(state) {
  if (!state || typeof state !== 'object') return ['not a state'];
  const problems = [];
  if (state.version !== STATE_VERSION) problems.push(`version is not ${STATE_VERSION}`);
  if (!Number.isInteger(state.seed)) problems.push('seed is not a whole number');
  if (state.drawCount !== 1 && state.drawCount !== 3) problems.push('drawCount is not 1 or 3');

  const isPiles = (piles, n) => Array.isArray(piles) && piles.length === n && piles.every(Array.isArray);
  if (!Array.isArray(state.stock) || !Array.isArray(state.waste)) problems.push('stock or waste is missing');
  if (!isPiles(state.foundations, 4)) problems.push('there are not 4 foundations');
  if (!isPiles(state.tableau, 7)) problems.push('there are not 7 columns');
  if (problems.length) return problems;

  const missing = new Map(createDeck().map((card) => [card.id, card]));
  for (const id of PILES) {
    const pile = getPile(state, id);
    const kind = pileKind(id);
    pile.forEach((card, i) => {
      const real = missing.get(card?.id);
      if (!real) {
        problems.push(`${id} holds an unknown or repeated card`);
        return;
      }
      missing.delete(card.id);
      if (card.suit !== real.suit || card.rank !== real.rank) problems.push(`${card.id} is mislabelled`);
      if (typeof card.faceUp !== 'boolean') problems.push(`${card.id} has no faceUp`);
      if (kind === 'stock' && card.faceUp) problems.push(`${card.id} is face up in the stock`);
      if ((kind === 'waste' || kind === 'foundation') && !card.faceUp) problems.push(`${card.id} is face down in ${id}`);
      if (kind === 'tableau') {
        if (i === pile.length - 1 && !card.faceUp) problems.push(`the top card of ${id} is face down`);
        if (i > 0 && pile[i - 1]?.faceUp && !card.faceUp) problems.push(`${card.id} is face down on a face-up card`);
      }
      if (kind === 'foundation' && (card.rank !== i + 1 || card.suit !== pile[0]?.suit)) {
        problems.push(`${id} is out of order`);
      }
    });
  }
  if (missing.size) problems.push(`missing cards: ${[...missing.keys()].join(' ')}`);
  return problems;
}
