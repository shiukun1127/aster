'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('profile archive mobile controls meet the 44px touch-target baseline', () => {
  assert.match(html, /@media\(max-width:680px\)[\s\S]*?\.profile-archive-nav button\{width:44px;height:44px;min-width:44px;min-height:44px\}/);
  assert.match(html, /\.profile-archive-top \.profile-close\{width:44px;height:44px;min-width:44px;min-height:44px;flex-basis:44px\}/);
  assert.match(html, /\.profile-roster button\{flex-basis:44px;min-width:44px;min-height:44px\}/);
  assert.match(html, /\.profile-tabs button\{min-height:44px\}/);
  assert.match(html, /\.profile-actions button\{min-height:44px\}/);
  assert.match(html, /\.profile-archive-row button\{min-height:44px\}/);
});

test('profile archive mobile layout respects both iPhone safe areas', () => {
  assert.match(html, /\.profile-archive-top\{[^}]*env\(safe-area-inset-top\)/);
  assert.match(html, /\.profile-archive-grid\{padding-bottom:calc\(7px \+ env\(safe-area-inset-bottom\)\)\}/);
});

test('profile archive keeps compact-screen refinements and reduced-motion support', () => {
  assert.match(html, /@media\(max-width:430px\)[\s\S]*?\.profile-actions button\{min-height:44px/);
  assert.match(html, /@media\(prefers-reduced-motion:reduce\)[\s\S]*?\.profile-archive-nav button[\s\S]*?transition:none/);
  assert.match(html, /id="profileRoster"/);
  assert.match(html, /class="profile-tabs"/);
});
