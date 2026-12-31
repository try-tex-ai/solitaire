// PIECE (d): standard Klondike scoring and scorekeeping. Never touches the page.
import { isPile, pileKind } from '../rules/piles.js';
import { turnedOverCard } from '../rules/moves.js';

/** Every point value in one place. Classic standard Klondike scoring. */
export const POINTS = Object.freeze({
  toFoundation: 10,
  wasteToColumn: 5,
  turnOver: 5,
  foundationToColumn: -15,
});

/**
 * The points a move earns or costs, before the never-below-zero rule.
 * `previous` is the state before the move. Moving a card to a foundation and turning a
 * card over in the same move (exposing the card under it) earns both.
 * @returns {number}
 */
export function scoreFor(previous, move) {
  if (!previous || move?.type !== 'move' || !isPile(move.from) || !isPile(move.to)) return 0;
  const fromKind = pileKind(move.from);
  const toKind = pileKind(move.to);
  let points = 0;
  if (toKind === 'foundation' && fromKind !== 'foundation') points += POINTS.toFoundation;
  else if (fromKind === 'foundation' && toKind === 'tableau') points += POINTS.foundationToColumn;
  else if (fromKind === 'waste' && toKind === 'tableau') points += POINTS.wasteToColumn;
  if (turnedOverCard(previous, move)) points += POINTS.turnOver;
  return points;
}

/** Add points to a score, never letting it drop below zero. */
export function applyScore(score, points) {
  return Math.max(0, score + points);
}

const wholeNumber = (value) => (Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0);

/**
 * Keeps the score and move count in step with the store. Undoing is exact: the score
 * before each move is remembered, because a penalty is clamped at zero and so cannot
 * always be reversed by adding 15 back.
 */
export function createScoreKeeper() {
  let current = { score: 0, moves: 0 };
  let undo = [];
  let redo = [];

  function reset() {
    current = { score: 0, moves: 0 };
    undo = [];
    redo = [];
  }

  return {
    get: () => ({ ...current }),
    reset,

    /** Take one store change (see ARCHITECTURE.md). */
    applyChange(change) {
      const { cause, move, previous, state } = change;
      if (cause === 'move' || cause === 'redo') {
        const remembered = cause === 'redo' ? redo.pop() : undefined;
        const next = remembered ?? applyScore(current.score, scoreFor(previous, move));
        undo.push(current.score);
        current = { score: next, moves: current.moves + 1 };
        if (cause === 'move') redo = [];
      } else if (cause === 'undo') {
        const remembered = undo.pop();
        const before = remembered ?? applyScore(current.score, -scoreFor(state, move));
        redo.push(current.score);
        current = { score: before, moves: Math.max(0, current.moves - 1) };
      } else {
        reset();
      }
    },

    /** Plain data: the counts and the score before/after moves waiting for undo/redo. */
    snapshot: () => ({
      score: current.score,
      moves: current.moves,
      scoreUndo: [...undo],
      scoreRedo: [...redo],
    }),

    /** Put back a snapshot; nonsense becomes a fresh scoreboard. */
    restore(data) {
      const safe = data && typeof data === 'object' ? data : {};
      current = { score: wholeNumber(safe.score), moves: wholeNumber(safe.moves) };
      undo = Array.isArray(safe.scoreUndo) ? safe.scoreUndo.map(wholeNumber) : [];
      redo = Array.isArray(safe.scoreRedo) ? safe.scoreRedo.map(wholeNumber) : [];
    },
  };
}
