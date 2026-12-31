import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as fakeArt from './fixtures/fake-theme/cards.js';
import { installSettings, normalizeSettings } from '../js/persistence/settings.js';
import { createThemeManager, installThemes, themeAssetUrl } from '../js/themes/index.js';
import {
  DEFAULT_THEME,
  THEMES,
  isValidThemeId,
  normalizeThemeId,
  themeById,
} from '../js/themes/registry.js';

const FAKE = {
  id: 'fake',
  name: 'Fake test theme',
  swatch: { table: '#203050', card: '#ffffff', ink: '#ff5db1', back: '#101828' },
};
const CLASSIC = THEMES[0];
const TESTS = [CLASSIC, FAKE];

function fakeRoot() {
  const attributes = new Map();
  return {
    setAttribute: (name, value) => attributes.set(name, String(value)),
    getAttribute: (name) => (attributes.has(name) ? attributes.get(name) : null),
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('the theme registry starts with Classic and every entry is complete', () => {
  assert.equal(DEFAULT_THEME, 'classic');
  assert.deepEqual(THEMES[0], {
    id: 'classic',
    name: 'Classic',
    swatch: { table: '#17643f', card: '#fffdf6', ink: '#b3261e', back: '#1f3b63' },
  });
  const ids = THEMES.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const entry of THEMES) {
    assert.match(entry.id, /^[a-z0-9][a-z0-9-]*$/);
    assert.ok(entry.name.length > 0);
    assert.equal(typeof entry.swatch, 'object');
    for (const key of ['table', 'card', 'ink', 'back']) {
      assert.equal(typeof entry.swatch[key], 'string', `${entry.id} swatch ${key}`);
    }
  }
});

test('unknown, missing or damaged theme ids fall back to Classic', () => {
  for (const value of [undefined, null, 'nope', 3, {}, '', 'Classic']) {
    assert.equal(isValidThemeId(value), false);
    assert.equal(normalizeThemeId(value), 'classic');
    assert.equal(normalizeThemeId(value, TESTS), 'classic');
  }
  assert.equal(themeById('fake', TESTS), FAKE);
  assert.equal(themeById('fake'), undefined);
  for (const entry of TESTS) {
    assert.equal(isValidThemeId(entry.id, TESTS), true);
    assert.equal(normalizeThemeId(entry.id, TESTS), entry.id);
  }
});

test('old and damaged saved settings still load, and the saved theme is checked', () => {
  const classic = { drawCount: 1, celebration: 'surprise', theme: 'classic' };
  assert.deepEqual(normalizeSettings(null), classic);
  assert.deepEqual(normalizeSettings({ drawCount: 3 }), {
    drawCount: 3, celebration: 'surprise', theme: 'classic',
  });
  assert.deepEqual(normalizeSettings({ drawCount: 2 }), classic);
  assert.deepEqual(normalizeSettings('nonsense'), classic);
  assert.deepEqual(normalizeSettings({ theme: 'fake' }, undefined, TESTS), {
    drawCount: 1, celebration: 'surprise', theme: 'fake',
  });
  assert.deepEqual(normalizeSettings({ theme: 'gone' }, undefined, TESTS), classic);
});

test('the fake theme has the same card art interface and its css is scoped', () => {
  assert.equal(typeof fakeArt.cardFaceSvg, 'function');
  assert.equal(typeof fakeArt.cardBackSvg, 'function');
  for (const suit of ['clubs', 'diamonds', 'hearts', 'spades']) {
    for (let rank = 1; rank <= 13; rank += 1) {
      const face = fakeArt.cardFaceSvg({ suit, rank });
      assert.match(face, /^<svg /);
      assert.match(face, new RegExp(`${suit} ${rank}`));
    }
  }
  assert.match(fakeArt.cardBackSvg(), /^<svg /);
  const css = readFileSync(
    fileURLToPath(new URL('./fixtures/fake-theme/theme.css', import.meta.url)),
    'utf8',
  );
  assert.match(css, /:root\[data-theme="fake"\]/);
});

test('every registered theme has its folder files and the card art interface', async () => {
  assert.equal(existsSync(fileURLToPath(new URL('../assets/themes/classic', import.meta.url))), false);
  for (const entry of THEMES) {
    if (entry.id === DEFAULT_THEME) continue;
    const folder = new URL(`../assets/themes/${entry.id}/`, import.meta.url);
    const cssPath = fileURLToPath(new URL('theme.css', folder));
    const cardsPath = new URL('cards.js', folder);
    assert.ok(existsSync(cssPath), `${entry.id}: theme.css is missing`);
    assert.ok(existsSync(fileURLToPath(cardsPath)), `${entry.id}: cards.js is missing`);
    const css = readFileSync(cssPath, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.match(css, new RegExp(`:root\\[data-theme="${entry.id}"\\]`), entry.id);
    const art = await import(cardsPath.href);
    assert.equal(typeof art.cardFaceSvg, 'function', entry.id);
    assert.equal(typeof art.cardBackSvg, 'function', entry.id);
    assert.match(art.cardFaceSvg({ suit: 'hearts', rank: 12 }), /^<svg\b/i, entry.id);
    assert.match(art.cardBackSvg(), /^<svg\b/i, entry.id);
  }
});

test('theme css and cards are loaded only when chosen, and switching back removes the css', async () => {
  const loaded = [];
  const removed = [];
  const changes = [];
  const root = fakeRoot();
  const manager = createThemeManager({
    themes: TESTS,
    root,
    loadStylesheet: (id) => {
      loaded.push(`css:${id}`);
      return Promise.resolve({ remove: () => removed.push(id) });
    },
    loadCards: (id) => {
      loaded.push(`cards:${id}`);
      return Promise.resolve(fakeArt);
    },
  });
  manager.onChange((change) => changes.push(change));

  assert.equal((await manager.apply('classic')).ok, true);
  assert.deepEqual(loaded, []);
  assert.equal(root.getAttribute('data-theme'), 'classic');

  const chosen = await manager.apply('fake');
  assert.equal(chosen.ok, true);
  assert.equal(chosen.id, 'fake');
  assert.deepEqual(loaded, ['css:fake', 'cards:fake']);
  assert.equal(manager.id, 'fake');
  assert.equal(manager.art, fakeArt);
  assert.equal(root.getAttribute('data-theme'), 'fake');
  assert.equal(changes.at(-1).previous, 'classic');

  const back = await manager.apply('classic');
  assert.equal(back.ok, true);
  assert.deepEqual(loaded, ['css:fake', 'cards:fake']);
  assert.deepEqual(removed, ['fake']);
  assert.equal(root.getAttribute('data-theme'), 'classic');
});

function fakeLink() {
  const listeners = new Map();
  const link = {
    rel: '',
    href: '',
    dataset: {},
    parent: null,
    removed: false,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type) ?? [];
      const index = list.indexOf(fn);
      if (index >= 0) list.splice(index, 1);
    },
    emit(type) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn({ type });
    },
    remove() {
      link.removed = true;
      if (link.parent) {
        link.parent.children = link.parent.children.filter((child) => child !== link);
      }
    },
  };
  return link;
}

