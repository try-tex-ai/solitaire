import test from 'node:test';
import assert from 'node:assert/strict';
import { CELEBRATIONS } from '../src/celebration/registry.js';
import { startCelebration } from '../src/celebration/celebration.js';
import {
  LAST_CELEBRATION_KEY,
  SURPRISE,
  SURPRISE_NAME,
  celebrationChoices,
  createCelebrationChooser,
  isValidCelebrationChoice,
  normalizeCelebrationChoice,
  pickCelebration,
} from '../js/animations/choice.js';
import { normalizeSettings } from '../js/persistence/settings.js';
import { load, save } from '../js/persistence/storage.js';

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
  };
}

const blockedStorage = {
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

const noStart = () => {};
const THREE = [
  { id: 'classic', name: 'Classic cascade', start: noStart },
  { id: 'fireworks', name: 'Fireworks', start: noStart },
  { id: 'flock', name: 'Flock', start: noStart },
];

test('the registry starts with Classic cascade and every entry is complete', () => {
  assert.deepEqual(CELEBRATIONS[0], {
    id: 'classic', name: 'Classic cascade', start: startCelebration,
  });
  const ids = CELEBRATIONS.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length, 'celebration ids are unique');
  for (const entry of CELEBRATIONS) {
    assert.equal(typeof entry.id, 'string');
    assert.ok(entry.id.length > 0);
    assert.notEqual(entry.id, SURPRISE);
    assert.equal(typeof entry.name, 'string');
    assert.ok(entry.name.length > 0);
    assert.equal(typeof entry.start, 'function');
  }
});

test('the settings choices are Surprise me and then the named celebrations', () => {
  assert.deepEqual(celebrationChoices(THREE), [
    { id: SURPRISE, name: SURPRISE_NAME },
    { id: 'classic', name: 'Classic cascade' },
    { id: 'fireworks', name: 'Fireworks' },
    { id: 'flock', name: 'Flock' },
  ]);
  assert.deepEqual(celebrationChoices()[0], { id: SURPRISE, name: 'Surprise me' });
});

test('unknown or damaged saved choices fall back to Surprise me', () => {
  for (const value of [undefined, null, 'nope', 3, {}, '', 'Classic cascade']) {
    assert.equal(normalizeCelebrationChoice(value), SURPRISE);
    assert.equal(isValidCelebrationChoice(value), false);
  }
  assert.equal(normalizeCelebrationChoice(SURPRISE, THREE), SURPRISE);
  assert.equal(isValidCelebrationChoice(SURPRISE, THREE), true);
  for (const entry of THREE) {
    assert.equal(normalizeCelebrationChoice(entry.id, THREE), entry.id);
    assert.equal(isValidCelebrationChoice(entry.id, THREE), true);
  }
  // A celebration that was saved before and is no longer in the list is unknown.
  assert.equal(normalizeCelebrationChoice('whirlwind', THREE), SURPRISE);
  assert.equal(isValidCelebrationChoice('whirlwind', THREE), false);
});

test('old saved settings still load, and an unknown celebration id becomes Surprise me', () => {
  assert.deepEqual(normalizeSettings(null), {
    drawCount: 1, celebration: SURPRISE, theme: 'classic',
  });
  assert.deepEqual(normalizeSettings({ drawCount: 3 }), {
    drawCount: 3, celebration: SURPRISE, theme: 'classic',
  });
  assert.deepEqual(normalizeSettings({ drawCount: 2 }), {
    drawCount: 1, celebration: SURPRISE, theme: 'classic',
  });
  assert.deepEqual(normalizeSettings({ drawCount: '3' }), {
    drawCount: 1, celebration: SURPRISE, theme: 'classic',
  });
  assert.deepEqual(normalizeSettings('nonsense'), {
    drawCount: 1, celebration: SURPRISE, theme: 'classic',
  });
  assert.deepEqual(
    normalizeSettings({ drawCount: 3, celebration: 'fireworks' }, THREE),
    { drawCount: 3, celebration: 'fireworks', theme: 'classic' },
  );
  assert.deepEqual(
    normalizeSettings({ drawCount: 1, celebration: 'whirlwind' }, THREE),
    { drawCount: 1, celebration: SURPRISE, theme: 'classic' },
  );
  assert.deepEqual(
    normalizeSettings({ celebration: SURPRISE }, THREE),
    { drawCount: 1, celebration: SURPRISE, theme: 'classic' },
  );
});

