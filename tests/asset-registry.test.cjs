'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const registryPath = path.join(__dirname, '..', 'docs', 'character-assets', 'source-registry.json');
const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));

test('companion source registry contains ten uniquely identified, verified primary portraits', () => {
  assert.equal(registry.schemaVersion, 1);
  assert.equal(registry.status, 'source-audit-only');
  assert.equal(registry.characters.length, 10);

  const ids = registry.characters.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...ids].sort(), [
    'akari', 'haru', 'kael', 'mira', 'nagi', 'noel', 'ren', 'serena', 'theo', 'yuna'
  ]);

  for (const entry of registry.characters) {
    assert.match(entry.sourceUrl, /^https:\/\/github\.com\/user-attachments\/assets\//);
    assert.equal(entry.format, 'PNG');
    assert.ok(Number.isInteger(entry.width) && entry.width > 0);
    assert.ok(Number.isInteger(entry.height) && entry.height > 0);
    assert.ok(Number.isInteger(entry.bytes) && entry.bytes > 0);
    assert.equal(entry.mode === 'RGBA', entry.hasTransparentPixels);
    assert.equal(entry.plannedLocalPath, 'assets/companions/' + entry.id + '.webp');
    assert.ok(!entry.plannedLocalPath.includes('..'));
  }
});

test('known opaque companion sources are not marked as transparent cutouts', () => {
  const byId = Object.fromEntries(registry.characters.map((entry) => [entry.id, entry]));
  assert.equal(byId.serena.mode, 'RGB');
  assert.equal(byId.serena.hasTransparentPixels, false);
  assert.equal(byId.mira.mode, 'RGB');
  assert.equal(byId.mira.hasTransparentPixels, false);
});

test('Nagi alternate art remains explicitly separate from the primary portrait', () => {
  const nagi = registry.characters.find((entry) => entry.id === 'nagi');
  assert.ok(nagi.alternate);
  assert.match(nagi.alternate.sourceUrl, /^https:\/\/github\.com\/user-attachments\/assets\//);
  assert.equal(nagi.alternate.status, 'not-retrieved-in-this-audit');
  assert.notEqual(nagi.alternate.plannedLocalPath, nagi.plannedLocalPath);
});
