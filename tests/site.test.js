// The site has no build step to catch a wrong path, and GitHub Pages minds upper and lower case.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => readFileSync(root + file, 'utf8');
const list = (dir) => readdirSync(root + dir, { recursive: true }).map((f) => `${dir}/${f}`.replaceAll('\\', '/'));
const files = new Set(['index.html', ...list('js'), ...list('css'), ...list('assets'), ...list('src')]);
const scripts = [...files].filter((f) => f.endsWith('.js'));

test('every file that index.html names is there, by a relative path', () => {
  const paths = [...read('index.html').matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((p) => !p.startsWith('data:'));
  assert.ok(paths.length > 5);
  for (const path of paths) assert.ok(files.has(path), path);
});

test('every import is relative and leads to a file', () => {
  for (const file of scripts) {
    for (const [, path] of read(file).matchAll(/^\s*(?:import|export)\b(?:[^'"\n;=]*\bfrom)?\s*['"]([^'"]+)['"]/gm)) {
      assert.match(path, /^\.\.?\//, `${file}: ${path}`);
      assert.ok(files.has(posix.join(posix.dirname(file), path)), `${file}: ${path}`);
    }
  }
});

test('the rules and the store never touch the page', () => {
  for (const file of scripts.filter((f) => f.startsWith('js/rules/') || f === 'js/store.js')) {
    const code = read(file).replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
    assert.doesNotMatch(code, /\b(document|window|localStorage|navigator|location)\b/, file);
    for (const [, path] of code.matchAll(/from '([^']+)'/g)) assert.match(path, /^\.\/(rules\/)?[a-z]+\.js$/, file);
  }
});
