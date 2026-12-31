// Auto-finish: the Finish button, the A key, and ways to stop. Styled by css/finish.css.
import { canFinish } from './rules.js';
import { createFinishRunner } from './runner.js';

const REDUCE_MOTION = '(prefers-reduced-motion: reduce)';
const LABEL = 'Finish the game automatically';
const KEY = 'a';

/** Keys belong to a control, a menu or a dialog while it has the focus. */
function leavesKeysAlone(target) {
  return Boolean(
    target?.closest?.('input, select, textarea, button, a[href], dialog, [role="dialog"], [contenteditable]'),
  );
}

/** Escape still stops a run when a button has focus, but not while a dialog or field does. */
function inFieldOrDialog(target) {
  return Boolean(
    target?.closest?.('input, select, textarea, dialog, [role="dialog"], [contenteditable]'),
  );
}

export function installFinish(game) {
  const { store, announce } = game;
  const reduceQuery = globalThis.matchMedia?.(REDUCE_MOTION);
  const reducedMotion = () => Boolean(reduceQuery?.matches);

  let button = null;
  let swallowClick = false;
  let swallowTimer = null;
  const toolbar = document.querySelector('.toolbar');
  const heading = toolbar?.querySelector?.('h1') ?? null;
  const titleBox = heading?.closest?.('.toolbar-title') ?? heading;

  function sync() {
    if (!button) return;
    const available = canFinish(store.getState());
    const running = runner.isRunning();
    button.hidden = !available;
    button.disabled = running;
    button.textContent = running ? 'Finishing…' : 'Finish';
    if (running) button.setAttribute('aria-busy', 'true');
    else button.removeAttribute('aria-busy');
    heading?.classList.toggle('is-finish-ready', available);
  }

  const runner = createFinishRunner(game, {
    reducedMotion,
    onChange: () => sync(),
  });

  button = document.createElement('button');
  button.type = 'button';
  button.className = 'finish-button';
  button.hidden = true;
  button.textContent = 'Finish';
  button.setAttribute('aria-label', LABEL);
  button.setAttribute('aria-keyshortcuts', 'A');
  button.title = `${LABEL} (A)`;
  button.addEventListener('click', () => {
    if (runner.isRunning()) return;
    runner.start();
    sync();
  });
  // In the toolbar, sharing the title's place. The heading keeps its space, so the
  // button never shifts the other controls, grows the toolbar, moves the board or
  // covers a card.
  const host = titleBox ?? toolbar ?? document.body;
  host.append(button);

  store.subscribe(() => sync());
  sync();

  function stopWithTableClick() {
    swallowClick = true;
    if (swallowTimer !== null) clearTimeout(swallowTimer);
    swallowTimer = setTimeout(() => {
      swallowClick = false;
      swallowTimer = null;
    }, 1000);
  }

  function clearSwallow() {
    swallowClick = false;
    if (swallowTimer !== null) {
      clearTimeout(swallowTimer);
      swallowTimer = null;
    }
  }

  // Any press stops the run. A press on the table does not become a drag or a click on the board.
  document.addEventListener('pointerdown', (event) => {
    if (swallowClick) clearSwallow();
    if (!runner.isRunning()) return;
    if (event.target === button || button.contains(event.target)) return;
    const onTable = Boolean(event.target.closest?.('.table, #board'));
    if (!runner.stop()) return;
    announce('Finish stopped.');
    if (onTable) {
      stopWithTableClick();
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);

  document.addEventListener('click', (event) => {
    if (!swallowClick) return;
    if (!event.target.closest?.('.table, #board')) return;
    clearSwallow();
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  }, true);

  document.addEventListener('pointercancel', clearSwallow, true);

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') {
      if (runner.isRunning() && !inFieldOrDialog(event.target)) {
        event.preventDefault();
        if (runner.stop()) announce('Finish stopped.');
      }
      return;
    }
    if (event.key.toLowerCase() !== KEY || event.repeat) return;
    if (leavesKeysAlone(event.target)) return;
    if (runner.isRunning()) return;
    if (runner.start()) event.preventDefault();
  });

  return {
    start: () => runner.start(),
    stop: () => runner.stop(),
    isRunning: () => runner.isRunning(),
    isAvailable: () => canFinish(store.getState()),
  };
}
