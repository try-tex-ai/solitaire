// Offline Klondike solver: a randomised greedy walk with restarts, used only by scripts
// and tests. It sees every card and searches for one winning line with the game's own
// rules (unlimited redeals, and cards may come back from a foundation). Every line it
// finds must still be replayed through the real rules (verifyLine) before it counts.
import { createRandom } from '../js/rules/cards.js';
import { deal } from '../js/rules/deal.js';
import { applyMove } from '../js/rules/moves.js';
import { isWon } from '../js/rules/win.js';

// Cards are integers 0..51: suit * 13 + (rank - 1), with aces at 0 and kings at 12.
// Suit order keeps both colours together: clubs and spades black, diamonds and hearts red.
const SUIT_INDEX = { clubs: 0, spades: 1, diamonds: 2, hearts: 3 };
const suitOf = (card) => (card / 13) | 0;
const rankOf = (card) => card % 13;
const colorOf = (card) => (suitOf(card) < 2 ? 0 : 1);

// Face-down tableau cards are held as -card - 1, so they are negative.
const faceUp = (card) => (card >= 0 ? card : -card - 1);

export const DEFAULT_OPTIONS = Object.freeze({
  totalBudget: 20000,
  attemptBudget: 2000,
  noise: 200,
  rngSeed: 1,
});

// Move scores steer each random walk; noise decides how often it wanders.
const CONFIG = Object.freeze({
  draw: 60,
  recycle: 60,
  waste: 100,
  wasteEmpty: -20,
  reveal: 130,
  nonreveal: 50,
  empties: 10,
  emptyPenalty: 25,
  takeBack: 10,
  countWeight: 2,
  allowTakeBack: true,
});

function fromState(state) {
  const encode = (card) => SUIT_INDEX[card.suit] * 13 + (card.rank - 1);
  return {
    tableau: state.tableau.map((column) =>
      column.map((card) => {
        const value = encode(card);
        return card.faceUp ? value : -value - 1;
      }),
    ),
    foundationSuits: state.foundations.map((pile) => (pile.length ? SUIT_INDEX[pile[0].suit] : -1)),
    foundation_counts: state.foundations.map((pile) => pile.length),
    stock: state.stock.map(encode),
    waste: state.waste.map(encode),
  };
}

function copyState(state) {
  return {
    tableau: state.tableau.map((column) => column.slice()),
    foundationSuits: state.foundationSuits.slice(),
    foundation_counts: state.foundation_counts.slice(),
    stock: state.stock.slice(),
    waste: state.waste.slice(),
  };
}

function foundationFor(state, card) {
  const suit = suitOf(card);
  const rank = rankOf(card);
  if (rank === 0) {
    for (let i = 0; i < 4; i++) if (state.foundation_counts[i] === 0) return i;
    return -1;
  }
  for (let i = 0; i < 4; i++) {
    if (state.foundationSuits[i] === suit && state.foundation_counts[i] === rank) return i;
  }
  return -1;
}

function putOnFoundation(state, index, card) {
  if (state.foundation_counts[index] === 0) state.foundationSuits[index] = suitOf(card);
  state.foundation_counts[index]++;
}

function flipTop(column) {
  if (column.length && column[column.length - 1] < 0) {
    column[column.length - 1] = -column[column.length - 1] - 1;
  }
}

// Moving a card that can go to a foundation is always taken. It is a legal move in the
// real game (putting the move in the line), and with take-backs allowed it cannot hurt.
function toFoundations(state, moves) {
  let changed = true;
  while (changed) {
    changed = false;
    if (state.waste.length) {
      const card = state.waste[state.waste.length - 1];
      const index = foundationFor(state, card);
      if (index >= 0) {
        state.waste.pop();
        putOnFoundation(state, index, card);
        moves.push({ type: 'move', from: 'waste', to: `foundation-${index}`, count: 1 });
        changed = true;
      }
    }
    for (let column = 0; column < 7; column++) {
      const cards = state.tableau[column];
      while (cards.length) {
        const card = cards[cards.length - 1];
        if (card < 0) break;
        const index = foundationFor(state, card);
        if (index < 0) break;
        cards.pop();
        flipTop(cards);
        putOnFoundation(state, index, card);
        moves.push({ type: 'move', from: `tableau-${column}`, to: `foundation-${index}`, count: 1 });
        changed = true;
      }
    }
  }
}

