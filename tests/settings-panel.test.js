import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createPanel } from '../js/persistence/panels.js';
import { installSettings } from '../js/persistence/settings.js';
import { emptyStats, installStatsPanel } from '../js/persistence/stats.js';
import { THEMES } from '../js/themes/registry.js';

function fakeElement(tag) {
  const attributes = new Map();
  const listeners = new Map();
  const classes = new Set();
  const node = {
    tagName: tag.toUpperCase(),
    children: [],
    className: '',
    textContent: '',
    value: '',
    checked: false,
    hidden: false,
    open: false,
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
      for (const child of nodes) {
        child.parentNode = node;
        node.children.push(child);
      }
    },
    replaceChildren(...nodes) {
      node.children = [];
      node.append(...nodes);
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
    emit(type, event = {}) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn(event);
    },
    focus() {
      node.focused = true;
    },
    showModal() {
      node.open = true;
    },
    close() {
      if (!node.open) return;
      node.open = false;
      node.emit('close');
    },
  };
  return node;
}

function fakeDocument() {
  const body = fakeElement('body');
  return {
    body,
    activeElement: null,
    createElement: fakeElement,
  };
}

function withDocument(run) {
  const hadDocument = 'document' in globalThis;
  const previous = globalThis.document;
  const doc = fakeDocument();
  globalThis.document = doc;
  try {
    return run(doc);
  } finally {
    if (hadDocument) globalThis.document = previous;
    else delete globalThis.document;
  }
}

const byClass = (root, name) => root.children.filter((child) => child.className.split(/\s+/).includes(name));
const byTag = (root, tag) => root.children.filter((child) => child.tagName === tag.toUpperCase());
const find = (root, test) => {
  if (test(root)) return root;
  for (const child of root.children) {
    const found = find(child, test);
    if (found) return found;
  }
  return null;
};

test('a panel has a title bar with a real X close button and no bottom Close', () => withDocument(() => {
  const opener = fakeElement('button');
  const reset = fakeElement('button');
  reset.textContent = 'Reset';
  const panel = createPanel({ id: 'demo-panel', title: 'Demo', footer: [reset] });
  const inner = panel.dialog.children[0];
  const header = inner.children[0];
  const heading = header.children[0];
  const close = header.children[1];

  assert.match(header.className, /\bpanel-header\b/);
  assert.equal(heading.tagName, 'H2');
  assert.equal(heading.textContent, 'Demo');
  assert.equal(close.tagName, 'BUTTON');
  assert.equal(close.getAttribute('aria-label'), 'Close');
  assert.equal(close.getAttribute('aria-hidden'), null);
  assert.equal(close.children[0].className, 'panel-close-icon');
  assert.equal(close.children[0].getAttribute('aria-hidden'), 'true');
  assert.equal(find(panel.dialog, (node) => node.tagName === 'BUTTON' && node.textContent === 'Close'), null);
  assert.equal(inner.children[2].className, 'panel-actions');
  assert.deepEqual(inner.children[2].children, [reset]);

  panel.open(opener, heading);
  assert.equal(panel.dialog.open, true);
  assert.equal(heading.focused, true);
  close.emit('click');
  assert.equal(panel.dialog.open, false);
  assert.equal(opener.focused, true, 'closing returns focus to the opener');
}));

test('a panel with no footer leaves out the empty actions row', () => withDocument(() => {
  const panel = createPanel({ id: 'bare-panel', title: 'Bare' });
  const inner = panel.dialog.children[0];
  assert.equal(inner.children.length, 2);
  assert.equal(byClass(inner, 'panel-actions').length, 0);
}));

