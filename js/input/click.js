// PIECE (a): click a source, then a destination.
import { resolveClick } from './click-logic.js';

export function installClick({ store, board, announce }, selection) {
  board.addEventListener('click', (event) => {
    const pileEl = event.target.closest('.pile');
    if (!pileEl) {
      selection.clear();
      return;
    }
    const cardEl = event.target.closest('.card');
    const target = { pile: pileEl.dataset.pile, index: cardEl ? Number(cardEl.dataset.index) : null };
    const result = resolveClick(store.getState(), selection.get(), target);
    if (result.move) {
      store.dispatch(result.move);
    } else {
      selection.set(result.selection);
      announce(result.reason ?? '');
    }
  });
}