function playMove(state, move, drawCount) {
  if (move.type === 'draw') {
    const count = Math.min(drawCount, state.stock.length);
    const drawn = state.stock.splice(state.stock.length - count, count);
    for (let i = drawn.length - 1; i >= 0; i--) state.waste.push(drawn[i]);
    return;
  }
  if (move.type === 'recycle') {
    state.stock = state.waste.reverse();
    state.waste = [];
    return;
  }

  let cards;
  if (move.from === 'waste') {
    cards = [state.waste.pop()];
  } else if (move.from.startsWith('foundation-')) {
    const index = Number(move.from.slice('foundation-'.length));
    cards = [state.foundationSuits[index] * 13 + (state.foundation_counts[index] - 1)];
    state.foundation_counts[index]--;
    if (state.foundation_counts[index] === 0) state.foundationSuits[index] = -1;
  } else {
    const column = state.tableau[Number(move.from.slice('tableau-'.length))];
    cards = column.splice(column.length - move.count, move.count);
    flipTop(column);
  }

  if (move.to.startsWith('foundation-')) {
    putOnFoundation(state, Number(move.to.slice('foundation-'.length)), cards[0]);
  } else {
    state.tableau[Number(move.to.slice('tableau-'.length))].push(...cards);
  }
}

// A position key. Columns may be swapped with no change to the game and foundations may
// hold any suit, so both are sorted; the stock and waste keep their order.
function positionKey(state) {
  const columns = state.tableau.map((column) => {
    let text = '';
    for (const card of column) text += String.fromCharCode(card >= 0 ? card : 52 + faceUp(card));
    return text;
  });
  columns.sort();
  const foundations = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    foundations[i] =
      state.foundation_counts[i] === 0 ? 0 : 1 + state.foundationSuits[i] * 13 + state.foundation_counts[i];
  }
  foundations.sort((a, b) => a - b);
  let stock = '';
  for (const card of state.stock) stock += String.fromCharCode(card);
  let waste = '';
  for (const card of state.waste) waste += String.fromCharCode(card);
  return `${columns.join('|')}#${foundations.map((n) => String.fromCharCode(n)).join('')}#${stock}#${waste}`;
}

function fits(card, column) {
  if (column.length === 0) return rankOf(card) === 12;
  const top = column[column.length - 1];
  return top >= 0 && rankOf(card) === rankOf(top) - 1 && colorOf(card) !== colorOf(top);
}

