import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../js/store.js';
import { createHistory } from '../js/history/history.js';
import { installScore } from '../js/score/index.js';
import { createDeck } from '../js/rules/cards.js';
import { stateProblems } from '../js/rules/validate.js';
import { isWon } from '../js/rules/win.js';
import { load, save, remove } from '../js/persistence/storage.js';
import {
  historyIsSound,
  loadSavedGame,
  newGameId,
  parseSavedGame,
  snapshotGame,
} from '../js/persistence/saved-game.js';
import {
  clearStreak,
  countPlayed,
  countWin,
  createStatsStore,
  emptyStats,
  formatTime,
  normalizeStats,
  statsRows,
  winRate,
} from '../js/persistence/stats.js';
import { createPersistence } from '../js/persistence/index.js';
import { normalizeSettings } from '../js/persistence/settings.js';

/** A fake localStorage that holds raw strings. */
function fakeStorage(initial = {}) {
  const items = new Map(Object.entries(initial));
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => {
      items.set(key, String(value));
    },
    removeItem: (key) => {
      items.delete(key);
    },
    keys: () => [...items.keys()],
  };
}

/** The pieces of main.js that persistence needs, subscribed in the same order as main.js. */
function openWorld(storage) {
  const store = createStore();
  const history = createHistory(store);
  const score = installScore({ store, slots: { score: { textContent: '' } } });
  const game = { store, history, score };
  const stats = createStatsStore(storage);
  const persistence = createPersistence(game, { stats, storage });
  store.subscribe((change) => persistence.recordChange(change));
  return { game, store, history, score, stats, persistence };
}

/** A sound position one move from a win: the king of hearts is the only card left to play. */
function nearlyWon() {
  const deck = new Map(createDeck().map((card) => [card.id, card]));
  const faceUp = (id) => ({ ...deck.get(id), faceUp: true });
  const foundations = ['clubs', 'diamonds', 'hearts', 'spades'].map((suit) => {
    const upTo = suit === 'hearts' ? 12 : 13;
    const letter = suit[0].toUpperCase();
    return Array.from({ length: upTo }, (_, i) => faceUp(`${letter}${i + 1}`));
  });
  const state = {
    version: 1,
    seed: 42,
    drawCount: 1,
    stock: [],
    waste: [],
    foundations,
    tableau: [[faceUp('H13')], [], [], [], [], [], []],
  };
  assert.deepEqual(stateProblems(state), []);
  return state;
}

function savedNearWin(id = 'near-win') {
  return {
    version: 1,
    id,
    counted: { played: false, won: false },
    state: nearlyWon(),
    history: { undo: [], redo: [] },
    score: { score: 0, moves: 0, seconds: 0 },
  };
}

const winningMove = { type: 'move', from: 'tableau-0', to: 'foundation-2', count: 1 };

test('storage never throws when it is blocked, and a fake one round-trips', () => {
  const storage = fakeStorage();
  assert.equal(load('settings', storage), null);
  assert.equal(save('settings', { drawCount: 3 }, storage), true);
  assert.deepEqual(load('settings', storage), { drawCount: 3 });
  remove('settings', storage);
  assert.equal(load('settings', storage), null);

  storage.setItem('solitaire.game', '{not json');
  assert.equal(load('game', storage), null);

  const blocked = {
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
    removeItem() {
      throw new Error('SecurityError');
    },
  };
  assert.equal(load('game', blocked), null);
  assert.equal(save('game', { a: 1 }, blocked), false);
  assert.doesNotThrow(() => remove('game', blocked));

  const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('blocked by the browser');
    },
  });
  try {
    assert.equal(load('game'), null);
    assert.equal(save('game', { a: 1 }), false);
    assert.doesNotThrow(() => remove('game'));
  } finally {
    if (saved) Object.defineProperty(globalThis, 'localStorage', saved);
    else delete globalThis.localStorage;
  }
});

test('the game in progress is saved and resumed, history and score included', () => {
  const storage = fakeStorage();
  const first = openWorld(storage);
  first.store.newGame({ seed: 7, drawCount: 3 });
  const dealt = first.store.getState();
  first.store.dispatch({ type: 'draw' });
  const drawn = first.store.getState();
  assert.equal(first.score.get().moves, 1);

  const stored = load('game', storage);
  assert.equal(stored.state.waste.length, 3);
  assert.equal(stored.history.undo.length, 1);
  assert.equal(stored.score.moves, 1);
  assert.ok(stored.id);
  assert.deepEqual(stored.counted, { played: true, won: false });

  const second = openWorld(storage);
  assert.equal(second.persistence.resume(), true);
  assert.deepEqual(second.store.getState(), drawn);
  assert.equal(second.score.get().moves, 1);
  assert.equal(second.history.canUndo(), true);
  assert.ok(second.history.undo());
  assert.deepEqual(second.store.getState(), dealt);
  assert.ok(second.store.dispatch({ type: 'draw' }).ok);
  assert.deepEqual(second.store.getState(), drawn);
});

