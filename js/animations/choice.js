// Choosing a win celebration and remembering the player's choice and the last one played.
import { load, save } from '../persistence/storage.js';
import { CELEBRATIONS } from '../../src/celebration/registry.js';

export const SURPRISE = 'surprise';
export const SURPRISE_NAME = 'Surprise me';
export const LAST_CELEBRATION_KEY = 'lastCelebration';

/** The settings choices: Surprise me first, then the named celebrations in registry order. */
export function celebrationChoices(celebrations = CELEBRATIONS) {
  return [
    { id: SURPRISE, name: SURPRISE_NAME },
    ...celebrations.map(({ id, name }) => ({ id, name })),
  ];
}

/** True for Surprise me or the id of a celebration in the list. */
export function isValidCelebrationChoice(value, celebrations = CELEBRATIONS) {
  if (value === SURPRISE) return true;
  return celebrations.some((entry) => entry.id === value);
}

/** A saved or picked choice, or Surprise me when it names no celebration in the list. */
export function normalizeCelebrationChoice(value, celebrations = CELEBRATIONS) {
  if (value !== SURPRISE && !celebrations.some((entry) => entry.id === value)) return SURPRISE;
  return value;
}

/**
 * Pick the celebration for one show. A named choice plays itself; Surprise me picks at
 * random, never the one played last when the list has more than one entry.
 */
export function pickCelebration({
  celebrations = CELEBRATIONS, choice = SURPRISE, lastId = null, random = Math.random,
} = {}) {
  if (!celebrations.length) return null;
  const named = choice === SURPRISE ? null : celebrations.find((entry) => entry.id === choice);
  if (named) return named;
  const pool = celebrations.length > 1 && lastId
    ? celebrations.filter((entry) => entry.id !== lastId)
    : celebrations;
  const options = pool.length ? pool : celebrations;
  const roll = random();
  const index = Number.isFinite(roll)
    ? Math.min(options.length - 1, Math.max(0, Math.floor(roll * options.length)))
    : 0;
  return options[index];
}

/**
 * Remembers the last celebration played, in storage when it works and in memory
 * otherwise, and picks the next one for a win or a preview.
 */
export function createCelebrationChooser({
  celebrations = CELEBRATIONS, storage, random = Math.random,
} = {}) {
  let lastId = load(LAST_CELEBRATION_KEY, storage);
  if (!celebrations.some((entry) => entry.id === lastId)) lastId = null;

  return {
    lastId: () => lastId,
    /** Pick, remember and return the entry for this show. */
    next(choice = SURPRISE) {
      const entry = pickCelebration({ celebrations, choice, lastId, random });
      if (entry) {
        lastId = entry.id;
        save(LAST_CELEBRATION_KEY, lastId, storage);
      }
      return entry;
    },
  };
}