// Every legal move from a state that has already had its foundation moves taken, scored.
// This is deliberately not all legal moves: whole-column swaps to an empty column are
// left out, and the walk may pick any scored move, not only the best.
function scoredMoves(state) {
  const options = [];
  if (state.waste.length) {
    const card = state.waste[state.waste.length - 1];
    for (let j = 0; j < 7; j++) {
      if (fits(card, state.tableau[j])) {
        options.push({
          move: { type: 'move', from: 'waste', to: `tableau-${j}`, count: 1 },
          score: CONFIG.waste + (state.tableau[j].length === 0 ? CONFIG.wasteEmpty : 0),
        });
      }
    }
  }

  for (let i = 0; i < 7; i++) {
    const column = state.tableau[i];
    if (!column.length) continue;
    let runStart = column.length - 1;
    if (column[runStart] < 0) continue;
    while (runStart > 0) {
      const above = column[runStart - 1];
      if (above < 0) break;
      if (rankOf(above) === rankOf(column[runStart]) + 1 && colorOf(above) !== colorOf(column[runStart])) {
        runStart--;
      } else {
        break;
      }
    }
    const reveals = runStart > 0 && column[runStart - 1] < 0;
    for (let start = runStart; start < column.length; start++) {
      const count = column.length - start;
      const first = column[start];
      const empties = start === 0;
      for (let j = 0; j < 7; j++) {
        if (j === i) continue;
        const target = state.tableau[j];
        if (!fits(first, target)) continue;
        if (start === 0 && target.length === 0) continue;
        let score = reveals ? CONFIG.reveal : CONFIG.nonreveal;
        if (empties) score += CONFIG.empties;
        if (target.length === 0) score += CONFIG.emptyPenalty;
        score += count * CONFIG.countWeight;
        options.push({
          move: { type: 'move', from: `tableau-${i}`, to: `tableau-${j}`, count },
          score,
        });
      }
    }
  }

  if (CONFIG.allowTakeBack) {
    for (let index = 0; index < 4; index++) {
      if (state.foundation_counts[index] === 0) continue;
      const card = state.foundationSuits[index] * 13 + (state.foundation_counts[index] - 1);
      for (let j = 0; j < 7; j++) {
        if (fits(card, state.tableau[j])) {
          options.push({
            move: { type: 'move', from: `foundation-${index}`, to: `tableau-${j}`, count: 1 },
            score: CONFIG.takeBack,
          });
        }
      }
    }
  }

  if (state.stock.length) {
    options.push({ move: { type: 'draw' }, score: CONFIG.draw });
  } else if (state.waste.length) {
    options.push({ move: { type: 'recycle' }, score: CONFIG.recycle });
  }
  return options;
}

function isComplete(state) {
  return (
    state.foundation_counts[0] +
      state.foundation_counts[1] +
      state.foundation_counts[2] +
      state.foundation_counts[3] ===
    52
  );
}

/**
 * Search a deal for one winning line. Returns an array of moves for the real game, or
 * null when the walk gives up within the budget. Each move is checked against the real
 * rules only by verifyLine, which every caller must do before trusting the result.
 * @param {number} seed
 * @param {1|3} drawCount
 * @param {{totalBudget?: number, attemptBudget?: number, noise?: number, rngSeed?: number}} options
 * @returns {{found: boolean, moves: object[]|null, nodes: number, attempts: number}}
 */
export function solve(seed, drawCount, options = {}) {
  const { totalBudget, attemptBudget, noise, rngSeed } = { ...DEFAULT_OPTIONS, ...options };
  const root = fromState(deal({ seed, drawCount }));
  const openingMoves = [];
  toFoundations(root, openingMoves);

  let budget = totalBudget;
  let attempts = 0;
  let nodes = 0;

  while (budget > 0) {
    attempts++;
    const attemptSeed =
      (Math.imul(seed, 7919) + Math.imul(rngSeed, 104729) + Math.imul(attempts, 1299709)) >>> 0;
    const random = createRandom(attemptSeed);
    let state = copyState(root);
    const path = [...openingMoves];
    const seen = new Set([positionKey(state)]);
    const steps = Math.min(attemptBudget, budget);

    for (let step = 0; step < steps; step++) {
      nodes++;
      budget--;
      if (isComplete(state)) return { found: true, moves: path, nodes, attempts };

      const options = scoredMoves(state);
      for (const option of options) option.score += random() * noise;
      options.sort((a, b) => b.score - a.score);

      let advanced = false;
      for (const { move } of options) {
        const child = copyState(state);
        playMove(child, move, drawCount);
        const moves = [move];
        toFoundations(child, moves);
        const key = positionKey(child);
        if (seen.has(key)) continue;
        seen.add(key);
        state = child;
        path.push(...moves);
        advanced = true;
        break;
      }
      if (!advanced) break;
    }
  }
  return { found: false, moves: null, nodes, attempts };
}

/** Replay a winning line through the game's own rules. True only when it ends in isWon. */
export function verifyLine(seed, drawCount, moves) {
  try {
    let state = deal({ seed, drawCount });
    for (const move of moves) state = applyMove(state, move);
    return isWon(state);
  } catch {
    return false;
  }
}
