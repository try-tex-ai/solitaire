import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { THEMES } from '../js/themes/registry.js';

const read = (path) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8');
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

function rule(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = strip(css).match(new RegExp(`(?:^|[}\\s])${escaped}\\s*\\{([^}]*)\\}`));
  return match ? match[1] : '';
}

test('dragged and flying cards are clipped at the window edge instead of growing the page', () => {
  const css = strip(read('css/base.css'));
  const html = rule(css, 'html');
  const body = rule(css, 'body');

  assert.match(html, /overflow-x:\s*clip/, 'no sideways page scrolling');
  assert.doesNotMatch(html, /overflow(-y)?:\s*(?:clip|hidden)/, 'the page still scrolls for a long column');
  assert.match(html, /overflow-y:\s*auto/, 'the page still scrolls for a long column');
  assert.match(body, /overflow:\s*clip/, 'the page is clipped at its box, never resized by a card');

  // The clip stays on for the whole game rather than turning page scrolling on and off.
  for (const file of ['css/base.css', 'css/input.css', 'css/animations.css']) {
    assert.doesNotMatch(strip(read(file)), /is-(?:dragging|animating)[^{]*\{[^}]*\boverflow\b/, file);
  }
  assert.doesNotMatch(read('js/input/drag.js'), /\boverflow\b/);

  // Clipping at the board or table edge would cut shadows and hint marks that show today.
  assert.doesNotMatch(strip(read('css/table.css')), /\boverflow\b/);
});

test('a computer scroll bar is slim, themed and keeps the table from shifting', () => {
  const css = strip(read('css/base.css'));
  const media = css.match(/@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(media, 'the scroll bar styling is limited to computers with a fine pointer');
  const block = media[1];

  assert.match(block, /scrollbar-gutter:\s*stable/);
  assert.match(block, /scrollbar-width:\s*thin/);
  assert.match(block, /scrollbar-color:\s*var\(--highlight\)\s+var\(--rail\)/);
  assert.doesNotMatch(block, /#[0-9a-f]{3,8}\b/i, 'no fixed hex colours');
  assert.doesNotMatch(block, /\brgba?\(/i, 'no fixed rgb colours');

  const before = css.slice(0, media.index);
  assert.doesNotMatch(before, /scrollbar-(?:gutter|width|color)/, 'phones are left as they are');
});

test('every theme supplies the colours the scroll bar uses', () => {
  const base = strip(read('css/base.css'));
  const root = base.match(/:root\s*\{([^}]*)\}/);
  assert.ok(root, ':root has the classic colours');
  for (const name of ['--highlight', '--rail']) {
    assert.match(root[1], new RegExp(`${name}:`), `classic ${name}`);
  }
  for (const theme of THEMES.filter((entry) => entry.id !== 'classic')) {
    const css = strip(read(`assets/themes/${theme.id}/theme.css`));
    for (const name of ['--highlight', '--rail']) {
      assert.match(css, new RegExp(`${name}:`), `${theme.id} ${name}`);
    }
  }
});
