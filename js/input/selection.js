// PIECE (a): the cards the player has picked up, waiting for a destination.

/** @typedef {{pile: string, count: number}} Selection the top `count` cards of a pile */

export function createSelection({ store, renderer }) {
  let selection = null;
  let marked = [];

  function set(next) {
    marked.forEach((el) => el.classList.remove('is-selected'));
    selection = next;
    marked = next ? [...renderer.pileElement(next.pile).children].slice(-next.count) : [];
    marked.forEach((el) => el.classList.add('is-selected'));
  }

  store.subscribe(() => set(null)); // any change to the game drops the selection

  return { get: () => selection, set, clear: () => set(null) };
}
