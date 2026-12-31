// PIECE (c): undo, redo and hints. Fills #slot-history. Styled by css/history.css.
// To do: show findHint() on the board, and add a Hint button. Undo and redo work, but plainly.
import { createHistory } from './history.js';

/** @returns {ReturnType<typeof createHistory>} */
export function installHistory({ store, slots }) {
  const history = createHistory(store);

  const button = (label, act) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.addEventListener('click', act);
    slots.history.append(el);
    return el;
  };
  const undo = button('Undo', () => history.undo());
  const redo = button('Redo', () => history.redo());

  const refresh = () => {
    undo.disabled = !history.canUndo();
    redo.disabled = !history.canRedo();
  };
  store.subscribe(refresh);
  refresh();

  const restore = (data) => {
    history.restore(data);
    refresh();
  };
  return { ...history, restore };
}
