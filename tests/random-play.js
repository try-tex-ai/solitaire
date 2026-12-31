import test from 'node:test';
import assert from 'node:assert/strict';
import { createRandom } from '../js/rules/cards.js';
import { deal } from '../js/rules/deal.js';
import { applyMove, isLegalMove, legalMoves, turnedOverCard } from '../js/rules/moves.js';
import { PILES, getPile } from '../js/rules/piles.js';
import { assertWhole, freeze, move } from './helpers.js';

// The rules written a second time, in another way, to check the first against.
function allowed(state, { from, to, count }) {
  if (from === to || from === 'stock' || to === 'stock' || to === 'waste') return false;
  const pile = getPile(state, from);
  if (count > pile.length || (count > 1 && !from.startsWith('tableau'))) return false;
  const moving = pile.slice(pile.length - count);
  const red = (c) => ['hearts', 'diamonds'].includes(c.suit);
  const fits = (upper, lower) => red(upper) !== red(lower) && upper.rank + 1 === lower.rank;
  for (let i = 0; i < count; i++) {
    if (!moving[i].faceUp) return false;
    if (i && !fits(moving[i], moving[i - 1])) return false;
  }
  const target = getPile(state, to);
  if (to.startsWith('foundation')) {
    return !from.startsWith('foundation') && count === 1 && moving[0].rank === target.length + 1 &&
      target.every((c) => c.suit === moving[0].suit);
  }
  return target.length ? fits(moving[0], target.at(-1)) : moving[0].rank === 13;
}

const key = (m) => JSON.stringify(m);

/** Play 40 games of random moves, up to 400 moves each, and check every position. */
export function randomPlay(drawCount) {
  test(`random play, draw ${drawCount}: no card is lost, and the legal moves are the right ones`, () => {
    let played = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const random = createRandom(seed + 1000);
      let state = freeze(deal({ seed, drawCount }));
      for (let step = 0; step < 400; step++) {
        const moves = legalMoves(state);
        if (!moves.length) break;

        if (step % 10 === 0) {
          const listed = new Set(moves.map(key));
          for (const from of PILES) for (const to of PILES) for (let count = 1; count <= 14; count++) {
            const m = move(from, to, count);
            if (listed.has(key(m)) !== allowed(state, m)) assert.fail(`seed ${seed} step ${step} ${key(m)}`);
          }
          assert.equal(isLegalMove(state, { type: 'draw' }), state.stock.length > 0);
          assert.equal(isLegalMove(state, { type: 'recycle' }), !state.stock.length && state.waste.length > 0);
        }

        // Moving cards is chosen more often than drawing, so the play goes deeper.
        const cardMoves = moves.filter((m) => m.type === 'move');
        const from = cardMoves.length && random() < 0.6 ? cardMoves : moves;
        const chosen = from[Math.floor(random() * from.length)];
        const turned = turnedOverCard(state, chosen);
        const next = freeze(applyMove(state, chosen)); // frozen, so changing the old state throws
        if (turned) assert.deepEqual(getPile(next, chosen.from).at(-1), turned);
        assertWhole(next, `seed ${seed} step ${step} ${key(chosen)}`);
        state = next;
        played++;
      }
    }
    assert.ok(played > 10000, `only ${played} moves were played`);
  });
}
