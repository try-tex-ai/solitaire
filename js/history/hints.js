// PIECE (c): suggests moves. Never touches the page, and never looks at a card the
// player cannot see: face-down cards lose their identity and the stock loses its order.
import { getPile, pileKind } from '../rules/piles.js';
import { applyMove, legalMoves } from '../rules/moves.js';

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
