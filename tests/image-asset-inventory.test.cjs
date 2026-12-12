'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { extractReferences, buildInventory } = require('../scripts/inventory-image-assets.cjs');

test('image inventory deduplicates URLs while preserving every source location', () => {
  const inventory = extractReferences({
    'index.html': [
      '<img src="https://github.com/user-attachments/assets/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa">',
      '<div style="background:url(https://github.com/user-attachments/assets/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb)"></div>'
    ].join('\n'),
    'js/companions.js': '<img src="https://github.com/user-attachments/assets/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa">'
  });
  assert.equal(inventory.length, 2);
  const repeated = inventory.find(item => item.source.includes('aaaaaaaa'));
  assert.equal(repeated.occurrenceCount, 2);
  assert.deepEqual(repeated.references.map(ref => ref.file), ['index.html', 'js/companions.js']);
  assert.equal(repeated.references[0].line, 1);
  assert.match(repeated.id, /^external-[a-f0-9]{12}$/);
});

test('image inventory is deterministic and does not include non-GitHub image URLs', () => {
  const input = {
    'index.html': [
      'https://example.com/photo.png',
      'https://github.com/user-attachments/assets/cccccccc-cccc-cccc-cccc-cccccccccccc'
    ].join('\n')
  };
  assert.deepEqual(extractReferences(input), extractReferences(input));
  assert.equal(extractReferences(input).length, 1);
});

test('repository inventory reports a stable inventory-only manifest', () => {
  const inventory = buildInventory(['index.html']);
  assert.equal(inventory.schemaVersion, 1);
  assert.equal(inventory.status, 'inventory-only');
  assert.ok(Number.isInteger(inventory.uniqueAssetCount));
  assert.ok(Number.isInteger(inventory.occurrenceCount));
  assert.equal(inventory.uniqueAssetCount, inventory.assets.length);
  assert.ok(inventory.scannedFiles.includes('index.html'));
});
