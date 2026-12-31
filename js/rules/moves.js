// Which moves are legal, and what they do. Never touches the page.
import { colorOf } from './cards.js';
import { FOUNDATIONS, PILES, TABLEAUS, getPile, isPile, pileKind, withPiles } from './piles.js';
import { isWon } from './win.js';

/**
 * @typedef {{type: 'draw'}
 *   | {type: 'recycle'}
 *   | {type: 'move', from: string, to: string, count: number}} Move
 */

const top = (pile) => pile[pile.length - 1];

/** Are these cards face up, each one lower than the last and of the other colour? */
const isRun = (cards) =>
  cards.every(
    (card, i) =>
      card.faceUp &&
      (i === 0 ||
        (card.rank === cards[i - 1].rank - 1 && colorOf(card) !== colorOf(cards[i - 1]))),
  );

/**
 * Why a move is not allowed, as a sentence for the player, or null when it is legal.
 * Never throws, whatever the move holds.
 * @returns {string|null}
 */
export function whyIllegal(state, move) {
  if (isWon(state)) return 'The game is already won.';

  if (move?.type === 'draw') return state.stock.length ? null : 'The stock is empty.';
  if (move?.type === 'recycle') {
    if (state.stock.length) return 'The stock is not empty yet.';
    return state.waste.length ? null : 'There are no cards to turn over.';
  }
  if (move?.type !== 'move') return 'Unknown kind of move.';

  const { from, to, count } = move;
  if (!isPile(from) || !isPile(to)) return 'No such pile.';
  if (from === to) return 'The cards are already there.';
  if (from === 'stock') return 'Draw from the stock to use its cards.';
  if (to === 'stock' || to === 'waste') return 'Cards cannot be put there.';

  const source = getPile(state, from);
  if (!Number.isInteger(count) || count < 1) return 'Choose at least one card.';
  if (count > source.length) return 'There are not enough cards there.';
  if (count > 1 && pileKind(from) !== 'tableau') return 'Only the top card can be moved.';

  const cards = source.slice(-count);
  if (!cards[0].faceUp) return 'That card is face down.';
  if (!isRun(cards)) return 'Those cards are not in sequence.';

  const [card] = cards;
  const target = top(getPile(state, to));

  if (pileKind(to) === 'foundation') {
    if (pileKind(from) === 'foundation') return 'That card is already on a foundation.';
    if (count > 1) return 'Move one card at a time to a foundation.';
    if (!target) return card.rank === 1 ? null : 'An empty foundation takes an ace.';
    return card.suit === target.suit && card.rank === target.rank + 1
      ? null
      : 'A foundation takes the next card of its suit.';
  }

  if (!target) return card.rank === 13 ? null : 'An empty column takes a king.';
  return colorOf(card) !== colorOf(target) && card.rank === target.rank - 1
    ? null
    : 'A column takes the next lower card of the other colour.';
}

export const isLegalMove = (state, move) => whyIllegal(state, move) === null;

/**
 * Every legal move, including moves that do not help (a king between empty columns,
 * a card back from a foundation).
 * @returns {Move[]}
 */
export function legalMoves(state) {
  const moves = [{ type: 'draw' }, { type: 'recycle' }];
  for (const from of PILES) {
    if (from === 'stock') continue;
    const pile = getPile(state, from);
    const most = pileKind(from) === 'tableau' ? pile.length : Math.min(1, pile.length);
    for (let count = 1; count <= most; count++) {
      if (!isRun(pile.slice(-count))) break; // nor will a longer piece be one
      for (const to of [...FOUNDATIONS, ...TABLEAUS]) moves.push({ type: 'move', from, to, count });
    }
  }
  return moves.filter((move) => isLegalMove(state, move));
}

/**
 * The card that a legal move turns face up in the column it leaves, or null.
 * `state` is the state before the move. Cards drawn from the stock do not count.
 */
export function turnedOverCard(state, move) {
  if (move.type !== 'move' || pileKind(move.from) !== 'tableau') return null;
  const exposed = getPile(state, move.from).at(-move.count - 1);
  return exposed && !exposed.faceUp ? { ...exposed, faceUp: true } : null;
}

/**
 * The state after a move. The given state is not changed.
 * Throws an Error, with the sentence from whyIllegal, when the move is illegal.
 */
export function applyMove(state, move) {
  const problem = whyIllegal(state, move);
  if (problem) throw new Error(problem);

  if (move.type === 'draw') {
    const drawn = state.stock.slice(-state.drawCount).reverse();
    return withPiles(state, {
      stock: state.stock.slice(0, -state.drawCount),
      waste: [...state.waste, ...drawn.map((card) => ({ ...card, faceUp: true }))],
    });
  }

  if (move.type === 'recycle') {
    return withPiles(state, {
      stock: state.waste.map((card) => ({ ...card, faceUp: false })).reverse(),
      waste: [],
    });
  }

  const source = getPile(state, move.from);
  const left = source.slice(0, -move.count);
  const turned = turnedOverCard(state, move);
  if (turned) left[left.length - 1] = turned;
  return withPiles(state, {
    [move.from]: left,
    [move.to]: [...getPile(state, move.to), ...source.slice(-move.count)],
  });
}
