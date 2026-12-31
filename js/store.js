// Holds the current game. The only way to change it. Never touches the page.
import { deal } from './rules/deal.js';
import { applyMove, whyIllegal } from './rules/moves.js';
import { stateProblems } from './rules/validate.js';

/**
 * @typedef {Object} Change
 * @property {'new'|'move'|'undo'|'redo'|'load'} cause
 * @property {import('./rules/moves.js').Move|null} move the move made, undone or redone; null for 'new' and 'load'
 * @property {object} state the state after the change
 * @property {object|null} previous the state before it; null for the very first change
 */

const REPLACE_CAUSES = ['undo', 'redo', 'load'];

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

/** A store starts empty: getState() is null until newGame() or replace(). */
export function createStore() {
  let state = null;
  const subscribers = new Set();
  const queue = [];
  let telling = false;

  function change(next, cause, move) {
    const previous = state;
    state = deepFreeze(next);
    queue.push(Object.freeze({ cause, move, state, previous }));
    if (telling) return; // the loop below gets to it, so everyone sees changes in order
    telling = true;
    while (queue.length) {
      const item = queue.shift();
      for (const subscriber of [...subscribers]) {
        try {
          subscriber(item);
        } catch (error) {
          console.error('A store subscriber failed', error);
        }
      }
    }
    telling = false;
  }

  return {
    /** The current state, deeply frozen, or null before the first game. */
    getState: () => state,

    /** Deal a new game: newGame({ seed, drawCount }). Tells subscribers with cause 'new'. */
    newGame(options) {
      change(deal(options), 'new', null);
    },

    /**
     * Make a move if it is legal. An illegal move changes nothing and tells nobody.
     * @returns {{ok: true} | {ok: false, reason: string}}
     */
    dispatch(move) {
      const reason = state ? whyIllegal(state, move) : 'No game has been dealt.';
      if (reason) return { ok: false, reason };
      change(applyMove(state, move), 'move', deepFreeze({ ...move }));
      return { ok: true };
    },

    /**
     * Put a whole state in place, for undo, redo and loading a saved game.
     * Keeps the very object it is given, and freezes it. Throws if it is not a sound state.
     * @param {object} next
     * @param {{cause: 'undo'|'redo'|'load', move?: object|null}} why move: the move undone or redone
     */
    replace(next, { cause, move = null }) {
      if (!REPLACE_CAUSES.includes(cause)) throw new Error(`Unknown cause: ${cause}`);
      const problems = stateProblems(next);
      if (problems.length) throw new Error(`Not a sound state: ${problems.join('; ')}`);
      change(next, cause, move);
    },

    /** Call subscriber(change) after every change. Returns a function that stops it. */
    subscribe(subscriber) {
      subscribers.add(subscriber);
      return () => subscribers.delete(subscriber);
    },
  };
}
