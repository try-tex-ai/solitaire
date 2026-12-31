// PIECE (f): saving, resuming and statistics. The settings are in settings.js.
import { isWon } from '../rules/win.js';
import {
  forgetSavedGame,
  newGameId,
  resumeGame,
  saveGame,
} from './saved-game.js';
import { createStatsStore, installStatsPanel } from './stats.js';

/**
 * The part of saving and statistics that never touches the page, so that tests can drive it
 * with a fake storage and a real store.
 */
export function createPersistence(game, { stats = createStatsStore(), storage, onStatsChange } = {}) {
  let gameId = null;
  let counted = { played: false, won: false };

  /** Hear one store change. Call it in the order main.js subscribes: after history and score. */
  function recordChange(change) {
    const { cause, state } = change;
    if (cause === 'load') return; // resume() already has this saved game in hand

    if (cause === 'new') {
      // Leaving a played game that was not won breaks the present streak.
      if (counted.played && !counted.won) {
        stats.clearStreak();
        onStatsChange?.();
      }
      gameId = newGameId();
      counted = { played: false, won: false };
      saveGame(game, { id: gameId, counted }, storage);
      return;
    }

    if (cause === 'move') {
      let changed = false;
      if (!counted.played) {
        stats.played();
        counted.played = true;
        changed = true;
      }
      if (isWon(state) && !counted.won) {
        const { seconds, moves } = game.score.get();
        stats.won({ seconds, moves });
        counted.won = true;
        changed = true;
      }
      if (changed) onStatsChange?.();
    }

    // A won game is not resumed; after undoing the win it is saved again, still counted.
    if (isWon(state)) forgetSavedGame(storage);
    else saveGame(game, { id: gameId, counted }, storage);
  }

  function resume() {
    const saved = resumeGame(game, storage);
    if (!saved) return false;
    gameId = saved.id;
    counted = { ...saved.counted };
    onStatsChange?.();
    return true;
  }

  function resetStats() {
    stats.reset();
    if (gameId) {
      counted = { played: false, won: false };
      const state = game.store.getState();
      if (state && !isWon(state)) saveGame(game, { id: gameId, counted }, storage);
    }
    onStatsChange?.();
  }

  return { recordChange, resume, resetStats };
}

/** @returns {{resume: () => boolean}} */
export function installPersistence(game) {
  const stats = createStatsStore();
  let panel = null;
  const persistence = createPersistence(game, {
    stats,
    onStatsChange: () => panel?.refresh(),
  });

  panel = installStatsPanel(game, stats, {
    onReset() {
      persistence.resetStats();
      game.announce('Statistics reset.');
    },
  });

  game.store.subscribe((change) => persistence.recordChange(change));

  return {
    /** Put the saved game in place. Returns false when there is none. main.js calls it once, at the start. */
    resume: () => persistence.resume(),
  };
}
