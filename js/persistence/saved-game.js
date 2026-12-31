// PIECE (f), STUB: saving the game and taking it up again.

/** @typedef {{state: object, history: object, score: object}} SavedGame */

/**
 * To do: after each change save { state, history: game.history.snapshot(), score: game.score.snapshot() }
 * with storage.js, and forget it when the game is won.
 */
export function saveGame(game) {}

/**
 * To do: load a SavedGame. store.replace(state, { cause: 'load' }) throws when the state is not
 * sound; after it, call game.history.restore(history) and game.score.restore(score).
 * @returns {boolean} true when a game was put in place. false makes main.js deal a new one.
 */
export function resumeGame(game) {
  return false;
}
