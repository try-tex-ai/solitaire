// PIECE (a): what a click or a drop means. Never touches the page, so Node can test it.
import { FOUNDATIONS, getPile, isPile, pileKind } from '../rules/piles.js';
import { isLegalMove, legalMoves, whyIllegal } from '../rules/moves.js';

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

/**
 * The piles the selected cards may be dropped on, according to the rules.
 * @returns {string[]}
 */
export function dropTargets(state, selection) {
  if (!selection) return [];
  const targets = new Set();
  for (const move of legalMoves(state)) {
    if (move.type === 'move' && move.from === selection.pile && move.count === selection.count) {
      targets.add(move.to);
    }
  }
  return [...targets];
}

/**
 * The move that sends one card to a foundation, for a double click, double tap or `F`.
 * Only the top card of a pile can go, and only when the rules allow it.
 * @returns {object|null}
 */
export function sendToFoundation(state, pile, index) {
  if (!isPile(pile) || pile === 'stock') return null;
  const cards = getPile(state, pile);
  if (!cards.length) return null;
  if (pileKind(pile) === 'tableau') {
    if (index !== cards.length - 1) return null;
  } else if (index !== null && index !== cards.length - 1) {
    return null;
  }
  if (!cards.at(-1).faceUp) return null;

  for (const to of FOUNDATIONS) {
    const move = { type: 'move', from: pile, to, count: 1 };
    if (isLegalMove(state, move)) return move;
  }
  return null;
}
