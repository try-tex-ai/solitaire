// Runs the automatic finish, one legal move at a time. Never touches the page.
import { canFinish, nextFinishMove } from './rules.js';

/** Timing for one run, in milliseconds. */
export const FINISH_TIMING = Object.freeze({
  targetMs: 3000, // aim for a whole run of about three seconds
  minStepMs: 60, // fast enough for a full board without piling up too many cards
  maxStepMs: 150, // not sluggish when only a few cards remain
  reducedStepMs: 0, // with reduced motion, step straight through without waiting
});

/** Delay before each card moves, so a run of `cardsRemaining` cards takes about targetMs. */
export function finishStepMs(cardsRemaining, timing = FINISH_TIMING) {
  const count = Number(cardsRemaining);
  if (!Number.isFinite(count) || count <= 0) return 0;
  const { targetMs, minStepMs, maxStepMs } = { ...FINISH_TIMING, ...timing };
  return Math.max(minStepMs, Math.min(maxStepMs, Math.round(targetMs / count)));
}

/**
 * Starts and stops the automatic finish. Each step is a normal store.dispatch of a
 * legal move, so history, score, statistics and saves see every card separately.
 * Any store change that is not one of the runner's own moves stops it.
 */
export function createFinishRunner(game, options = {}) {
  const { store } = game;
  const {
    setTimer = (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimer = (id) => globalThis.clearTimeout(id),
    reducedMotion = () => false,
    timing = FINISH_TIMING,
    onChange = () => {},
  } = options;

  let timer = null;
  let running = false;
  let ownStep = false;
  let stepMs = 0;

  function clearTimerNow() {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
  }

  function finish() {
    if (!running) return;
    running = false;
    clearTimerNow();
    onChange();
  }

  function schedule() {
    if (!running) return;
    const delay = reducedMotion() ? timing.reducedStepMs : stepMs;
    timer = setTimer(tick, delay);
  }

  function tick() {
    timer = null;
    if (!running) return;
    const state = store.getState();
    if (!canFinish(state)) {
      finish();
      return;
    }
    const move = nextFinishMove(state);
    if (!move) {
      finish();
      return;
    }

    let result;
    try {
      ownStep = true;
      result = store.dispatch(move);
    } catch (error) {
      finish();
      throw error;
    } finally {
      ownStep = false;
    }

    if (!running) return; // a change from elsewhere stopped the run
    if (!result.ok || !canFinish(store.getState())) {
      finish();
      return;
    }
    schedule();
  }

  store.subscribe(() => {
    if (ownStep || !running) return;
    // Anything else (undo, redo, new game, load, a manual move) stops the run.
    finish();
  });

  return {
    /** Start sending cards to the foundations. Returns false when unavailable or already running. */
    start() {
      if (running) return false;
      const state = store.getState();
      if (!canFinish(state)) return false;
      running = true;
      const remaining = state.tableau.reduce((total, pile) => total + pile.length, 0);
      stepMs = finishStepMs(remaining, timing);
      onChange();
      schedule();
      return true;
    },

    /** Stop cleanly. Returns false when it was not running. */
    stop() {
      if (!running) return false;
      finish();
      return true;
    },

    isRunning: () => running,
    isAvailable: () => canFinish(store.getState()),
  };
}
