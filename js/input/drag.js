// PIECE (a): dragging with a mouse or a finger, through pointer events.
// The rules decide where a card may go; this file only carries the cards and marks targets.
import { dropTargets, pick } from './click-logic.js';
import { trySendToFoundation } from './click.js';
import { getPile, pileKind } from '../rules/piles.js';

const DRAG_THRESHOLD = 6;
const DOUBLE_TAP_MS = 350;
const DOUBLE_TAP_PX = 24;

/** The cards a drag may carry from this card, or null when it cannot be dragged. */
function pickForDrag(state, pile, index) {
  const cards = getPile(state, pile);
  if (pile === 'stock' || !cards[index]?.faceUp) return null;
  if (pileKind(pile) !== 'tableau' && index !== cards.length - 1) return null;
  return pick(state, pile, index);
}

export function installDrag(game, selection) {
  const { store, board, renderer, announce } = game;
  let pending = null;
  let lastTap = null;
  let suppressClick = false;
  let suppressDblclickCard = null;

  const pileFromPoint = (x, y) => document.elementFromPoint(x, y)?.closest?.('.pile') ?? null;

  function clearTransforms(drag) {
    for (const el of drag.elements) el.style.transform = '';
  }

  function clearMarks(drag) {
    clearTransforms(drag);
    for (const el of drag.elements) el.classList.remove('is-dragging');
    for (const el of drag.targets) el.classList.remove('is-drop-target', 'is-drop-hover');
    document.body.classList.remove('is-dragging');
  }

  function endPending({ cancelled = false } = {}) {
    if (!pending) return;
    const drag = pending;
    pending = null;
    if (!drag.active) return;
    clearMarks(drag);
    selection.clear();
    suppressClick = true;
    if (cancelled) {
      suppressDblclickCard = drag.cardEl?.dataset.card ?? null;
    }
  }

  function startDrag() {
    const state = store.getState();
    const picked = state ? pickForDrag(state, pending.pile, pending.index) : null;
    if (!picked) {
      endPending({ cancelled: true });
      return;
    }
    const pileEl = renderer.pileElement(picked.pile);
    const elements = [...pileEl.children].slice(-picked.count);
    const targets = dropTargets(state, picked)
      .map((id) => renderer.pileElement(id))
      .filter((el) => el && el !== pileEl);

    pending.active = true;
    pending.picked = picked;
    pending.elements = elements;
    pending.targets = targets;
    pending.hover = null;
    lastTap = null;

    selection.set(picked);
    elements.forEach((el) => el.classList.add('is-dragging'));
    targets.forEach((el) => el.classList.add('is-drop-target'));
    document.body.classList.add('is-dragging');
    try {
      pending.cardEl.setPointerCapture(pending.pointerId);
    } catch {}
  }

  function updateHover(x, y) {
    if (!pending?.active) return;
    const pileEl = pileFromPoint(x, y);
    const id = pileEl?.dataset.pile ?? null;
    const legal = id && pending.targets.some((el) => el.dataset.pile === id);
    const next = legal ? id : null;
    if (next === pending.hover) return;
    if (pending.hover) renderer.pileElement(pending.hover)?.classList.remove('is-drop-hover');
    pending.hover = next;
    if (next) renderer.pileElement(next)?.classList.add('is-drop-hover');
  }

  function recordTap(drag, event) {
    if (drag.pointerType !== 'touch') return;
    const cardId = drag.cardEl.dataset.card;
    const now = performance.now();
    const isDouble =
      lastTap &&
      lastTap.cardId === cardId &&
      lastTap.pile === drag.pile &&
      lastTap.index === drag.index &&
      now - lastTap.time <= DOUBLE_TAP_MS &&
      Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) <= DOUBLE_TAP_PX;

    if (!isDouble) {
      lastTap = { cardId, pile: drag.pile, index: drag.index, x: event.clientX, y: event.clientY, time: now };
      return;
    }
    lastTap = null;
    const result = trySendToFoundation(game, { pile: drag.pile, index: drag.index });
    if (result !== null) suppressClick = true;
  }

  board.addEventListener('pointerdown', (event) => {
    if (pending || !event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    suppressClick = false;
    suppressDblclickCard = null;

    const cardEl = event.target.closest?.('.card');
    const pileEl = event.target.closest?.('.pile');
    if (!cardEl || !pileEl) return;
    const state = store.getState();
    if (!state) return;
    const pile = pileEl.dataset.pile;
    const index = Number(cardEl.dataset.index);
    if (!pickForDrag(state, pile, index)) return;

    pending = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      pile,
      index,
      cardEl,
      active: false,
      dropping: false,
      elements: [],
      targets: [],
      hover: null,
    };
    try {
      cardEl.setPointerCapture(event.pointerId);
    } catch {}
  });

  window.addEventListener(
    'pointermove',
    (event) => {
      if (!pending || event.pointerId !== pending.pointerId) return;
      const dx = event.clientX - pending.startX;
      const dy = event.clientY - pending.startY;
      if (!pending.active) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        startDrag();
        if (!pending?.active) return;
      }
      event.preventDefault();
      for (const el of pending.elements) el.style.transform = `translate(${dx}px, ${dy}px)`;
      updateHover(event.clientX, event.clientY);
    },
    { passive: false },
  );

  window.addEventListener('pointerup', (event) => {
    if (!pending || event.pointerId !== pending.pointerId) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const drag = pending;
    if (!drag.active) {
      pending = null;
      recordTap(drag, event);
      return;
    }

    event.preventDefault();
    const picked = drag.picked;
    const pileEl = pileFromPoint(event.clientX, event.clientY);
    const to = pileEl?.dataset.pile ?? null;
    let result = null;

    drag.dropping = true;
    try {
      if (to && to !== picked.pile) {
        result = store.dispatch({ type: 'move', from: picked.pile, to, count: picked.count });
      }
    } finally {
      pending = null;
      clearMarks(drag);
      selection.clear();
      suppressClick = true;
      suppressDblclickCard = drag.cardEl?.dataset.card ?? null;
    }

    if (result && !result.ok) announce(result.reason);
  });

  window.addEventListener('pointercancel', (event) => {
    if (pending && event.pointerId === pending.pointerId) endPending({ cancelled: true });
  });

  window.addEventListener('blur', () => {
    if (pending) endPending({ cancelled: true });
  });

  window.addEventListener(
    'lostpointercapture',
    (event) => {
      if (pending && !pending.dropping && event.pointerId === pending.pointerId) {
        endPending({ cancelled: true });
      }
    },
    true,
  );

  window.addEventListener('contextmenu', (event) => {
    if (pending?.active) event.preventDefault();
  });

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && pending?.active) {
        event.preventDefault();
        endPending({ cancelled: true });
      }
    },
    true,
  );

  board.addEventListener('dragstart', (event) => event.preventDefault());

  // A drag must not also count as a click (or a double click).
  board.addEventListener(
    'click',
    (event) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
  board.addEventListener(
    'dblclick',
    (event) => {
      if (event.target.closest?.('.card')?.dataset.card !== suppressDblclickCard) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );

  store.subscribe(() => {
    if (pending && !pending.dropping) endPending({ cancelled: true });
    lastTap = null;
  });
}
