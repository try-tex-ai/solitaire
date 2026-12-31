// Pile names, and how to find a pile in a state. Never touches the page.

/** @typedef {string} PileId 'stock', 'waste', 'foundation-0'..'foundation-3', 'tableau-0'..'tableau-6' */

export const FOUNDATIONS = Object.freeze([0, 1, 2, 3].map((i) => `foundation-${i}`));
export const TABLEAUS = Object.freeze([0, 1, 2, 3, 4, 5, 6].map((i) => `tableau-${i}`));
export const PILES = Object.freeze(['stock', 'waste', ...FOUNDATIONS, ...TABLEAUS]);

// Worked out once, because looking for moves asks for piles very often.
const PLACES = new Map(PILES.map((id) => {
  const [kind, index] = id.split('-');
  return [id, { kind, index: Number(index) }];
}));

export const isPile = (id) => PLACES.has(id);

/** 'stock', 'waste', 'foundation' or 'tableau' */
export const pileKind = (id) => PLACES.get(id).kind;

/** The cards of a pile, bottom first: the last card is the top one. */
export function getPile(state, id) {
  if (!isPile(id)) throw new Error(`No such pile: ${id}`);
  const { kind, index } = PLACES.get(id);
  if (kind === 'foundation') return state.foundations[index];
  if (kind === 'tableau') return state.tableau[index];
  return state[kind];
}

/** A new state in which some piles are replaced: withPiles(state, { waste: [...] }). */
export function withPiles(state, piles) {
  const next = { ...state, foundations: [...state.foundations], tableau: [...state.tableau] };
  for (const [id, cards] of Object.entries(piles)) {
    if (!isPile(id)) throw new Error(`No such pile: ${id}`);
    const { kind, index } = PLACES.get(id);
    if (kind === 'foundation') next.foundations[index] = cards;
    else if (kind === 'tableau') next.tableau[index] = cards;
    else next[kind] = cards;
  }
  return next;
}