function fakeDocumentWithLinks(links = []) {
  const head = {
    children: [],
    append(...nodes) {
      for (const node of nodes) {
        node.parent = head;
        head.children.push(node);
      }
    },
  };
  const doc = {
    head,
    querySelectorAll(selector) {
      if (selector !== 'link[data-theme-css]') return [];
      return head.children.filter((child) => child.dataset?.themeCss);
    },
    createElement(tag) {
      if (tag === 'link') return fakeLink();
      return fakeElement(tag);
    },
  };
  for (const link of links) head.append(link);
  return { doc, head };
}

async function withDocument(doc, run) {
  const hadDocument = 'document' in globalThis;
  const previous = globalThis.document;
  globalThis.document = doc;
  try {
    return await run();
  } finally {
    if (hadDocument) globalThis.document = previous;
    else delete globalThis.document;
  }
}

test('a boot stylesheet that fails to load falls back to Classic', async () => {
  const boot = fakeLink();
  boot.dataset.themeCss = 'fake';
  boot.dataset.themeBoot = 'loading';
  const { doc, head } = fakeDocumentWithLinks([boot]);
  await withDocument(doc, async () => {
    const root = fakeRoot();
    const manager = createThemeManager({
      themes: TESTS,
      root,
      loadCards: () => Promise.resolve(fakeArt),
    });
    const pending = manager.apply('fake');
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(head.children.length, 1, 'waits for the boot stylesheet');
    boot.emit('error');
    const result = await pending;
    assert.equal(result.ok, false);
    assert.equal(result.fallback, true);
    assert.equal(manager.id, 'classic');
    assert.equal(root.getAttribute('data-theme'), 'classic');
    assert.equal(head.children.length, 0, 'the failed link is removed');
  });
});

