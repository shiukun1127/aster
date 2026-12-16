'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('home and global navigation use local, text-labelled controls', () => {
  const navs = [
    html.match(/<nav class="aster-v4-bottom"[\s\S]*?<\/nav>/)?.[0],
    html.match(/<nav class="nav aster-image-nav"[\s\S]*?<\/nav>/)?.[0]
  ];
  assert.ok(navs.every(Boolean));
  for (const nav of navs) {
    assert.equal((nav.match(/data-page=/g) || []).length, 6);
    assert.equal((nav.match(/class="nav-glyph"/g) || []).length, 6);
    assert.equal((nav.match(/class="nav-label"/g) || []).length, 6);
    assert.doesNotMatch(nav, /github\.com\/user-attachments/);
  }
});

test('navigation state follows the active page for both navigation bars', () => {
  assert.match(html, /\.nav button\[data-page\],\.aster-v4-bottom button\[data-page\]/);
  assert.match(html, /setAttribute\('aria-current','page'\)/);
  assert.match(html, /removeAttribute\('aria-current'\)/);
});

test('mobile navigation keeps 44px touch targets and visible keyboard focus', () => {
  assert.match(html, /\.nav\.aster-image-nav button,\s*\.aster-v4-bottom button\{[\s\S]*?min-width:44px;min-height:44px/);
  assert.match(html, /\.nav\.aster-image-nav button:focus-visible,\.aster-v4-bottom button:focus-visible/);
  assert.match(html, /env\(safe-area-inset-bottom\)/);
});
