// PIECE (c): suggests moves. Never touches the page, and never looks at a card the
// player cannot see: face-down cards lose their identity and the stock loses its order.
import { getPile, pileKind } from '../rules/piles.js';
import { applyMove, legalMoves, turnedOverCard } from '../rules/moves.js';

const HIDDEN = Object.freeze({ id: '?', suit: '?', rank: 0, faceUp: false });

/** The state with every face-down card blanked and the stock reduced to its length. */
function whatThePlayerSees(state) {
  const hide = (cards) => cards.map((card) => (card.faceUp ? card : HIDDEN));
  return {
    ...state,
    stock: state.stock.map(() => HIDDEN),
    foundations: state.foundations.map(hide),
    tableau: state.tableau.map(hide),
  };
}

/** Would this move turn over a face-down card in a column? Reads no hidden card. */
function turnsOver(state, move) {
  if (move.type !== 'move' || pileKind(move.from) !== 'tableau') return false;
  const pile = getPile(state, move.from);
  const exposed = pile[pile.length - move.count - 1];
  return exposed !== undefined && exposed.faceUp === false;
}

/**
 * A foundation move is safe when it cannot leave a visible, movable card stranded:
 * either the moved card could come back from the foundation to a column, or no visible
 * card needs this column as its only destination. Moving from the waste is always safe,
 * and turning over a face-down card is worth it anyway.
 */
function safeFoundationMove(state, move) {
  if (move.from === 'waste' || turnsOver(state, move)) return true;

  const after = applyMove(state, move);
  if (legalMoves(after).some((m) => m.type === 'move' && m.from === move.to && pileKind(m.to) === 'tableau')) {
    return true;
  }

  const moves = legalMoves(state);
  const relying = moves.filter(
    (m) => m.type === 'move' && m.to === move.from && pileKind(m.from) !== 'foundation',
  );
  return !relying.some(
    (m) => !moves.some(
      (other) => other.type === 'move' && other.from === m.from && other.count === m.count && other.to !== move.from,
    ),
  );
}

/**
 * A column move is useful when it does more than shuffle a card onto an equivalent
 * base: it turns a face-down card, empties a column into another one, or exposes a
 * card that can immediately go to a foundation or receive something else.
 */
function usefulColumnMove(state, move) {
  if (move.from === 'waste') return true;
  if (pileKind(move.from) !== 'tableau') return false;
  if (turnsOver(state, move)) return true;

  const source = getPile(state, move.from);
  const target = getPile(state, move.to);
  if (pileKind(move.to) === 'tableau' && source.length === move.count && target.length > 0) return true;

  const after = applyMove(state, move);
  const exposed = getPile(after, move.from).at(-1);
  if (!exposed?.faceUp) return false;
  return legalMoves(after).some((next) => {
    if (next.type !== 'move' || pileKind(next.from) === 'foundation') return false;
    if (next.from === move.from && next.count === 1 && pileKind(next.to) === 'foundation') return true;
    if (next.to !== move.from) return false;
    return !(next.from === move.to && next.count === move.count);
  });
}

/**
 * Every useful move for this state, best first: turning over a card or safely
 * building a foundation, then useful column moves, then drawing or recycling.
 * Pointless moves are left out, so an empty list means there is nothing worth trying.
 * @returns {import('../rules/moves.js').Move[]}
 */
export function findHints(state) {
  if (!state) return [];
  const visible = whatThePlayerSees(state);
  const ranked = [];
  for (const move of legalMoves(visible)) {
    let rank = null;
    if (move.type === 'draw' || move.type === 'recycle') {
      rank = 3;
    } else if (turnsOver(visible, move)) {
      rank = move.to.startsWith('foundation-') ? 0 : 1;
    } else if (move.to.startsWith('foundation-')) {
      if (safeFoundationMove(visible, move)) rank = 1;
    } else if (usefulColumnMove(visible, move)) {
      rank = 2;
    }
    if (rank !== null) ranked.push({ move, rank });
  }
  return ranked.sort((a, b) => a.rank - b.rank).map(({ move }) => move);
}

/**
 * A move worth making, or null when there is none to suggest.
 * @returns {import('../rules/moves.js').Move|null}
 */
export function findHint(state) {
  return findHints(state)[0] ?? null;
}

const cardIds = (cards) => cards.map((card) => (card.faceUp ? card.id : '-')).join(',');

/** A state as the player can see it: hidden cards blank and only the stock's length. */
function visibleKey(state) {
  return [
    state.stock.length,
    cardIds(state.waste),
    state.foundations.map(cardIds).join('|'),
    state.tableau.map(cardIds).join('|'),
  ].join(';');
}

