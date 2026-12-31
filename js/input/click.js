// PIECE (a): click a source, then a destination; double click sends to a foundation.
import { cardName } from '../rules/cards.js';
import { getPile } from '../rules/piles.js';
import { whyIllegal } from '../rules/moves.js';
import { resolveClick, sendToFoundation } from './click-logic.js';
import { pileTitle, selectionMessage } from './labels.js';

/** Make one activation (a click, or Enter/Space on a focused card or pile). */
export function activateTarget(game, selection, target) {
  const { store, announce } = game;
  const state = store.getState();
  const result = resolveClick(state, selection.get(), target);

  if (result.move) {
    const dispatched = store.dispatch(result.move);
    if (!dispatched.ok) announce(dispatched.reason);
    return dispatched.ok;
  }

  selection.set(result.selection);
  if (result.reason) announce(result.reason);
  else if (result.selection) announce(selectionMessage(state, result.selection));
  else if (target.pile === 'stock') {
    const move = { type: state.stock.length ? 'draw' : 'recycle' };
    announce(whyIllegal(state, move) ?? 'The stock is empty.');
  }
  else announce('');
  return false;
}

/**
 * Double click, double tap or `F`: send the top card to the first foundation that takes it.
 * @returns {true|false|null} true when moved, false when the store refused, null when no
 *   foundation would take that card.
 */
export function trySendToFoundation(game, target) {
  const { store, announce } = game;
  const state = store.getState();
  const move = sendToFoundation(state, target.pile, target.index);
  if (!move) return null;

  const card = getPile(state, target.pile).at(-1);
  const result = store.dispatch(move);
  if (!result.ok) {
    announce(result.reason);
    return false;
  }
  announce(`Moved ${cardName(card)} to ${pileTitle(move.to)}.`);
  return true;
}

function targetOf(event) {
  const pileEl = event.target.closest?.('.pile');
  if (!pileEl) return null;
  const cardEl = event.target.closest?.('.card');
  return { pile: pileEl.dataset.pile, index: cardEl ? Number(cardEl.dataset.index) : null };
}

export function installClick(game, selection) {
  const { board } = game;
  board.addEventListener('click', (event) => {
    const target = targetOf(event);
    if (!target) {
      selection.clear();
      return;
    }
    activateTarget(game, selection, target);
  });
  board.addEventListener('dblclick', (event) => {
    const target = targetOf(event);
    if (target) trySendToFoundation(game, target);
  });
}
