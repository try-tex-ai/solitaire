// PIECE (f): saving, resuming and statistics. The settings are in settings.js.
import { resumeGame, saveGame } from './saved-game.js';
import { recordChange } from './stats.js';

/** @returns {{resume: () => boolean}} */
export function installPersistence(game) {
  game.store.subscribe((change) => {
    saveGame(game);
    recordChange(change);
  });
  return {
    /** Put the saved game in place. Returns false when there is none. main.js calls it once, at the start. */
    resume: () => resumeGame(game),
  };
}
