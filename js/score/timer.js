// PIECE (d): the game clock. Never touches the page.

/** Seconds as mm:ss (minutes may grow past 99). */
export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

/**
 * A stopwatch with injectable clock and interval functions, for fake-clock tests.
 * `start()` starts or resumes, `stop()` freezes the elapsed time, `reset(seconds)` puts
 * the clock at a saved value and stops it until `start()` is called again.
 * `onTick` is only for refreshing the page; it never decides the elapsed time.
 */
export function createTimer({
  now = () => Date.now(),
  setInterval: startInterval = (fn, ms) => globalThis.setInterval(fn, ms),
  clearInterval: stopInterval = (id) => globalThis.clearInterval(id),
  tickMs = 1000,
  onTick = () => {},
} = {}) {
  let baseMs = 0;
  let runningSince = null;
  let ticker = null;

  const elapsedMs = () => baseMs + (runningSince === null ? 0 : Math.max(0, now() - runningSince));
  const getSeconds = () => Math.floor(elapsedMs() / 1000);

  function clearTicker() {
    if (ticker !== null) {
      stopInterval(ticker);
      ticker = null;
    }
  }

  return {
    isRunning: () => runningSince !== null,
    getSeconds,

    start() {
      if (runningSince !== null) return;
      runningSince = now();
      if (ticker === null) ticker = startInterval(() => onTick(getSeconds()), tickMs);
    },

    stop() {
      if (runningSince !== null) {
        baseMs += Math.max(0, now() - runningSince);
        runningSince = null;
      }
      clearTicker();
    },

    reset(seconds = 0) {
      clearTicker();
      runningSince = null;
      const whole = Math.max(0, Math.floor(Number(seconds) || 0));
      baseMs = whole * 1000;
    },
  };
}