test('an undo and a redo list both survive a reload', () => {
  const storage = fakeStorage();
  const first = openWorld(storage);
  first.store.newGame({ seed: 12 });
  const states = [first.store.getState()];
  for (let i = 0; i < 3; i++) {
    first.store.dispatch({ type: 'draw' });
    states.push(first.store.getState());
  }
  first.history.undo();
  first.history.undo();
  const current = first.store.getState();

  const second = openWorld(storage);
  assert.equal(second.persistence.resume(), true);
  assert.deepEqual(second.store.getState(), current);
  assert.equal(second.history.canUndo(), true);
  assert.equal(second.history.canRedo(), true);
  assert.ok(second.history.redo());
  assert.deepEqual(second.store.getState(), states[2]);
  assert.ok(second.history.redo());
  assert.deepEqual(second.store.getState(), states[3]);
  assert.ok(second.history.undo());
  assert.ok(second.history.undo());
  assert.deepEqual(second.store.getState(), states[1]);
});

test('a game is counted as played from its first move, once across reloads and undo', () => {
  const storage = fakeStorage();
  const first = openWorld(storage);
  first.store.newGame({ seed: 11 });
  assert.equal(first.stats.get().played, 0, 'dealing is not playing');

  first.store.dispatch({ type: 'draw' });
  assert.equal(first.stats.get().played, 1);
  first.store.dispatch({ type: 'draw' });
  assert.equal(first.stats.get().played, 1);

  const second = openWorld(storage);
  assert.equal(second.persistence.resume(), true);
  assert.equal(second.stats.get().played, 1, 'resuming does not count it again');
  second.store.dispatch({ type: 'draw' });
  assert.equal(second.stats.get().played, 1);
  second.history.undo();
  second.history.redo();
  assert.equal(second.stats.get().played, 1);
});

test('a win is counted once, even when it is undone and won again across a reload', () => {
  const storage = fakeStorage();
  save('game', savedNearWin(), storage);
  const world = openWorld(storage);
  assert.equal(world.persistence.resume(), true);
  assert.equal(world.stats.get().played, 0, 'the winning move is the first move');

  assert.ok(world.store.dispatch(winningMove).ok);
  assert.equal(isWon(world.store.getState()), true);
  assert.equal(world.stats.get().played, 1);
  assert.equal(world.stats.get().won, 1);
  assert.equal(world.stats.get().streak, 1);
  assert.equal(world.stats.get().bestStreak, 1);
  assert.equal(world.stats.get().fewestMoves, 1);
  assert.equal(load('game', storage), null, 'a won game is not kept');

  assert.ok(world.history.undo());
  const afterUndo = load('game', storage);
  assert.ok(afterUndo, 'undoing the win saves the game again');
  assert.deepEqual(afterUndo.counted, { played: true, won: true });
  assert.equal(afterUndo.id, 'near-win');

  assert.ok(world.store.dispatch(winningMove).ok);
  assert.equal(world.stats.get().won, 1, 'winning the same game again is not another win');
  assert.equal(world.stats.get().played, 1);
  assert.equal(world.stats.get().streak, 1);
  assert.equal(load('game', storage), null);

  assert.ok(world.history.undo());
  const reloaded = openWorld(storage);
  assert.equal(reloaded.persistence.resume(), true);
  assert.equal(reloaded.stats.get().won, 1);
  assert.ok(reloaded.store.dispatch(winningMove).ok);
  assert.equal(reloaded.stats.get().won, 1, 'and not after a reload either');
  assert.equal(reloaded.stats.get().played, 1);
  assert.equal(reloaded.stats.get().streak, 1);
});

test('an abandoned game breaks the present streak, a won one does not', () => {
  const storage = fakeStorage();
  save('game', savedNearWin(), storage);
  const world = openWorld(storage);
  world.persistence.resume();
  world.store.dispatch(winningMove);
  assert.equal(world.stats.get().streak, 1);

  world.store.newGame({ seed: 2 });
  assert.equal(world.stats.get().streak, 1, 'a new game after a win keeps the streak');
  world.store.newGame({ seed: 3 });
  assert.equal(world.stats.get().streak, 1, 'an untouched deal is not a loss');

  world.store.dispatch({ type: 'draw' });
  assert.equal(world.stats.get().played, 2);
  world.store.newGame({ seed: 4 });
  assert.equal(world.stats.get().streak, 0, 'leaving a played, unwon game ends the streak');
  assert.equal(world.stats.get().bestStreak, 1);
  assert.equal(world.stats.get().played, 2);
});

