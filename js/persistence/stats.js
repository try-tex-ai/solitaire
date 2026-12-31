// PIECE (f): statistics, such as games played and won. The counting never touches the page;
// installStatsPanel does.
import { createPanel } from './panels.js';
import { load, save } from './storage.js';

export const STATS_VERSION = 1;
const KEY = 'stats';

export function emptyStats() {
  return {
    version: STATS_VERSION,
    played: 0,
    won: 0,
    streak: 0,
    bestStreak: 0,
    bestSeconds: null,
    fewestMoves: null,
  };
}

const isCount = (value) => Number.isInteger(value) && value >= 0;

/** A sound statistics record made from storage. Damaged data starts again at zero. */
export function normalizeStats(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyStats();
  if (raw.version !== STATS_VERSION) return emptyStats();
  const { played, won, streak, bestStreak, bestSeconds, fewestMoves } = raw;
  if (!isCount(played) || !isCount(won) || !isCount(streak) || !isCount(bestStreak)) {
    return emptyStats();
  }
  if (won > played || streak > bestStreak || bestStreak > won) return emptyStats();
  if (bestSeconds !== null && !(Number.isFinite(bestSeconds) && bestSeconds >= 0)) {
    return emptyStats();
  }
  if (fewestMoves !== null && !isCount(fewestMoves)) return emptyStats();
  return {
    version: STATS_VERSION,
    played,
    won,
    streak,
    bestStreak,
    bestSeconds: bestSeconds === null ? null : Math.floor(bestSeconds),
    fewestMoves,
  };
}

/** The share of played games that were won, as a whole percent, or null before any game. */
export function winRate(stats) {
  return stats.played > 0 ? Math.round((stats.won / stats.played) * 100) : null;
}

/** Seconds as m:ss, or h:mm:ss. */
export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  const two = (n) => String(n).padStart(2, '0');
  return hours ? `${hours}:${two(minutes)}:${two(rest)}` : `${minutes}:${two(rest)}`;
}

/** A game is counted as played from its first move. */
export function countPlayed(stats) {
  return { ...stats, played: stats.played + 1 };
}

/** Count a win, keeping the best time and fewest moves. Each game is counted once by the caller. */
export function countWin(stats, { seconds = 0, moves = 0 } = {}) {
  const won = stats.won + 1;
  const played = Math.max(stats.played, won);
  const streak = stats.streak + 1;
  // A score stub without a timer reports 0 seconds; that is no time to record yet.
  const time = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : null;
  const moveCount = isCount(moves) && moves > 0 ? moves : null;
  return {
    ...stats,
    played,
    won,
    streak,
    bestStreak: Math.max(stats.bestStreak, streak),
    bestSeconds: time === null ? stats.bestSeconds : Math.min(stats.bestSeconds ?? time, time),
    fewestMoves: moveCount === null ? stats.fewestMoves : Math.min(stats.fewestMoves ?? moveCount, moveCount),
  };
}

/** A played game that was not won ends the present streak. */
export function clearStreak(stats) {
  return stats.streak === 0 ? stats : { ...stats, streak: 0 };
}

/** The rows the statistics panel shows, as [label, value] pairs. */
export function statsRows(stats) {
  const rate = winRate(stats);
  return [
    ['Games played', String(stats.played)],
    ['Games won', String(stats.won)],
    ['Win rate', rate === null ? '—' : `${rate}%`],
    ['Current streak', String(stats.streak)],
    ['Best streak', String(stats.bestStreak)],
    ['Best time', stats.bestSeconds === null ? '—' : formatTime(stats.bestSeconds)],
    ['Fewest moves', stats.fewestMoves === null ? '—' : String(stats.fewestMoves)],
  ];
}

/** The counted statistics, kept in storage. Plain data in, plain data out. */
export function createStatsStore(storage) {
  let data = normalizeStats(load(KEY, storage));
  const commit = (next) => {
    data = next;
    save(KEY, data, storage);
  };
  return {
    get: () => ({ ...data }),
    played: () => commit(countPlayed(data)),
    won: (result) => commit(countWin(data, result)),
    clearStreak() {
      const next = clearStreak(data);
      if (next !== data) commit(next);
    },
    reset() {
      commit(emptyStats());
    },
  };
}

/** The Statistics button and panel. Works with mouse, touch, keyboard and screen readers. */
export function installStatsPanel(game, stats, { onReset }) {
  const openButton = document.createElement('button');
  openButton.type = 'button';
  openButton.textContent = 'Stats';
  openButton.setAttribute('aria-haspopup', 'dialog');

  const list = document.createElement('dl');
  list.className = 'stats-list';
  list.setAttribute('aria-live', 'polite');

  const confirmBox = document.createElement('div');
  confirmBox.className = 'confirm-box';
  confirmBox.hidden = true;
  const confirmText = document.createElement('p');
  confirmText.textContent = 'Reset all statistics? This cannot be undone.';
  const keepButton = document.createElement('button');
  keepButton.type = 'button';
  keepButton.textContent = 'Cancel';
  const confirmButton = document.createElement('button');
  confirmButton.type = 'button';
  confirmButton.className = 'danger';
  confirmButton.textContent = 'Reset';
  confirmBox.append(confirmText, keepButton, confirmButton);

  const resetButton = document.createElement('button');
  resetButton.type = 'button';
  resetButton.textContent = 'Reset statistics';

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.textContent = 'Close';

  function refresh() {
    list.replaceChildren();
    for (const [label, value] of statsRows(stats.get())) {
      const term = document.createElement('dt');
      term.textContent = label;
      const detail = document.createElement('dd');
      detail.textContent = value;
      list.append(term, detail);
    }
  }

  function hideConfirm() {
    confirmBox.hidden = true;
    resetButton.hidden = false;
  }

  const panel = createPanel({
    id: 'stats-panel',
    title: 'Statistics',
    content: [list, confirmBox],
    footer: [resetButton, closeButton],
    onOpen() {
      hideConfirm();
      refresh();
    },
    onClose: hideConfirm,
  });

  closeButton.addEventListener('click', panel.close);

  openButton.addEventListener('click', () => panel.open(openButton));

  resetButton.addEventListener('click', () => {
    resetButton.hidden = true;
    confirmBox.hidden = false;
    keepButton.focus();
  });

  keepButton.addEventListener('click', () => {
    hideConfirm();
    resetButton.focus();
  });

  confirmButton.addEventListener('click', () => {
    onReset();
    hideConfirm();
    refresh();
    resetButton.focus();
  });

  game.slots.settings.append(openButton);
  refresh();
  return { refresh };
}
