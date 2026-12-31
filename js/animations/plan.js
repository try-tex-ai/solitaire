// PIECE (e): which cards animate, and how. Never touches the page.
import { SUITS } from '../rules/cards.js';

/** Durations in milliseconds. Kept short so a quick player is never held up. */
export const TIMING = Object.freeze({
  deal: 240,
  draw: 170,
  recycle: 220,
  move: 200,
  flip: 230,
  dealStagger: 14,
  drawStagger: 28,
  recycleStagger: 7,
  moveStagger: 16,
  maxStagger: 120,
});

const SAME_SPOT = 0.75; // CSS pixels: smaller shifts are not worth animating

/** Every card of a state, in no particular order. */
export function allCards(state) {
  return [...state.stock, ...state.waste, ...state.foundations.flat(), ...state.tableau.flat()];
}

export function cardsById(state) {
  return new Map(allCards(state).map((card) => [card.id, card]));
}

/** The order cards are dealt: a row at a time, left to right. */
export function tableauDealOrder(state) {
  const order = [];
  const rows = state.tableau.reduce((most, pile) => Math.max(most, pile.length), 0);
  for (let row = 0; row < rows; row++) {
    for (const pile of state.tableau) {
      const card = pile[row];
      if (card) order.push(card.id);
    }
  }
  return order;
}

/**
 * The four foundation boxes in the order the celebration expects:
 * clubs, diamonds, hearts, spades. Any suit may be on any foundation.
 */
export function celebrationOrigins(foundations, boxes) {
  const bySuit = new Map();
  foundations.forEach((pile, i) => {
    const top = pile[pile.length - 1];
    if (top && boxes[i]) bySuit.set(top.suit, boxes[i]);
  });
  return SUITS.map((suit, i) => bySuit.get(suit) ?? boxes[i]);
}

/**
 * What the win side of things does after a change.
 * 'clear' hide the celebration and the win message, because the game is not won.
 * 'celebrate' start the celebration once for this winning move.
 * 'keep' the same win is already being celebrated or shown.
 * 'message' show the win message without a celebration: a restored or redone win.
 */
export function winStep({ cause, won, active }) {
  if (!won) return 'clear';
  if (cause === 'move') return active ? 'keep' : 'celebrate';
  if (cause === 'load' || cause === 'redo') return 'message';
  return 'clear';
}

function diff(from, to) {
  return { dx: from.left - to.left, dy: from.top - to.top };
}

function moveEntry(id, from, to, delay, duration, flip = null) {
  const { dx, dy } = diff(from, to);
  return { id, dx, dy, delay, duration, flip };
}

function dealPlan({ state, previous, before, after, dealOrigin }) {
  const entries = [];
  if (dealOrigin) {
    tableauDealOrder(state).forEach((id, i) => {
      const to = after[id];
      if (!to) return;
      entries.push(moveEntry(id, dealOrigin, to, i * TIMING.dealStagger, TIMING.deal));
    });
  }
  // Anything an earlier game left away from the stock goes back to it.
  if (previous) {
    const dealt = new Set(entries.map((entry) => entry.id));
    for (const card of state.stock) {
      if (dealt.has(card.id)) continue;
      const from = before[card.id];
      const to = after[card.id];
      if (!from || !to) continue;
      const { dx, dy } = diff(from, to);
      if (Math.hypot(dx, dy) > SAME_SPOT) {
        entries.push({ id: card.id, dx, dy, delay: 0, duration: TIMING.move, flip: null });
      }
    }
  }
  return entries;
}

/** The cards moved by this action, bottom first, so they can be staggered. */
function actionCards({ cause, move, previous, state }) {
  if (!move || !previous) return [];
  const pile = (s, id) => {
    if (id === 'stock') return s.stock;
    if (id === 'waste') return s.waste;
    const [kind, index] = id.split('-');
    return s[kind === 'foundation' ? 'foundations' : 'tableau'][Number(index)];
  };
  const held = cause === 'undo' ? previous : state; // where the cards are after this change
  const was = cause === 'undo' ? state : previous;
  if (move.type === 'draw') {
    const count = Math.min(was.stock.length, held.drawCount);
    return held.waste.slice(-count).map((card) => card.id);
  }
  if (move.type === 'recycle') return was.waste.map((card) => card.id);
  if (move.type === 'move' && move.from && move.to) {
    return pile(held, move.to).slice(-move.count).map((card) => card.id);
  }
  return [];
}

/**
 * Which cards should animate from where they were to where they are now.
 * `before` and `after` map a card id to { left, top } in the same coordinates.
 * `dealOrigin` is the box of the stock, where a new deal starts.
 * Returns [{ id, dx, dy, delay, duration, flip }], where flip is 'up', 'down' or null.
 */
export function planAnimations({
  cause, move = null, previous = null, state, before = {}, after = {}, dealOrigin = null,
  reducedMotion = false,
}) {
  if (reducedMotion || cause === 'load') return [];
  if (cause === 'new') return dealPlan({ state, previous, before, after, dealOrigin });

  const kind = cause === 'move' && move?.type === 'draw' ? 'draw'
    : cause === 'move' && move?.type === 'recycle' ? 'recycle'
      : 'move';
  const beforeCards = previous ? cardsById(previous) : new Map();
  const items = [];

  for (const card of allCards(state)) {
    const from = before[card.id];
    const to = after[card.id];
    if (!from || !to) continue;
    const { dx, dy } = diff(from, to);
    const moving = Math.hypot(dx, dy) > SAME_SPOT;
    const old = beforeCards.get(card.id);
    const flip = old && old.faceUp !== card.faceUp ? (card.faceUp ? 'up' : 'down') : null;
    if (!moving && !flip) continue;
    items.push({ id: card.id, dx, dy, moving, flip });
  }

  const stagger = { draw: TIMING.drawStagger, recycle: TIMING.recycleStagger, move: TIMING.moveStagger }[kind];
  const delays = new Map();
  const ordered = actionCards({ cause, move, previous, state });
  ordered.forEach((id, i) => delays.set(id, Math.min(i * stagger, TIMING.maxStagger)));

  const flipDelay = kind === 'move' ? Math.min(ordered.length * TIMING.moveStagger, 80) + 40 : 0;
  return items.map(({ id, dx, dy, moving, flip }) => {
    const duration = moving ? TIMING[kind] : TIMING.flip;
    const delay = moving ? (delays.get(id) ?? 0) : flipDelay;
    return { id, dx: moving ? dx : 0, dy: moving ? dy : 0, delay, duration, flip };
  });
}
