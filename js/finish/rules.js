// Auto-finish rules. Never touches the page.
import { FOUNDATIONS, TABLEAUS, getPile } from '../rules/piles.js';
import { isLegalMove } from '../rules/moves.js';
import { isWon } from '../rules/win.js';

/**
 * True when the game is not won, the stock and waste are empty, and every card
 * left in the columns is face up. From a sound position like this, repeatedly
 * moving the lowest remaining card to a foundation always wins: it is on top of
 * its column, and it is the next card its suit needs.
 */
export function canFinish(state) {
  if (!state || isWon(state)) return false;
  if (state.stock.length > 0 || state.waste.length > 0) return false;
  if (!state.tableau.some((pile) => pile.length > 0)) return false;
  return state.tableau.every((pile) => pile.every((card) => card.faceUp));
}

/**
 * The next card to send from a column to a foundation, or null when the position
 * cannot be finished automatically. The returned move is legal under the rules.
 */
export function nextFinishMove(state) {
  if (!canFinish(state)) return null;
  for (const from of TABLEAUS) {
    if (!getPile(state, from).length) continue;
    for (const to of FOUNDATIONS) {
      const move = { type: 'move', from, to, count: 1 };
      if (isLegalMove(state, move)) return move;
    }
  }
  return null;
}
