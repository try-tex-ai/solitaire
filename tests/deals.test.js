import test from 'node:test';
import assert from 'node:assert/strict';
import { WINNABLE_SEEDS } from '../js/deals/winnable.js';
import { createSeedPicker, pickSeed, RECENT_LIMIT } from '../js/deals/pick.js';
import { deal } from '../js/rules/deal.js';
import { applyMove } from '../js/rules/moves.js';
import { isWon } from '../js/rules/win.js';
import { stateProblems } from '../js/rules/validate.js';
import { solve, verifyLine } from '../scripts/solver.js';

const isSeed = (seed) => Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff;
const sequence = (start = 1) => {
  let state = start;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
};

test('both draw settings have at least 500 distinct, valid proven seeds', () => {
  for (const drawCount of [1, 3]) {
    const list = WINNABLE_SEEDS[drawCount];
    assert.ok(Array.isArray(list), `draw ${drawCount} has a list`);
    assert.ok(list.length >= 500, `draw ${drawCount} has ${list.length} seeds`);
    assert.ok(list.every(isSeed), `draw ${drawCount} seeds are whole numbers in range`);
    assert.equal(new Set(list).size, list.length, `draw ${drawCount} has no duplicates`);
  }
});

test('the picker chooses from the list for the draw setting and avoids recent picks', () => {
  const lists = {
    1: [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21],
    3: [30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41],
  };
  const picker = createSeedPicker({ lists, random: sequence(7), recentLimit: 5 });
  const picked = [];
  for (let i = 0; i < 120; i++) {
    const drawCount = i % 2 ? 3 : 1;
    const seed = picker.pick(drawCount);
    assert.ok(lists[drawCount].includes(seed), `${seed} is from the draw ${drawCount} list`);
    assert.ok(!picked.slice(-5).includes(seed), `${seed} was not picked in the last 5`);
    picked.push(seed);
  }
  assert.deepEqual(picker.recent(), picked.slice(-5));
});

test('the page picker uses the real proven lists', () => {
  const recent = [];
  for (let i = 0; i < 40; i++) {
    const drawCount = i % 2 ? 3 : 1;
    const seed = pickSeed(drawCount);
    assert.ok(WINNABLE_SEEDS[drawCount].includes(seed), `${seed} is proven for draw ${drawCount}`);
    assert.ok(!recent.slice(-RECENT_LIMIT).includes(seed), `${seed} was not picked lately`);
    recent.push(seed);
  }
});

test('a missing or empty list falls back to a random seed that is still dealable', () => {
  for (const lists of [{}, { 1: [], 3: [] }, { 1: [42] }, { 1: null, 3: 'none' }]) {
    const picker = createSeedPicker({ lists, random: () => 0.5 });
    for (const drawCount of [1, 3]) {
      const seed = picker.pick(drawCount);
      assert.ok(isSeed(seed), `${seed} is a seed`);
      assert.doesNotThrow(() => deal({ seed, drawCount }));
    }
  }
});

test('if every seed in a tiny list was picked lately, the picker still picks from it', () => {
  const picker = createSeedPicker({ lists: { 1: [7, 9] }, random: () => 0, recentLimit: 10 });
  assert.equal(picker.pick(1), 7);
  assert.equal(picker.pick(1), 9);
  assert.equal(picker.pick(1), 7);
});

test('recent picks are remembered across reloads in the same tab session', () => {
  const saved = new Map();
  const storage = {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  };
  const lists = { 1: [1, 2, 3] };
  const beforeReload = createSeedPicker({ lists, random: () => 0, storage });
  assert.equal(beforeReload.pick(1), 1);
  const afterReload = createSeedPicker({ lists, random: () => 0, storage });
  assert.equal(afterReload.pick(1), 2);
  assert.deepEqual(afterReload.recent(), [1, 2]);
});

test('a sample from each list is proven again by replaying through the real rules', () => {
  for (const drawCount of [1, 3]) {
    const list = WINNABLE_SEEDS[drawCount];
    const sampleSize = 6;
    for (let i = 0; i < sampleSize; i++) {
      const index = Math.floor((i * (list.length - 1)) / (sampleSize - 1));
      const seed = list[index];
      const result = solve(seed, drawCount);
      assert.ok(result.found, `draw ${drawCount} seed ${seed} solves`);
      assert.ok(result.moves.length > 0);
      let state = deal({ seed, drawCount });
      for (const move of result.moves) state = applyMove(state, move);
      assert.deepEqual(stateProblems(state), [], `draw ${drawCount} seed ${seed} stays sound`);
      assert.equal(isWon(state), true, `draw ${drawCount} seed ${seed} ends won`);
      assert.equal(verifyLine(seed, drawCount, result.moves), true);
    }
  }
});

test('verifyLine rejects lines that are not a win', () => {
  assert.equal(verifyLine(WINNABLE_SEEDS[1][0], 1, []), false);
  assert.equal(verifyLine(WINNABLE_SEEDS[1][0], 1, [{ type: 'not-a-move' }]), false);
});
