// PIECE (f): saving, resuming and statistics. The settings are in settings.js.
import { isWon } from '../rules/win.js';
import {
  loadSavedGame,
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

  /** Save the current game, including the live time. Returns false when nothing could be saved. */
  function saveNow() {
    if (!gameId) return false;
    return saveGame(game, { id: gameId, counted }, storage);
  }

  /** Hear one store change. Call it in the order main.js subscribes: after history and score. */
  function recordChange(change) {
    const { cause, state } = change;
    if (cause === 'load') return; // resume() already has this saved game in hand

    if (cause === 'new') {
      // Leaving a played game that was not won breaks the present streak.
      if (counted.played && !counted.won) {
        stats.clearStreak();
        onStatsChange?.();
      } else if (gameId === null) {
        // A ?seed= URL deals without resuming; an abandoned saved game still breaks the streak.
        const abandoned = loadSavedGame(storage);
        if (abandoned?.counted.played && !abandoned.counted.won) {
          stats.clearStreak();
          onStatsChange?.();
        }
      }
      gameId = newGameId();
      counted = { played: false, won: false };
      saveNow();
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

    // A won game is saved too, already counted, so reloading keeps it and cannot count it twice.
    saveNow();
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
      saveNow();
    }
    onStatsChange?.();
  }

  return { recordChange, resume, resetStats, saveNow };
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

  // Keep the time up to the moment the page is left or hidden, without counting the break.
  const doc = globalThis.document;
  doc?.addEventListener('visibilitychange', () => {
    if (doc.hidden) persistence.saveNow();
  });
  globalThis.addEventListener?.('pagehide', () => persistence.saveNow());

  return {
    /** Put the saved game in place. Returns false when there is none. main.js calls it once, at the start. */
    resume: () => persistence.resume(),
  };
}