test('damaged, outdated and impossible saves are dropped quietly', () => {
  const storage = fakeStorage();
  const world = openWorld(storage);
  world.store.newGame({ seed: 5 });
  world.store.dispatch({ type: 'draw' });
  world.store.dispatch({ type: 'draw' });
  world.history.undo();
  const valid = snapshotGame(world.game, { id: newGameId(), counted: { played: true, won: false } });
  assert.ok(parseSavedGame(valid), 'the undamaged save is sound');
  assert.ok(historyIsSound(valid.history, valid.state));

  const damaged = [];

  const missing = structuredClone(valid);
  missing.state.stock.pop();
  damaged.push(['a missing card', missing]);

  const doubled = structuredClone(valid);
  doubled.state.stock.push({ ...doubled.state.waste[0], faceUp: false });
  damaged.push(['a doubled card', doubled]);

  const wrongState = structuredClone(valid);
  wrongState.state.version = 0;
  damaged.push(['an outdated state', wrongState]);

  const wrongSave = { ...structuredClone(valid), version: 0 };
  damaged.push(['an outdated save', wrongSave]);

  const badHistory = structuredClone(valid);
  badHistory.history.undo.push({ state: structuredClone(valid.state), move: { type: 'draw' } });
  damaged.push(['a history that does not add up', badHistory]);

  const badScore = structuredClone(valid);
  badScore.score.moves = -3;
  damaged.push(['a bad score', badScore]);

  const badCounted = structuredClone(valid);
  badCounted.counted.played = 'yes';
  damaged.push(['a bad count', badCounted]);

  const badId = { ...structuredClone(valid), id: '' };
  damaged.push(['no id', badId]);

  damaged.push(['not an object', 'nonsense']);

  for (const [name, data] of damaged) {
    const store = fakeStorage();
    save('game', data, store);
    assert.equal(loadSavedGame(store), null, name);
    assert.equal(load('game', store), null, `${name}: dropped from storage`);

    const fresh = openWorld(store);
    if (typeof data === 'string') store.setItem('solitaire.game', data);
    else save('game', data, store);
    assert.equal(fresh.persistence.resume(), false, name);
    fresh.store.newGame({ seed: 99 });
    assert.deepEqual(stateProblems(fresh.store.getState()), [], `${name}: a new game is dealt`);
    assert.equal(fresh.stats.get().played, 0, `${name}: nothing was counted`);
  }

  for (const raw of ['{broken', 'null', '42']) {
    const store = fakeStorage({ 'solitaire.game': raw });
    const fresh = openWorld(store);
    assert.equal(fresh.persistence.resume(), false, raw);
    fresh.store.newGame({ seed: 1 });
    assert.deepEqual(stateProblems(fresh.store.getState()), []);
  }
});

test('no save at all deals a new game', () => {
  const storage = fakeStorage();
  const world = openWorld(storage);
  assert.equal(world.persistence.resume(), false);
  world.store.newGame({ seed: 1 });
  assert.deepEqual(stateProblems(world.store.getState()), []);
  assert.equal(world.stats.get().played, 0);
});

test('a full storage drops the undo history to keep the position, and blocked storage keeps working', () => {
  const raw = fakeStorage();
  let rejected = 0;
  const nearlyFull = {
    getItem: raw.getItem,
    removeItem: raw.removeItem,
    setItem(key, value) {
      if (key === 'solitaire.game' && rejected === 0 && JSON.parse(value).history.undo.length > 0) {
        rejected += 1;
        throw new Error('QuotaExceededError');
      }
      raw.setItem(key, value);
    },
  };

  const world = openWorld(nearlyFull);
  world.store.newGame({ seed: 8 });
  world.store.dispatch({ type: 'draw' });
  const saved = load('game', raw);
  assert.ok(saved, 'the position was saved without its history');
  assert.equal(saved.state.waste.length, 1);
  assert.deepEqual(saved.history, { undo: [], redo: [] });

  const reloaded = openWorld(raw);
  assert.equal(reloaded.persistence.resume(), true);
  assert.equal(reloaded.store.getState().waste.length, 1);

  const blocked = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
    removeItem() {
      throw new Error('blocked');
    },
  };
  const offline = openWorld(blocked);
  assert.doesNotThrow(() => offline.store.newGame({ seed: 9 }));
  assert.equal(offline.store.dispatch({ type: 'draw' }).ok, true);
  assert.equal(offline.stats.get().played, 1);
  assert.equal(offline.persistence.resume(), false);
});