/** A move that makes lasting progress, so positions from before it may be revisited. */
function isProgressMove(before, move) {
  if (move.type !== 'move') return false;
  if (move.to.startsWith('foundation-') || move.from === 'waste') return true;
  if (pileKind(move.from) !== 'tableau') return false;
  if (turnedOverCard(before, move)) return true;
  return getPile(before, move.from).length === move.count &&
    getPile(before, move.to).length > 0;
}

function freshPass(state) {
  const stock = state.stock.length;
  const waste = state.waste.length;
  if (!stock && !waste) return { phase: 'done' };
  if (!stock) return { phase: 'awaiting-recycle' };
  return { phase: 'current', needNextPass: waste > 0 };
}

function advancePass(pass, move, before, after) {
  if (move.type === 'move') return freshPass(after);
  if (move.type === 'recycle') {
    return pass.phase === 'awaiting-recycle' ? { phase: 'next-pass' } : pass;
  }
  if (move.type === 'draw') {
    if (pass.phase === 'current' && after.stock.length === 0) {
      return pass.needNextPass ? { phase: 'awaiting-recycle' } : { phase: 'done' };
    }
    if (pass.phase === 'next-pass' && after.stock.length === 0) return { phase: 'done' };
  }
  return pass;
}

/**
 * Keeps enough visible history to stop hints from cycling and to know when a stock
 * pass has been exhausted. It never inspects a face-down card or the stock's order.
 */
export function createHintTracker(initialState = null) {
  let epochs = [];
  let pass = { phase: 'done' };
  let steps = [];
  let currentKey = null;

  function reset(state) {
    steps = [];
    if (!state) {
      epochs = [];
      pass = { phase: 'done' };
      currentKey = null;
      return;
    }
    currentKey = visibleKey(state);
    epochs = [new Map([[currentKey, 1]])];
    pass = freshPass(state);
  }

  function record(previous, move, next) {
    if (!previous || !next || currentKey !== visibleKey(previous)) {
      reset(next);
      return;
    }
    const previousPass = { ...pass };
    const progress = isProgressMove(previous, move);
    const afterKey = visibleKey(next);
    pass = advancePass(pass, move, previous, next);
    if (progress) epochs.push(new Map());
    const epoch = epochs.at(-1);
    epoch.set(afterKey, (epoch.get(afterKey) ?? 0) + 1);
    currentKey = afterKey;
    steps.push({ afterKey, openedEpoch: progress, previousPass });
  }

  function undo(previous, next) {
    const expected = previous ? visibleKey(previous) : null;
    const step = steps.at(-1);
    if (!step || !next || expected !== currentKey || step.afterKey !== expected) {
      reset(next);
      return;
    }
    steps.pop();
    const epoch = epochs.at(-1);
    const count = epoch.get(step.afterKey) ?? 0;
    if (count > 1) epoch.set(step.afterKey, count - 1);
    else epoch.delete(step.afterKey);
    if (step.openedEpoch) epochs.pop();
    pass = step.previousPass;
    currentKey = visibleKey(next);
    if (!epochs.length || !epochs.at(-1).has(currentKey)) reset(next);
  }

  function rebuild(undoEntries, state) {
    if (!Array.isArray(undoEntries) || undoEntries.length === 0) {
      reset(state);
      return;
    }
    try {
      reset(undoEntries[0].state);
      for (const entry of undoEntries) {
        const next = applyMove(entry.state, entry.move);
        record(entry.state, entry.move, next);
      }
      if (currentKey !== visibleKey(state)) reset(state);
    } catch {
      reset(state);
    }
  }

  function hints(state) {
    if (!state) return [];
    if (currentKey !== visibleKey(state)) reset(state);
    const seen = epochs.at(-1);
    const stockCanHelp = pass.phase !== 'done';
    const out = [];
    for (const move of findHints(state)) {
      if (move.type === 'draw' || move.type === 'recycle') {
        if (stockCanHelp) out.push(move);
        continue;
      }
      const after = applyMove(state, move);
      if (!isProgressMove(state, move) && seen.has(visibleKey(after))) continue;
      out.push(move);
    }
    return out;
  }

  reset(initialState);
  return { reset, record, undo, rebuild, hints };
}

/** Update a tracker from a store change, keeping undo and redo in step with the board. */
export function trackHistoryChange(tracker, change) {
  if (change.cause === 'new' || change.cause === 'load') {
    tracker.reset(change.state);
  } else if (change.cause === 'move') {
    tracker.record(change.previous, change.move, change.state);
  } else if (change.cause === 'undo') {
    tracker.undo(change.previous, change.state);
  } else if (change.cause === 'redo') {
    tracker.record(change.previous, change.move, change.state);
  }
}
