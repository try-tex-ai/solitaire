// Never touches the page.

/** True when all 52 cards are on the foundations. */
export const isWon = (state) => state.foundations.every((pile) => pile.length === 13);
