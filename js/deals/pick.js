// Picks a seed for a new game from the offline-proven winnable deals. Nothing here
// solves a deal: the lists in winnable.js are made ahead of time by scripts/.
import { WINNABLE_SEEDS } from './winnable.js';

/** How many recent picks in this page visit are not offered again. */
export const RECENT_LIMIT = 10;
const STORAGE_KEY = 'solitaire.deals.recent';

const tabStorage = () => {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
};

function readRecent(storage, limit) {
  try {
    const stored = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null');
    if (!Array.isArray(stored)) return [];
    return stored
      .filter((seed) => Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff)
      .slice(-limit);
  } catch {
    return [];
  }
}

function writeRecent(storage, recent) {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(recent));
  } catch {
    // Storage can be full or switched off; the in-memory list still avoids repeats.
  }
}

/**
 * Make a picker that remembers the seeds it has just picked for this visit.
 * @param {{
 *   lists?: Record<number, number[]> | undefined,
 *   random?: () => number,
 *   recentLimit?: number,
 *   storage?: {getItem: (key: string) => string | null, setItem: (key: string, value: string) => void} | null,
 * }} options
 */
export function createSeedPicker({
  lists = WINNABLE_SEEDS,
  random = Math.random,
  recentLimit = RECENT_LIMIT,
  storage = tabStorage(),
} = {}) {
  const recent = readRecent(storage, recentLimit);

  function remember(seed) {
    recent.push(seed);
    if (recent.length > recentLimit) recent.shift();
    writeRecent(storage, recent);
  }

  return {
    /**
     * Pick a whole-number seed for drawCount (1 or 3). A missing or empty list for the
     * setting falls back to a random seed so a game can always be dealt.
     */
    pick(drawCount) {
      const list = lists?.[drawCount];
      let seed;
      if (Array.isArray(list) && list.length > 0) {
        const blocked = new Set(recent);
        const fresh = list.filter((candidate) => !blocked.has(candidate));
        const pool = fresh.length ? fresh : list;
        const index = Math.min(pool.length - 1, Math.floor(random() * pool.length));
        seed = pool[index];
      } else {
        seed = Math.min(0xffffffff, Math.floor(random() * 2 ** 32));
      }
      remember(seed);
      return seed;
    },

    /** The seeds picked lately, oldest first. */
    recent: () => [...recent],
  };
}

/** The picker the page uses: one for the visit, so recent deals are not repeated. */
export const pickSeed = createSeedPicker().pick;
