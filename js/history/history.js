// PIECE (c): the undo and redo lists. Never touches the page.

/** @typedef {{state: object, move: object}} Entry undo: the state before the move. redo: the state after it. */

export function createHistory(store) {
  let undoList = [];
  let redoList = [];

  store.subscribe(({ cause, move, previous }) => {
    if (cause === 'move') {
      undoList.push({ state: previous, move });
      redoList = [];
    } else if (cause === 'new' || cause === 'load') {
      undoList = [];
      redoList = [];
    }
  });

  function step(from, to, cause) {
    const entry = from.pop();
    if (!entry) return false;
    to.push({ state: store.getState(), move: entry.move });
    store.replace(entry.state, { cause, move: entry.move });
    return true;
  }

  return {
    canUndo: () => undoList.length > 0,
    canRedo: () => redoList.length > 0,
    /** Returns false when there is nothing to undo. */
    undo: () => step(undoList, redoList, 'undo'),
    /** Returns false when there is nothing to redo. */
    redo: () => step(redoList, undoList, 'redo'),
    /** Plain data, for saving. */
    snapshot: () => ({ undo: [...undoList], redo: [...redoList] }),
    /** Put back a snapshot. Call it after store.replace(..., { cause: 'load' }), which empties the lists. */
    restore(data) {
      undoList = [...(data?.undo ?? [])];
      redoList = [...(data?.redo ?? [])];
    },
  };
}
