// PIECE (d): score, move count and timer. Fills #slot-score. Styled by css/score.css.
import { isWon } from '../rules/win.js';
import { createScoreKeeper } from './score.js';
import { createTimer, formatTime } from './timer.js';

function createValue(doc, label, key) {
  const item = doc.createElement('span');
  item.className = 'score-item';
  const name = doc.createElement('span');
  name.className = 'score-label';
  name.textContent = label;
  const value = doc.createElement('span');
  value.className = `score-value score-value--${key}`;
  value.textContent = key === 'time' ? '00:00' : '0';
  item.append(name, value);
  return { item, value };
}

const wholeSeconds = (value) =>
  Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

/**
 * @returns {{get: () => {score: number, moves: number, seconds: number}, snapshot: () => object, restore: (data: object) => void}}
 */
export function installScore({ store, slots }, options = {}) {
  const doc = options.document ?? globalThis.document;
  const keeper = createScoreKeeper();
  let started = false;
  let hidden = Boolean(doc?.hidden);
  let shown = { score: null, moves: null, time: null };

  const panel = doc.createElement('div');
  panel.className = 'score-panel';
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', 'Game progress');
  const scoreEl = createValue(doc, 'Score', 'score');
  const movesEl = createValue(doc, 'Moves', 'moves');
  const timeEl = createValue(doc, 'Time', 'time');
  panel.append(scoreEl.item, movesEl.item, timeEl.item);
  slots.score.append(panel);

  const timer = createTimer({
    now: options.now ?? (() => Date.now()),
    setInterval: options.setInterval ?? ((fn, ms) => globalThis.setInterval(fn, ms)),
    clearInterval: options.clearInterval ?? ((id) => globalThis.clearInterval(id)),
    tickMs: options.tickMs ?? 1000,
    onTick: () => paint(),
  });

  function paint() {
    const { score, moves } = keeper.get();
    const values = [
      ['score', scoreEl.value, String(score)],
      ['moves', movesEl.value, String(moves)],
      ['time', timeEl.value, formatTime(timer.getSeconds())],
    ];
    for (const [key, el, text] of values) {
      if (shown[key] !== text) {
        shown[key] = text;
        el.textContent = text;
      }
    }
  }

  /** Run the clock only while a game is under way, visible, and not yet won. */
  function syncTimer(state) {
    if (started && !hidden && state && !isWon(state)) timer.start();
    else timer.stop();
  }

  store.subscribe((change) => {
    keeper.applyChange(change);
    if (change.cause === 'new' || change.cause === 'load') {
      started = false;
      timer.reset(0);
    } else if (change.cause === 'move' || change.cause === 'redo') {
      started = true; // the first move starts the clock
    }
    syncTimer(change.state);
    paint();
  });

  const onVisibility = () => {
    hidden = Boolean(doc?.hidden);
    syncTimer(store.getState());
    paint();
  };
  doc?.addEventListener?.('visibilitychange', onVisibility);

  paint();

  return {
    /** Current values as plain data. */
    get: () => ({ ...keeper.get(), seconds: timer.getSeconds() }),

    /**
     * Plain JSON data for saving: { score, moves, seconds, started, scoreUndo, scoreRedo }.
     * scoreUndo and scoreRedo remember the score around moves so undo stays exact.
     */
    snapshot: () => ({
      ...keeper.snapshot(),
      seconds: timer.getSeconds(),
      started,
    }),

    /** Put back a snapshot. Call it after store.replace(..., { cause: 'load' }), which starts from nothing. */
    restore(data) {
      const safe = data && typeof data === 'object' ? data : {};
      keeper.restore(safe);
      const seconds = wholeSeconds(safe.seconds);
      started = typeof safe.started === 'boolean'
        ? safe.started
        : keeper.get().moves > 0 || seconds > 0;
      timer.reset(seconds);
      syncTimer(store.getState());
      paint();
    },
  };
}
