// PIECE (a): playing with the keyboard.
// Piles and face-up cards are in the tab order; the store's rules decide every move.
import { PILES, getPile, pileKind } from '../rules/piles.js';
import { activateTarget, trySendToFoundation } from './click.js';
import { cardLabel, pileLabel } from './labels.js';

/** Keys belong to the page when one of these has the focus. */
function leavesKeysAlone(target) {
  return Boolean(
    target?.closest?.('input, select, textarea, button, a[href], dialog, [role="dialog"], [contenteditable]'),
  );
}

export function installKeyboard(game, selection) {
  const { store, board, renderer, announce } = game;
  let focused = null;

  for (const id of PILES) renderer.pileElement(id).tabIndex = 0;

  function refresh(state) {
    if (!state) return;
    for (const id of PILES) {
      renderer.pileElement(id).setAttribute('aria-label', pileLabel(state, id));
      const cards = getPile(state, id);
      cards.forEach((card, index) => {
        const el = renderer.cardElement(card.id);
        el.setAttribute('aria-label', cardLabel(state, id, index));
        el.tabIndex = pileKind(id) === 'tableau' && card.faceUp ? 0 : -1;
      });
    }
  }

  function restoreFocus() {
    if (!focused) return;
    const active = document.activeElement;
    const lost = !active || active === document.body || active === document.documentElement;
    if (!lost) return;
    let el = focused.kind === 'card' ? renderer.cardElement(focused.id) : renderer.pileElement(focused.id);
    if (!el) return;
    if (focused.kind === 'card' && el.classList.contains('is-face-down')) {
      el = el.closest('.pile') ?? el;
    }
    el.focus({ preventScroll: true });
  }

  store.subscribe((change) => {
    refresh(change.state);
    restoreFocus();
  });

  board.addEventListener('focusin', (event) => {
    const cardEl = event.target.closest?.('.card');
    if (cardEl) {
      focused = { kind: 'card', id: cardEl.dataset.card };
      return;
    }
    const pileEl = event.target.closest?.('.pile');
    if (pileEl) focused = { kind: 'pile', id: pileEl.dataset.pile };
  });

  document.addEventListener('focusin', (event) => {
    const target = event.target;
    if (!board.contains(target) && target !== document.body && target !== document.documentElement) {
      focused = null;
    }
  });

  board.addEventListener('pointerdown', (event) => {
    if (!event.target.closest?.('.card, .pile')) focused = null;
  });

  function focusPile(id) {
    renderer.pileElement(id)?.focus({ preventScroll: true });
  }

  function moveAcrossPiles(direction) {
    const pileEl = document.activeElement?.closest?.('.pile') ?? null;
    const current = pileEl ? PILES.indexOf(pileEl.dataset.pile) : -1;
    const next = current < 0 ? 0 : Math.max(0, Math.min(PILES.length - 1, current + direction));
    focusPile(PILES[next]);
  }

  function moveWithinColumn(key) {
    const active = document.activeElement;
    const pileEl = active?.closest?.('.pile') ?? null;
    if (!pileEl) return;
    const pile = pileEl.dataset.pile;
    if (pileKind(pile) !== 'tableau') return;
    const cards = getPile(store.getState(), pile);
    if (!cards.length) return;

    const cardEl = active.closest('.card');
    if (!cardEl) {
      const faceUp = cards.map((card, i) => (card.faceUp ? i : -1)).filter((i) => i >= 0);
      if (!faceUp.length) return;
      const index = key === 'ArrowUp' ? faceUp[0] : faceUp.at(-1);
      renderer.cardElement(cards[index].id).focus({ preventScroll: true });
      return;
    }

    const index = Number(cardEl.dataset.index);
    const next = index + (key === 'ArrowDown' ? 1 : -1);
    if (next < 0 || next >= cards.length || !cards[next].faceUp) {
      pileEl.focus({ preventScroll: true });
      return;
    }
    renderer.cardElement(cards[next].id).focus({ preventScroll: true });
  }

  function targetForElement(el) {
    const pileEl = el?.closest?.('.pile');
    if (!pileEl) return null;
    const pile = pileEl.dataset.pile;
    const cardEl = el.closest('.card');
    let index = cardEl ? Number(cardEl.dataset.index) : null;
    if (index === null && pileKind(pile) === 'tableau') {
      const cards = getPile(store.getState(), pile);
      if (cards.length) index = cards.length - 1;
    }
    return { pile, index };
  }

  function activateFocused() {
    const active = document.activeElement;
    if (!active || !board.contains(active)) return;
    const target = targetForElement(active);
    if (target) activateTarget(game, selection, target);
  }

  function undo() {
    if (!game.history?.undo) return;
    if (game.history.undo()) announce('Move undone.');
    else announce('Nothing to undo.');
  }

  function redo() {
    if (!game.history?.redo) return;
    if (game.history.redo()) announce('Move redone.');
    else announce('Nothing to redo.');
  }

  function hint() {
    if (typeof game.history?.hint === 'function') game.history.hint();
    else if (typeof game.history?.showHint === 'function') game.history.showHint();
    else announce('No hint is available.');
  }

  function sendFocusedToFoundation() {
    const active = document.activeElement;
    if (!active || !board.contains(active)) return;
    const target = targetForElement(active);
    if (!target) return;
    const result = trySendToFoundation(game, target);
    if (result === null) announce('No foundation takes that card.');
  }

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.isComposing || leavesKeysAlone(event.target)) return;
    const active = document.activeElement;
    const inBoard = Boolean(active && board.contains(active));

    if (event.key === 'Escape') {
      if (selection.get()) {
        selection.clear();
        announce('Selection cancelled.');
        event.preventDefault();
      }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (inBoard && (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar')) {
      event.preventDefault();
      if (!event.repeat) activateFocused();
      return;
    }
    if (inBoard && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      moveAcrossPiles(event.key === 'ArrowRight' ? 1 : -1);
      return;
    }
    if (inBoard && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      moveWithinColumn(event.key);
      return;
    }
    if (event.repeat) return;

    const key = event.key.toLowerCase();
    if (key === 'd') {
      event.preventDefault();
      activateTarget(game, selection, { pile: 'stock', index: null });
    } else if (key === 'u') {
      event.preventDefault();
      undo();
    } else if (key === 'y') {
      event.preventDefault();
      redo();
    } else if (key === 'h') {
      event.preventDefault();
      hint();
    } else if (key === 'f') {
      event.preventDefault();
      sendFocusedToFoundation();
    }
  });
}