test('a named choice always plays itself, even twice in a row', () => {
  for (const entry of THREE) {
    const picked = pickCelebration({ celebrations: THREE, choice: entry.id, lastId: entry.id });
    assert.equal(picked.id, entry.id);
  }
  // An unknown choice behaves like Surprise me.
  assert.equal(
    pickCelebration({ celebrations: THREE, choice: 'gone', lastId: 'fireworks', random: () => 0 }).id,
    'classic',
  );
  assert.equal(pickCelebration({ celebrations: [] }), null);
});

test('Surprise me picks at random and never repeats the last one when there are several', () => {
  for (const last of THREE) {
    for (let roll = 0; roll < 1; roll += 0.01) {
      const picked = pickCelebration({
        celebrations: THREE, choice: SURPRISE, lastId: last.id, random: () => roll,
      });
      assert.ok(picked);
      assert.notEqual(picked.id, last.id);
    }
  }
  // With no last celebration yet, every entry can be picked.
  const seen = new Set();
  for (let i = 0; i < THREE.length; i += 1) {
    seen.add(pickCelebration({ celebrations: THREE, random: () => i / THREE.length }).id);
  }
  assert.deepEqual([...seen].sort(), THREE.map((entry) => entry.id).sort());
  // A random source returning 1 still picks inside the list.
  assert.ok(THREE.some((entry) => entry.id === pickCelebration({
    celebrations: THREE, random: () => 1,
  }).id));
});

test('a list of one always plays its only celebration', () => {
  const one = [THREE[0]];
  for (let i = 0; i < 10; i += 1) {
    assert.equal(
      pickCelebration({ celebrations: one, choice: SURPRISE, lastId: 'classic' }).id,
      'classic',
    );
  }
  const chooser = createCelebrationChooser({ celebrations: one, storage: fakeStorage() });
  assert.equal(chooser.next().id, 'classic');
  assert.equal(chooser.next().id, 'classic');
  assert.equal(chooser.next('classic').id, 'classic');
});

test('the last win celebration is remembered across reloads and never repeats next', () => {
  const storage = fakeStorage();
  const first = createCelebrationChooser({ celebrations: THREE, storage, random: () => 0 });
  assert.equal(first.next(SURPRISE).id, 'classic');
  assert.equal(load(LAST_CELEBRATION_KEY, storage), 'classic');

  // A reload makes a new chooser that reads the saved last celebration.
  const second = createCelebrationChooser({ celebrations: THREE, storage, random: () => 0 });
  assert.equal(second.lastId(), 'classic');
  assert.equal(second.next(SURPRISE).id, 'fireworks');
  assert.equal(load(LAST_CELEBRATION_KEY, storage), 'fireworks');

  let seed = 0.123;
  const random = () => {
    seed = ((seed * 9301) + 49297) % 233280 / 233280;
    return seed;
  };
  const third = createCelebrationChooser({ celebrations: THREE, storage, random });
  let last = third.lastId();
  for (let i = 0; i < 100; i += 1) {
    const entry = third.next(SURPRISE);
    assert.ok(THREE.some((known) => known.id === entry.id));
    assert.notEqual(entry.id, last);
    last = entry.id;
  }
});

test('a saved last celebration that is no longer in the list is ignored', () => {
  const storage = fakeStorage();
  save(LAST_CELEBRATION_KEY, 'whirlwind', storage);
  const chooser = createCelebrationChooser({ celebrations: THREE, storage, random: () => 0 });
  assert.equal(chooser.lastId(), null);
  assert.equal(chooser.next(SURPRISE).id, 'classic');
});

test('the chooser works when storage is blocked', () => {
  const chooser = createCelebrationChooser({
    celebrations: THREE, storage: blockedStorage, random: () => 0,
  });
  assert.equal(chooser.next(SURPRISE).id, 'classic');
  assert.equal(chooser.next(SURPRISE).id, 'fireworks');
  assert.equal(chooser.lastId(), 'fireworks');

  // The memory cannot survive a reload without storage, but it starts cleanly.
  const again = createCelebrationChooser({
    celebrations: THREE, storage: blockedStorage, random: () => 0,
  });
  assert.equal(again.lastId(), null);
  assert.equal(again.next(SURPRISE).id, 'classic');
});
