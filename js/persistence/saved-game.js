// PIECE (f): saving the game and taking it up again. Never touches the page.
import { applyMove } from '../rules/moves.js';
import { stateProblems } from '../rules/validate.js';
import { load, remove, save } from './storage.js';

export const SAVE_VERSION = 1;
const KEY = 'game';
const MAX_ID = 100;

/**
 * @typedef {object} SavedGame
 * @property {number} version
 * @property {string} id which game this is, so statistics count it once
 * @property {{played: boolean, won: boolean}} counted whether it is already in the statistics
 * @property {object} state
 * @property {{undo: object[], redo: object[]}} history
 * @property {{score: number, moves: number, seconds: number}} score
 */

/** A fresh id for a dealt game. */
export function newGameId() {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch {
    // Not a secure context, so make one up below.
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isCount = (value) => Number.isInteger(value) && value >= 0;

/** Deep equality for plain JSON data, ignoring the order of keys. */
function sameValue(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((v, i) => sameValue(v, b[i]));
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => Object.hasOwn(b, key) && sameValue(a[key], b[key]));
}

/** True when every entry has a sound state and the undo and redo lists really reach the state. */
export function historyIsSound(history, state) {
  if (!isObject(history) || !Array.isArray(history.undo) || !Array.isArray(history.redo)) return false;
  for (const entry of [...history.undo, ...history.redo]) {
    if (!isObject(entry) || !isObject(entry.move)) return false;
    if (stateProblems(entry.state).length) return false;
  }

  let current = state;
  for (let i = history.undo.length - 1; i >= 0; i--) {
    const { state: before, move } = history.undo[i];
    let after;
    try {
      after = applyMove(before, move);
    } catch {
      return false;
    }
    if (!sameValue(after, current)) return false;
    current = before;
  }

  current = state;
  for (let i = history.redo.length - 1; i >= 0; i--) {
    const { state: after, move } = history.redo[i];
    let expected;
    try {
      expected = applyMove(current, move);
    } catch {
      return false;
    }
    if (!sameValue(expected, after)) return false;
    current = after;
  }
  return true;
}

function validScore(score) {
  if (!isObject(score)) return false;
  if (!isCount(score.score) || !isCount(score.moves) || !isCount(score.seconds)) return false;
  if (score.started !== undefined && typeof score.started !== 'boolean') return false;
  if (score.scoreUndo !== undefined && !isScoreStack(score.scoreUndo)) return false;
  if (score.scoreRedo !== undefined && !isScoreStack(score.scoreRedo)) return false;
  return true;
}

const isScoreStack = (list) => Array.isArray(list) && list.every(isCount);

function validCounted(counted) {
  return (
    isObject(counted) &&
    typeof counted.played === 'boolean' &&
    typeof counted.won === 'boolean'
  );
}

/**
 * A sound saved game made from whatever came out of storage, or null when it is damaged,
 * outdated or impossible (a missing or doubled card, a history that does not add up).
 * @returns {SavedGame|null}
 */
export function parseSavedGame(raw) {
  if (!isObject(raw) || raw.version !== SAVE_VERSION) return null;
  if (typeof raw.id !== 'string' || raw.id.length === 0 || raw.id.length > MAX_ID) return null;
  if (stateProblems(raw.state).length) return null;
  if (!validCounted(raw.counted) || !validScore(raw.score)) return null;
  if (!historyIsSound(raw.history, raw.state)) return null;
  // The score keeper remembers one score per undo and redo entry, in step with the history.
  if (raw.history.undo.length > 0 && raw.score.scoreUndo === undefined) return null;
  if (raw.history.redo.length > 0 && raw.score.scoreRedo === undefined) return null;
  if (raw.score.scoreUndo !== undefined && raw.score.scoreUndo.length !== raw.history.undo.length) {
    return null;
  }
  if (raw.score.scoreRedo !== undefined && raw.score.scoreRedo.length !== raw.history.redo.length) {
    return null;
  }

  return {
    version: SAVE_VERSION,
    id: raw.id,
    counted: { played: raw.counted.played || raw.counted.won, won: raw.counted.won },
    state: raw.state,
    history: {
      undo: raw.history.undo.map((entry) => ({ state: entry.state, move: entry.move })),
      redo: raw.history.redo.map((entry) => ({ state: entry.state, move: entry.move })),
    },
    score: {
      score: raw.score.score,
      moves: raw.score.moves,
      seconds: raw.score.seconds,
      ...(raw.score.started === undefined ? {} : { started: raw.score.started }),
      ...(raw.score.scoreUndo === undefined ? {} : { scoreUndo: [...raw.score.scoreUndo] }),
      ...(raw.score.scoreRedo === undefined ? {} : { scoreRedo: [...raw.score.scoreRedo] }),
    },
  };
}

/** The saved game from storage, or null. A damaged save is dropped quietly. */
export function loadSavedGame(storage) {
  const raw = load(KEY, storage);
  if (raw == null) return null;
  const saved = parseSavedGame(raw);
  if (!saved) remove(KEY, storage);
  return saved;
}

/** Plain data for the current game, ready for JSON. */
export function snapshotGame(game, { id, counted }) {
  return {
    version: SAVE_VERSION,
    id,
    counted: { played: !!counted?.played, won: !!counted?.won },
    state: game.store.getState(),
    history: game.history.snapshot(),
    score: game.score.snapshot(),
  };
}

/**
 * Save the game in progress. Returns false when storage is blocked or full.
 * A full storage first loses the undo history, so the position and score still survive.
 */
export function saveGame(game, { id, counted }, storage) {
  if (!id || !game.store.getState()) return false;
  const data = snapshotGame(game, { id, counted });
  if (save(KEY, data, storage)) return true;
  data.history = { undo: [], redo: [] };
  data.score = { ...data.score, scoreUndo: [], scoreRedo: [] };
  return save(KEY, data, storage);
}

/** Remove the saved game, e.g. when it was damaged and cannot be resumed. */
export function forgetSavedGame(storage) {
  remove(KEY, storage);
}

/** Put a validated saved game in place. Returns false when the store refuses its state. */
export function restoreSavedGame(game, saved) {
  try {
    game.store.replace(saved.state, { cause: 'load' });
  } catch {
    return false;
  }
  game.history.restore(saved.history);
  game.score.restore(saved.score);
  return true;
}

/**
 * Put the saved game in place: store.replace(state, { cause: 'load' }), then history.restore
 * and score.restore, because a load resets both.
 * @returns {SavedGame|null} the game put in place, or null so main.js deals a new one
 */
export function resumeGame(game, storage) {
  const saved = loadSavedGame(storage);
  if (!saved) return null;
  if (!restoreSavedGame(game, saved)) {
    forgetSavedGame(storage);
    return null;
  }
  return saved;
}