test('the settings panel groups its choices and keeps only the header X to close it', () => withDocument((doc) => {
  const slot = fakeElement('div');
  const game = {
    slots: { settings: slot },
    announce() {},
  };
  installSettings(game, { themes: THEMES });

  const dialog = doc.body.children.find((child) => child.id === 'settings-panel');
  assert.ok(dialog, 'settings dialog is appended');
  assert.equal(dialog.getAttribute('aria-labelledby'), 'settings-panel-title');
  const inner = dialog.children[0];
  const header = inner.children[0];
  const body = inner.children[1];
  const close = header.children[1];
  assert.equal(close.getAttribute('aria-label'), 'Close');
  assert.equal(inner.children.length, 2, 'no bottom actions row');
  assert.equal(
    find(dialog, (node) => node.tagName === 'BUTTON' && node.textContent === 'Close'),
    null,
  );

  const groups = byClass(body, 'settings-group');
  assert.equal(groups.length, 3);
  assert.deepEqual(
    groups.map((group) => byTag(group, 'legend')[0].textContent),
    ['Cards to draw', 'Theme', 'Win celebration'],
  );
  for (const group of groups) {
    assert.equal(group.tagName, 'FIELDSET');
    assert.equal(group.hidden, false);
  }

  const drawRow = byClass(groups[0], 'draw-row')[0];
  const drawSwitch = byClass(drawRow, 'draw-switch')[0];
  const drawOptions = byClass(drawSwitch, 'draw-option');
  assert.equal(drawOptions.length, 2);
  assert.deepEqual(
    drawOptions.map((label) => label.children[0].value),
    ['1', '3'],
  );
  for (const label of drawOptions) {
    assert.equal(label.children[0].type, 'radio');
    assert.equal(label.children[0].name, 'draw-count');
  }
  assert.equal(drawRow.children[1].className, 'settings-note');
  assert.equal(drawRow.children[1].textContent, 'This counts from the next new game.');

  const themeChoices = byClass(byClass(groups[1], 'theme-choices')[0], 'theme-choice');
  assert.equal(themeChoices.length, THEMES.length);
  for (const [index, label] of themeChoices.entries()) {
    const input = label.children[0];
    const swatch = label.children[1];
    const name = label.children[2];
    assert.equal(input.type, 'radio');
    assert.equal(input.name, 'theme');
    assert.equal(input.value, THEMES[index].id);
    assert.match(swatch.className, /\btheme-swatch\b/);
    assert.equal(swatch.getAttribute('aria-hidden'), 'true');
    assert.equal(swatch.children[0].className, 'theme-swatch-card');
    assert.equal(swatch.style['--swatch-table'], THEMES[index].swatch.table);
    assert.equal(swatch.style['--swatch-card'], THEMES[index].swatch.card);
    assert.equal(name.textContent, THEMES[index].name);
  }

  const celebrationRow = byClass(groups[2], 'celebration-row')[0];
  const celebrations = byClass(celebrationRow.children[0], 'choice');
  assert.ok(celebrations.length >= 5);
  for (const label of celebrations) {
    assert.equal(label.children[0].type, 'radio');
    assert.equal(label.children[0].name, 'win-celebration');
  }
  assert.equal(celebrationRow.children[1].textContent, 'Preview');
  assert.equal(
    celebrationRow.children[1].getAttribute('aria-label'),
    'Preview the chosen win celebration',
  );
}));

test('the statistics panel shares the header X and keeps Reset in its footer', () => withDocument((doc) => {
  const slot = fakeElement('div');
  const game = { slots: { settings: slot }, announce() {} };
  const stats = { get: () => emptyStats(), reset() {} };
  installStatsPanel(game, stats, { onReset() {} });
  const dialog = doc.body.children.find((child) => child.id === 'stats-panel');
  assert.ok(dialog);
  const inner = dialog.children[0];
  assert.equal(inner.children[0].children[1].getAttribute('aria-label'), 'Close');
  const actions = byClass(inner, 'panel-actions')[0];
  assert.deepEqual(actions.children.map((button) => button.textContent), ['Reset statistics']);
  assert.equal(
    find(dialog, (node) => node.tagName === 'BUTTON' && node.textContent === 'Close'),
    null,
  );
}));

test('the X is sized here and takes its look from the panel theme', () => {
  const css = readFileSync(fileURLToPath(new URL('../css/settings.css', import.meta.url)), 'utf8');
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const closeRule = rules.match(/:root\[data-theme\] \.panel button\.panel-close\s*\{([^}]*)\}/);
  assert.ok(closeRule, 'the close button has a dedicated square layout rule');
  assert.match(closeRule[1], /width:\s*36px/);
  assert.match(closeRule[1], /height:\s*36px/);
  assert.match(closeRule[1], /padding:\s*0/);
  assert.doesNotMatch(closeRule[1], /\b(background|color|border|box-shadow)\s*:/,
    'the theme panel button rules still supply the X colours, border and shadow');
  assert.match(rules, /\.panel-close-icon::before[\s\S]*?background:\s*currentColor/);
  assert.match(rules, /@media \(pointer: coarse\)[\s\S]*?button\.panel-close\s*\{[^}]*width:\s*44px/);
  assert.match(rules, /\.theme-choice:has\(input:checked\)\s*\{[^}]*color-mix/);
  assert.match(rules, /\.draw-option:has\(input:checked\)\s*\{[^}]*color-mix/);
});
