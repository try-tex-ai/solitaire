// PIECE (d), STUB: score, move count and timer. Fills #slot-score. Styled by css/score.css.
// To do: the score and the timer. For now it only counts moves; an undo takes one off.

const START = { score: 0, moves: 0, seconds: 0 };

/** @returns {{get: () => {score: number, moves: number, seconds: number}, snapshot: () => object, restore: (data: object) => void}} */
export function installScore({ store, slots }) {
  let current = { ...START };

  const show = () => {
    slots.score.textContent = `Moves: ${current.moves}`;
  };

  store.subscribe(({ cause }) => {
    if (cause === 'move' || cause === 'redo') current.moves += 1;
    else if (cause === 'undo') current.moves -= 1;
    else current = { ...START };
    show();
  });
  show();

  return {
    get: () => ({ ...current }),
    /** Plain data, for saving. */
    snapshot: () => ({ ...current }),
    /** Put back a snapshot. Call it after store.replace(..., { cause: 'load' }), which starts from nothing. */
    restore(data) {
      current = { ...START, ...data };
      show();
    },
  };
}