test('a boot stylesheet that loads is reused and removed when leaving the theme', async () => {
  for (const state of ['loading', 'loaded']) {
    const boot = fakeLink();
    boot.dataset.themeCss = 'fake';
    boot.dataset.themeBoot = state;
    const { doc, head } = fakeDocumentWithLinks([boot]);
    await withDocument(doc, async () => {
      const root = fakeRoot();
      const manager = createThemeManager({
        themes: TESTS,
        root,
        loadCards: () => Promise.resolve(fakeArt),
      });
      const pending = manager.apply('fake');
      await Promise.resolve();
      await Promise.resolve();
      if (state === 'loading') boot.emit('load');
      const result = await pending;
      assert.equal(result.ok, true, state);
      assert.equal(manager.id, 'fake', state);
      assert.equal(head.children.length, 1, state);
      assert.equal(head.children[0], boot, state);
      await manager.apply('classic');
      assert.equal(head.children.length, 0, state);
      assert.equal(boot.removed, true, state);
    });
  }
});

test('a boot stylesheet that already failed falls back without loading it again', async () => {
  const boot = fakeLink();
  boot.dataset.themeCss = 'fake';
  boot.dataset.themeBoot = 'error';
  const { doc, head } = fakeDocumentWithLinks([boot]);
  await withDocument(doc, async () => {
    const root = fakeRoot();
    const manager = createThemeManager({
      themes: TESTS,
      root,
      loadCards: () => Promise.resolve(fakeArt),
    });
    const result = await manager.apply('fake');
    assert.equal(result.ok, false);
    assert.equal(result.fallback, true);
    assert.equal(manager.id, 'classic');
    assert.equal(root.getAttribute('data-theme'), 'classic');
    assert.equal(head.children.length, 0);
    assert.equal(boot.removed, true);
  });
});

test('a saved theme with a missing stylesheet is cleaned up on fallback', async () => {
  const boot = fakeLink();
  boot.dataset.themeCss = 'gone';
  boot.dataset.themeBoot = 'loading';
  const { doc, head } = fakeDocumentWithLinks([boot]);
  await withDocument(doc, async () => {
    const root = fakeRoot();
    const manager = createThemeManager({
      themes: TESTS,
      root,
      loadCards: () => Promise.resolve(fakeArt),
    });
    const result = await manager.apply('gone');
    assert.equal(result.ok, true);
    assert.equal(manager.id, 'classic');
    assert.equal(head.children.length, 0);
    assert.equal(boot.removed, true);
  });
});

test('an unknown theme never loads anything and falls back to Classic', async () => {
  let called = 0;
  const root = fakeRoot();
  const manager = createThemeManager({
    themes: TESTS,
    root,
    loadStylesheet: () => { called += 1; return Promise.resolve(null); },
    loadCards: () => { called += 1; return Promise.resolve(fakeArt); },
  });
  const result = await manager.apply('not-a-theme');
  assert.equal(result.ok, true);
  assert.equal(result.id, 'classic');
  assert.equal(called, 0);
  assert.equal(root.getAttribute('data-theme'), 'classic');
});

test('a failed stylesheet or cards falls back to Classic and cleans up', async () => {
  for (const failure of ['css', 'cards', 'shape']) {
    const root = fakeRoot();
    const removed = [];
    const fallbacks = [];
    const manager = createThemeManager({
      themes: TESTS,
      root,
      loadStylesheet: () => {
        if (failure === 'css') return Promise.reject(new Error('no css'));
        return Promise.resolve({ remove: () => removed.push('css') });
      },
      loadCards: () => {
        if (failure === 'cards') return Promise.reject(new Error('no cards'));
        if (failure === 'shape') return Promise.resolve({ cardFaceSvg: () => '' });
        return Promise.resolve(fakeArt);
      },
      onFallback: (info) => fallbacks.push(info.requested),
    });
    await manager.apply('classic');
    const result = await manager.apply('fake');
    assert.equal(result.ok, false, failure);
    assert.equal(result.fallback, true, failure);
    assert.equal(result.id, 'classic', failure);
    assert.equal(manager.id, 'classic', failure);
    assert.equal(root.getAttribute('data-theme'), 'classic', failure);
    assert.deepEqual(fallbacks, ['fake'], failure);
    assert.deepEqual(removed, failure === 'css' ? [] : ['css'], failure);
  }
});

