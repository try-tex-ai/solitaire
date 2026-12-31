// PIECE (a): what a click means. Never touches the page, so Node can test it.
import { getPile, pileKind } from '../rules/piles.js';
import { isLegalMove, whyIllegal } from '../rules/moves.js';

/** The cards a click on this card would pick up, or null. */
export function pick(state, pile, index) {
  const cards = getPile(state, pile);
  if (pile === 'stock' || !cards.length) return null;
  if (pileKind(pile) !== 'tableau') return { pile, count: 1 };
  if (index === null || !cards[index]?.faceUp) return null;
  return { pile, count: cards.length - index };
}

/**
 * @param {object} state
 * @param {{pile: string, count: number}|null} selection
 * @param {{pile: string, index: number|null}} target the pile clicked, and the card in it if there was one
 * @returns {{move?: object, selection?: object|null, reason?: string}}
 *   `move` is a legal move to make. Otherwise `selection` is the new selection,
 *   and `reason` says why cards could not go where the player clicked.
 */
export function resolveClick(state, selection, { pile, index }) {
  if (pile === 'stock') {
    const move = { type: state.stock.length ? 'draw' : 'recycle' };
    return isLegalMove(state, move) ? { move } : { selection: null };
  }

  const picked = pick(state, pile, index);
  if (!selection) return { selection: picked };
  if (selection.pile === pile) {
    return { selection: picked?.count === selection.count ? null : picked };
  }

  const move = { type: 'move', from: selection.pile, to: pile, count: selection.count };
  const reason = whyIllegal(state, move);
  return reason ? { selection: picked, reason } : { move };
}
