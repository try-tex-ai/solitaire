import test from 'node:test';
import assert from 'node:assert/strict';
import { deal } from '../js/rules/deal.js';
import { applyMove, legalMoves, turnedOverCard } from '../js/rules/moves.js';
import { FOUNDATIONS, TABLEAUS } from '../js/rules/piles.js';
import { isWon } from '../js/rules/win.js';
import { stateProblems } from '../js/rules/validate.js';
import { assertWhole, move, position, run } from './helpers.js';

// A simple player: turn cards over, build the foundations, and otherwise draw.
function autoplay(state) {
  let idle = 0;
  const made = [];
  while (!isWon(state) && idle < 60) {
    const moves = legalMoves(state);
    const useful =
      moves.find((m) => m.type === 'move' && FOUNDATIONS.includes(m.to)) ??
      moves.find((m) => m.type === 'move' && turnedOverCard(state, m)) ??
      moves.find((m) => m.from === 'waste' && TABLEAUS.includes(m.to)) ??
      moves.find((m) => m.type !== 'move');
    if (!useful) break;
    idle = useful.type === 'move' ? 0 : idle + 1;
    made.push(useful);
    state = applyMove(state, useful);
  }
  return { state, made };
}

test('whole games are won from the deal, with draw one and draw three', () => {
  for (const drawCount of [1, 3]) {
    let wins = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const { state, made } = autoplay(deal({ seed, drawCount }));
      assertWhole(state);
      if (!isWon(state)) continue;
      wins++;
      assert.deepEqual(legalMoves(state), []);
      // The same seed and moves give the same win.
      assert.deepEqual(made.reduce(applyMove, deal({ seed, drawCount })), state);
    }
    assert.ok(wins > 0, `no win with draw ${drawCount}`);
  }
});

test('the game is won by the last card, not before', () => {
  const state = position({ foundations: [run('S', 13), run('H', 13), run('D', 13), run('C', 12)], tableau: ['C13'] });
  assert.equal(isWon(state), false);
  assert.equal(isWon(applyMove(state, move('tableau-0', 'foundation-3'))), true);
});

test('stateProblems finds what is wrong and never throws', () => {
  const broken = (change) => {
    const state = structuredClone(deal({ seed: 5 }));
    change(state);
    return stateProblems(state).join('; ');
  };
  assert.equal(broken(() => {}), '');
  assert.match(broken((s) => s.stock.pop()), /missing cards/);
  assert.match(broken((s) => { s.stock[0] = { ...s.stock[1] }; }), /repeated/);
  assert.match(broken((s) => { s.stock[0].rank = 99; }), /mislabelled/);
  assert.match(broken((s) => { s.stock[0].faceUp = true; }), /face up in the stock/);
  assert.match(broken((s) => s.waste.push(s.stock.pop())), /face down in waste/);
  assert.match(broken((s) => { s.tableau[3].at(-1).faceUp = false; }), /top card/);
  assert.match(broken((s) => { s.tableau[3][0].faceUp = true; }), /face down on a face-up/);
  assert.match(broken((s) => s.foundations[0].push({ ...s.stock.pop(), faceUp: true })), /out of order/);
  assert.match(broken((s) => { s.drawCount = 2; }), /drawCount/);
  assert.match(broken((s) => { s.version = 0; }), /version/);
  assert.match(broken((s) => { s.tableau[0][0] = null; }), /unknown/);
  for (const junk of [null, undefined, 3, 'x', {}, [], { version: 1, seed: 1, drawCount: 1, tableau: 5 }]) {
    assert.ok(stateProblems(junk).length, JSON.stringify(junk));
  }
});
