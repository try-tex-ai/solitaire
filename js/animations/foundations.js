// PIECE (e): what the board's foundation piles show while a celebration takes
// their cards off them. Appearance only: it never touches the store or the rules.

export const GONE_CLASS = 'is-foundation-gone';

/** The id of a { suit, rank } card, matching js/rules/cards.js. */
export function cardIdFor(card) {
  if (!card || typeof card.suit !== 'string' || !card.suit) return null;
  if (!Number.isInteger(card.rank)) return null;
  return `${card.suit[0].toUpperCase()}${card.rank}`;
}

/**
 * Takes cards out of the foundations' appearance as a celebration reports them,
 * and puts them back when the show ends or the board is redrawn.
 *
 * `renderer.cardElement(id)` and `renderer.pileElement(id)` are the board's
 * elements; `foundation-0` to `foundation-3` are the four piles. `getState`
 * returns the game state right now, so restoring marks truly empty piles empty
 * even after an undo or a new game.
 */
export function createFoundationBoard({
  renderer, getState, doc = globalThis.document,
}) {
  let active = null;

  function restoreActive() {
    const show = active;
    if (!show) return;
    active = null;
    for (const id of show.hidden) {
      renderer.cardElement(id)?.classList.remove(GONE_CLASS);
    }
    const state = getState?.();
    for (let i = 0; i < 4; i += 1) {
      const pile = renderer.pileElement(`foundation-${i}`);
      if (!pile) continue;
      const empty = state ? state.foundations[i].length === 0 : false;
      pile.classList.toggle('is-empty', empty);
    }
  }

  /**
   * Watch a show that starts from `state`. Only cards on its foundations can
   * leave the board. Returns controls for that one show.
   */
  function begin(state) {
    restoreActive();
    const pileOf = new Map();
    state.foundations.forEach((pile, index) => {
      for (const card of pile) pileOf.set(card.id, index);
    });
    const show = {
      pileOf,
      foundationIds: new Set(pileOf.keys()),
      hidden: new Set(),
      reported: new Set(),
    };
    active = show;

    function leave(card) {
      const id = cardIdFor(card);
      if (!id || active !== show) return;
      if (show.reported.has(id)) return;
      show.reported.add(id);
      const pileIndex = pileOf.get(id);
      if (pileIndex === undefined) return; // The celebration flies it, but no board pile held it.
      const el = renderer.cardElement(id);
      const pileEl = renderer.pileElement(`foundation-${pileIndex}`);
      if (!el) return;
      if (doc?.activeElement === el && pileEl?.focus) {
        pileEl.focus({ preventScroll: true });
      }
      el.classList.add(GONE_CLASS);
      show.hidden.add(id);
      const cards = state.foundations[pileIndex];
      if (cards.every((c) => show.hidden.has(c.id))) {
        pileEl?.classList.add('is-empty');
      }
    }

    return {
      leave,
      /** Put every card of this show back, even if a newer show has started. */
      restore() {
        if (active === show) restoreActive();
      },
      /** True when every card that was on a foundation has left the board. */
      foundationsEmptied() {
        for (const id of show.foundationIds) {
          if (!show.hidden.has(id)) return false;
        }
        return true;
      },
    };
  }

  return {
    begin,
    /** Put back whatever the current show has taken off, if any. */
    restore: restoreActive,
  };
}
