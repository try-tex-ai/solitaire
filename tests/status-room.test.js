import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { statusReserve } from '../js/render/layout.js';

const read = (path) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8');

test('the status reserve covers an empty line that is taller than a one-line message', () => {
  // Woodblock: the empty status has min-height 38px while a filled one-line slip
  // is 34px plus a 2px bottom margin. Reserving only the filled probe left the
  // page 2px taller than the window at rest.
  assert.equal(statusReserve({ empty: 38, oneLine: 36, actual: 0 }), 38);
  assert.equal(statusReserve({ empty: 38, oneLine: 36, actual: 38 }), 38);
  // Classic and Neon keep the empty line shorter than a one-line message.
  assert.ok(Math.abs(statusReserve({ empty: 20.59375, oneLine: 36.59375, actual: 20.59375 }) - 36.59375) < 1e-9);
  // Pixel's empty status collapses to nothing, so the one-line probe is the reserve.
  assert.equal(statusReserve({ empty: 0, oneLine: 44, actual: 0 }), 44);
});

test('a wrapped two-line status message is reserved in full', () => {
  // At 1440x900 a two-line message is about 57.6px tall in Classic and Neon,
  // 18 to 21px more than the one-line probe, which used to overflow the page.
  assert.ok(statusReserve({ empty: 36.59, oneLine: 36.59, actual: 57.59 }) >= 57.59);
  assert.equal(statusReserve({ empty: 38, oneLine: 36, actual: 56 }), 56);
  assert.equal(statusReserve({}), 0);
  assert.equal(statusReserve(), 0);
});

test('the board measures the live status and refits before the next paint', () => {
  const board = read('js/render/board.js');
  assert.match(board, /import\s*\{[\s\S]*\bstatusReserve\b[\s\S]*\}\s*from\s*'\.\/layout\.js'/, 'uses the shared status reserve');
  assert.match(board, /boxHeight\(status\)/, 'measures the status element as it is now');
  assert.match(board, /probe\.textContent\s*=\s*''/, 'probes the empty status');
  assert.match(board, /probe\.textContent\s*=\s*'\\u00a0'/, 'probes a one-line status');
  assert.match(board, /new MutationObserver\(\(\)\s*=>\s*updateLayout\(\)\)\.observe\(statusEl/, 'refits when status text changes');
  assert.match(board, /new ResizeObserver\(\(\)\s*=>\s*updateLayout\(\)\)\.observe\(statusEl/, 'refits if the status box resizes');
});
