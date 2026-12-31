// PIECE (c): undo, redo and hints. Fills #slot-history. Styled by css/history.css.
import { createHistory } from './history.js';
import { createHintTracker, trackHistoryChange } from './hints.js';
import { cardName } from '../rules/cards.js';
import { getPile } from '../rules/piles.js';

export const HINT_MS = 5000;
const NO_HINT = 'No useful move from here. Undo is worth a try.';

const PILE_NAMES = {
  stock: 'the stock',
  waste: 'the waste',
};

function placeName(id) {
  if (PILE_NAMES[id]) return PILE_NAMES[id];
  const [kind, index] = id.split('-');
  return `${kind === 'foundation' ? 'foundation' : 'column'} ${Number(index) + 1}`;
}

function describe(state, move) {
  if (move.type === 'draw') return 'Hint: draw from the stock.';
  if (move.type === 'recycle') return 'Hint: turn the waste over.';
  const moved = getPile(state, move.from).slice(-move.count);
  const what = move.count === 1 ? `the ${cardName(moved[0])}` : `${move.count} cards`;
  return `Hint: move ${what} from ${placeName(move.from)} to ${placeName(move.to)}.`;
}

function isTypingTarget(target) {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('input, textarea, select, [contenteditable], dialog, [role="dialog"]'));
}

export function installHistory(game) {
  const { store, slots, announce, renderer } = game;
  const history = createHistory(store);
  const hintTracker = createHintTracker(store.getState());

  const button = (label, act) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.addEventListener('click', act);
    slots.history.append(el);
    return el;
  };
  const undo = button('Undo', () => { history.undo(); });
  const redo = button('Redo', () => { history.redo(); });
  const hint = button('Hint', () => { showHint(); });
  undo.title = 'Undo (Ctrl+Z or Cmd+Z)';
  redo.title = 'Redo (Ctrl+Shift+Z, Cmd+Shift+Z or Ctrl+Y)';
  hint.title = 'Show a useful move';
  undo.setAttribute('aria-keyshortcuts', 'Control+Z Meta+Z');
  redo.setAttribute('aria-keyshortcuts', 'Control+Shift+Z Meta+Shift+Z Control+Y Meta+Y');

  let hintMoves = [];
  let hintIndex = -1;
  let hintState = null;
  let hintTimer = null;
  let markedCards = [];
  let markedPiles = [];

  function clearMarks() {
    for (const el of markedCards) el.classList.remove('is-hint-source');
    for (const el of markedPiles) el.classList.remove('is-hint-source', 'is-hint-destination');
    markedCards = [];
    markedPiles = [];
    if (hintTimer !== null) {
      clearTimeout(hintTimer);
      hintTimer = null;
    }
  }

  function markPile(id, className) {
    const el = renderer.pileElement(id);
    if (!el) return;
    el.classList.add(className);
    markedPiles.push(el);
  }

  function markHint(move) {
    if (move.type === 'draw') {
      markPile('stock', 'is-hint-source');
      markPile('waste', 'is-hint-destination');
      return;
    }
    if (move.type === 'recycle') {
      markPile('waste', 'is-hint-source');
      markPile('stock', 'is-hint-destination');
      return;
    }
    const source = renderer.pileElement(move.from);
    const cards = source ? [...source.children].slice(-move.count) : [];
    for (const el of cards) {
      el.classList.add('is-hint-source');
      markedCards.push(el);
    }
    markPile(move.to, 'is-hint-destination');
  }

  function resetHintCycle() {
    clearMarks();
    hintMoves = [];
    hintIndex = -1;
    hintState = null;
  }

  function showHint() {
    const state = store.getState();
    clearMarks();
    if (!state) {
      announce(NO_HINT);
      return null;
    }

    if (state !== hintState) {
      hintState = state;
      hintMoves = hintTracker.hints(state);
      hintIndex = 0;
    } else if (hintMoves.length) {
      hintIndex = (hintIndex + 1) % hintMoves.length;
    }

    if (!hintMoves.length) {
      announce(NO_HINT);
      return null;
    }

    const move = hintMoves[hintIndex];
    markHint(move);
    announce(describe(state, move));
    hintTimer = setTimeout(clearMarks, HINT_MS);
    return move;
  }

  const refresh = () => {
    undo.disabled = !history.canUndo();
    redo.disabled = !history.canRedo();
  };
  store.subscribe((change) => {
    trackHistoryChange(hintTracker, change);
    refresh();
    resetHintCycle();
  });
  refresh();

  const restore = (data) => {
    history.restore(data);
    hintTracker.rebuild(data?.undo, store.getState());
    resetHintCycle();
    refresh();
  };

  function onKeyDown(event) {
    if (event.defaultPrevented || event.isComposing || event.altKey) return;
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    const isUndo = key === 'z' && !event.shiftKey;
    const isRedo = (key === 'z' && event.shiftKey) || key === 'y';
    if (!isUndo && !isRedo) return;
    if (isTypingTarget(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (isUndo) history.undo();
    else history.redo();
  }
  window.addEventListener('keydown', onKeyDown, true);

  return { ...history, hint: showHint, clearHint: clearMarks, restore };
}