test('statistics add up, keep their bests and survive a reload', () => {
  assert.deepEqual(normalizeStats(null), emptyStats());
  assert.deepEqual(normalizeStats({ version: 1, played: 1, won: 2, streak: 0, bestStreak: 0, bestSeconds: null, fewestMoves: null }), emptyStats());
  assert.deepEqual(normalizeStats('nonsense'), emptyStats());
  assert.deepEqual(
    normalizeStats({ version: 1, played: 2, won: 1, streak: 0, bestStreak: 1, bestSeconds: 70, fewestMoves: 33 }),
    { version: 1, played: 2, won: 1, streak: 0, bestStreak: 1, bestSeconds: 70, fewestMoves: 33 },
  );

  assert.equal(winRate(emptyStats()), null);
  assert.equal(winRate({ played: 2, won: 1 }), 50);
  assert.equal(winRate({ played: 3, won: 2 }), 67);
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(3661), '1:01:01');

  let stats = emptyStats();
  stats = countPlayed(stats);
  stats = countWin(stats, { seconds: 120, moves: 50 });
  assert.equal(stats.played, 1);
  assert.equal(stats.won, 1);
  assert.equal(stats.streak, 1);
  assert.equal(stats.bestStreak, 1);
  assert.equal(stats.bestSeconds, 120);
  assert.equal(stats.fewestMoves, 50);

  stats = countPlayed(stats);
  stats = countWin(stats, { seconds: 90, moves: 60 });
  assert.equal(stats.played, 2);
  assert.equal(stats.won, 2);
  assert.equal(stats.streak, 2);
  assert.equal(stats.bestStreak, 2);
  assert.equal(stats.bestSeconds, 90);
  assert.equal(stats.fewestMoves, 50);

  stats = countWin(stats, { seconds: 0, moves: 30 });
  assert.equal(stats.bestSeconds, 90, 'a missing timer does not beat a real time');
  assert.equal(stats.fewestMoves, 30);

  assert.equal(clearStreak(stats).streak, 0);
  assert.equal(clearStreak(stats).bestStreak, 3);
  stats = clearStreak(stats);
  assert.equal(winRate(stats), 100);
  assert.equal(stats.bestStreak, 3);

  const rows = statsRows({
    version: 1,
    played: 4,
    won: 3,
    streak: 1,
    bestStreak: 2,
    bestSeconds: 95,
    fewestMoves: 40,
  });
  assert.deepEqual(
    Object.fromEntries(rows),
    {
      'Games played': '4',
      'Games won': '3',
      'Win rate': '75%',
      'Current streak': '1',
      'Best streak': '2',
      'Best time': '1:35',
      'Fewest moves': '40',
    },
  );
  assert.equal(Object.fromEntries(statsRows(emptyStats()))['Win rate'], '—');
  assert.equal(Object.fromEntries(statsRows(emptyStats()))['Best time'], '—');
  assert.equal(Object.fromEntries(statsRows(emptyStats()))['Fewest moves'], '—');

  const storage = fakeStorage();
  const first = createStatsStore(storage);
  first.played();
  first.played();
  first.won({ seconds: 100, moves: 44 });
  const second = createStatsStore(storage);
  assert.deepEqual(second.get(), first.get());
  second.reset();
  assert.deepEqual(createStatsStore(storage).get(), emptyStats());
});

test('resetting statistics lets the game in progress count again', () => {
  const storage = fakeStorage();
  const world = openWorld(storage);
  world.store.newGame({ seed: 6 });
  world.store.dispatch({ type: 'draw' });
  assert.equal(world.stats.get().played, 1);
  assert.equal(load('game', storage).counted.played, true);

  world.persistence.resetStats();
  assert.equal(world.stats.get().played, 0);
  assert.equal(load('game', storage).counted.played, false);

  world.store.dispatch({ type: 'draw' });
  assert.equal(world.stats.get().played, 1);
});

test('settings are remembered, and damage falls back to draw one', () => {
  assert.deepEqual(normalizeSettings(null), { drawCount: 1 });
  assert.deepEqual(normalizeSettings({ drawCount: 3 }), { drawCount: 3 });
  assert.deepEqual(normalizeSettings({ drawCount: 2 }), { drawCount: 1 });
  assert.deepEqual(normalizeSettings({ drawCount: '3' }), { drawCount: 1 });
  assert.deepEqual(normalizeSettings('nonsense'), { drawCount: 1 });

  const storage = fakeStorage();
  save('settings', { drawCount: 3 }, storage);
  assert.deepEqual(normalizeSettings(load('settings', storage)), { drawCount: 3 });
  storage.setItem('solitaire.settings', '{broken');
  assert.deepEqual(normalizeSettings(load('settings', storage)), { drawCount: 1 });
});

test('a saved game can carry its whole id', () => {
  const id = newGameId();
  assert.equal(typeof id, 'string');
  assert.ok(id.length > 0 && id.length <= 100);
  assert.notEqual(newGameId(), id);
});