test('a slow old choice cannot replace a newer one', async () => {
  const root = fakeRoot();
  const slowStyle = deferred();
  const removed = [];
  const fastArt = { ...fakeArt, cardFaceSvg: ({ suit, rank }) => `<svg>fast ${suit} ${rank}</svg>` };
  const manager = createThemeManager({
    themes: [CLASSIC, FAKE],
    root,
    loadStylesheet: (id) => {
      if (id === 'fake') return slowStyle.promise;
      return Promise.resolve({ remove: () => removed.push(id) });
    },
    loadCards: () => Promise.resolve(fastArt),
  });
  await manager.apply('classic');
  const slow = manager.apply('fake');
  const newer = await manager.apply('classic');
  assert.equal(newer.ok, true);
  assert.equal(manager.id, 'classic');
  slowStyle.resolve({ remove: () => removed.push('fake') });
  const stale = await slow;
  assert.equal(stale.stale, true);
  assert.equal(manager.id, 'classic');
  assert.equal(root.getAttribute('data-theme'), 'classic');
  assert.deepEqual(removed, ['fake']);
});

test('installThemes starts at Classic when storage is unavailable', async () => {
  const root = fakeRoot();
  const manager = await installThemes({
    themes: TESTS,
    root,
    loadStylesheet: () => Promise.resolve({ remove: () => {} }),
    loadCards: () => Promise.resolve(fakeArt),
  });
  assert.equal(manager.id, 'classic');
  assert.equal(root.getAttribute('data-theme'), 'classic');
});

test('theme asset urls stay relative to the site root', () => {
  const url = new URL(themeAssetUrl('fake', 'cards.js'));
  assert.match(url.pathname, /\/assets\/themes\/fake\/cards\.js$/);
  assert.ok(!url.pathname.startsWith('/assets/'));
});

function fakeElement(tag) {
  const attributes = new Map();
  const listeners = new Map();
  const classes = new Set();
  return {
    tagName: tag.toUpperCase(),
    children: [],
    className: '',
    textContent: '',
    value: '',
    checked: false,
    hidden: false,
    style: {
      setProperty(name, value) {
        this[name] = value;
      },
    },
    classList: {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      contains: (name) => classes.has(name),
    },
    append(...nodes) {
      for (const node of nodes) this.children.push(node);
    },
    setAttribute(name, value) {
      attributes.set(name, String(value));
    },
    getAttribute(name) {
      return attributes.has(name) ? attributes.get(name) : null;
    },
    removeAttribute(name) {
      attributes.delete(name);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
  };
}

function settingsDialog(themes) {
  const body = fakeElement('body');
  const doc = {
    body,
    activeElement: null,
    createElement: fakeElement,
  };
  const slot = fakeElement('div');
  const game = {
    slots: { settings: slot },
    announce() {},
  };
  const hadDocument = 'document' in globalThis;
  const previous = globalThis.document;
  globalThis.document = doc;
  try {
    installSettings(game, { themes });
  } finally {
    if (hadDocument) globalThis.document = previous;
    else delete globalThis.document;
  }
  assert.equal(body.children.length, 1);
  const dialog = body.children[0];
  const inner = dialog.children[0];
  return inner.children[1]; // the panel body
}

test('the Theme choice is hidden with only Classic and appears with two themes', () => {
  const one = settingsDialog([CLASSIC]);
  const hiddenThemeGroup = one.children.find(
    (child) => child.children[0]?.textContent === 'Theme',
  );
  assert.ok(hiddenThemeGroup, 'Theme group is built');
  assert.equal(hiddenThemeGroup.hidden, true);

  const two = settingsDialog([CLASSIC, FAKE]);
  const visibleThemeGroup = two.children.find(
    (child) => child.children[0]?.textContent === 'Theme',
  );
  assert.ok(visibleThemeGroup, 'Theme group is built');
  assert.equal(visibleThemeGroup.hidden, false);
  const radios = visibleThemeGroup.children[1].children
    .map((label) => label.children[0]);
  assert.deepEqual(radios.map((radio) => radio.value), ['classic', 'fake']);
});
