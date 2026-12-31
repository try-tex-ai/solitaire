import test from 'node:test';
import assert from 'node:assert/strict';
import { deal } from '../js/rules/deal.js';
import { createRandom } from '../js/rules/cards.js';
import { applyMove, isLegalMove, legalMoves } from '../js/rules/moves.js';
import { findHint, findHints } from '../js/history/hints.js';
import { move, position } from './helpers.js';

const key = (m) => JSON.stringify(m);

function scrambleHidden(state, random) {
  const hidden = [];
  for (const pile of [state.stock, state.waste, ...state.foundations, ...state.tableau]) {
    for (const card of pile) if (!card.faceUp) hidden.push(card);
  }
  for (let i = hidden.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [hidden[i], hidden[j]] = [hidden[j], hidden[i]];
  }
  let next = 0;
  const fill = (pile) => pile.map((card) => (card.faceUp ? { ...card } : { ...hidden[next++] }));
  return {
    ...state,
    stock: fill(state.stock),
    waste: fill(state.waste),
    foundations: state.foundations.map(fill),
    tableau: state.tableau.map(fill),
  };
}

test('every hint in random play is legal, and hidden cards and stock order do not change it', () => {
  let hints = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const random = createRandom(seed + 500);
    let state = deal({ seed, drawCount: seed % 2 ? 1 : 3 });
    for (let step = 0; step < 25; step++) {
      const legal = legalMoves(state);
      if (!legal.length) break;

      const list = findHints(state);
      assert.equal(new Set(list.map(key)).size, list.length, 'no duplicate hints');
      for (const hint of list) assert.ok(isLegalMove(state, hint), `${key(hint)} must be legal`);
      const scrambled = scrambleHidden(state, random);
      assert.deepEqual(findHints(scrambled), list, 'hidden cards and stock order must not matter');

      const hint = findHint(state);
      if (hint) {
        assert.equal(isLegalMove(state, hint), true);
        hints++;
      }

      const cardMoves = legal.filter((m) => m.type === 'move');
      const pool = cardMoves.length && random() < 0.65 ? cardMoves : legal;
      state = applyMove(state, pool[Math.floor(random() * pool.length)]);
    }
  }
  assert.ok(hints > 100, `only ${hints} hints were checked`);
});

test('a move that turns over a face-down card beats column moves and drawing', () => {
  const state = position({
    stock: 'S2',
    tableau: ['-H4 D8 S7', 'C9'],
  });
  const hint = findHint(state);
  assert.deepEqual(hint, move('tableau-0', 'tableau-1', 2));
  const all = findHints(state);
  assert.equal(key(all[0]), key(hint));
});

test('a safe foundation build beats useful column moves and drawing', () => {
  const state = position({
    stock: 'S2',
    waste: 'H8',
    foundations: ['H1'],
    tableau: ['H2', '-C5 C9', 'D8'],
  });
  assert.equal(key(findHint(state)), key(move('tableau-0', 'foundation-0')));
});

test('turning a card into a foundation is the first hint', () => {
  const state = position({
    stock: 'S2',
    waste: 'D6',
    foundations: ['H1'],
    tableau: ['-C9 H2', 'C7'],
  });
  assert.equal(key(findHint(state)), key(move('tableau-0', 'foundation-0')));
});

test('a useful column move beats drawing, and a draw is the last resort', () => {
  const withMove = position({ stock: 'S2', waste: 'D8', tableau: ['C9'] });
  assert.equal(key(findHint(withMove)), key(move('waste', 'tableau-0')));

  const onlyDraw = position({ stock: 'S2', tableau: ['C9'] });
  assert.deepEqual(findHint(onlyDraw), { type: 'draw' });
});

test('recycling is suggested when the stock is empty and the waste is not', () => {
  const state = position({ waste: 'S2' });
  assert.deepEqual(findHint(state), { type: 'recycle' });
});

test('foundation-to-tableau, king shuffles and equivalent-base shuffles are pointless', () => {
  const foundationBack = position({ foundations: ['H1'], tableau: ['S2'] });
  assert.ok(legalMoves(foundationBack).some((m) => m.type === 'move' && m.from === 'foundation-0'));
  assert.equal(findHint(foundationBack), null);

  const kings = position({ tableau: ['S13', 'H13'] });
  assert.ok(legalMoves(kings).some((m) => m.type === 'move'));
  assert.equal(findHint(kings), null);

  const shuffle = position({ tableau: ['S7', 'C7 D6'] });
  assert.ok(legalMoves(shuffle).some((m) => key(m) === key(move('tableau-1', 'tableau-0'))));
  assert.equal(findHints(shuffle).some((m) => key(m) === key(move('tableau-1', 'tableau-0'))), false);

  const freesBase = position({ waste: 'H6', tableau: ['S7', 'C7 D6'] });
  assert.equal(findHints(freesBase).some((m) => key(m) === key(move('tableau-1', 'tableau-0'))), true);
});

test('emptying a column into another column is useful', () => {
  const state = position({ tableau: ['H8', 'C7 D6'] });
  assert.deepEqual(findHint(state), move('tableau-1', 'tableau-0', 2));
});

test('a foundation move that would strand a visible card is not suggested', () => {
  const state = position({
    foundations: ['H1 H2 H3 H4'],
    tableau: ['H5', 'C4'],
  });
  const hints = findHints(state);
  assert.equal(
    hints.some((m) => m.type === 'move' && m.to === 'foundation-0' && m.from === 'tableau-0'),
    false,
  );
  assert.equal(key(hints[0]), key(move('tableau-1', 'tableau-0')));
});

test('hints answer no useful move plainly with an empty list', () => {
  assert.deepEqual(findHints(position({ tableau: ['S13', 'H13'] })), []);
  assert.equal(findHint(null), null);
});
