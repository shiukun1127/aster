const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

test('application styles are loaded from an external stylesheet', () => {
  assert.match(html, /<link rel="stylesheet" href="\.\/styles\.css">/);
  assert.doesNotMatch(html, /<style(?:\s|>)/i);
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  assert.ok(css.length > 10000, 'the extracted stylesheet should not be empty');
});

test('service worker precaches the extracted stylesheet under a new cache version', () => {
  assert.match(sw, /const CACHE='aster-shell-v77'/);
  assert.match(sw, /'\.\/styles\.css'/);
});
