'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const manifestPath = path.join(root, 'docs', 'character-assets', 'asset-manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const expectedCharacterIds = [
  'akari', 'haru', 'itsuki', 'kael', 'lilia', 'mira',
  'nagi', 'noel', 'ren', 'serena', 'theo', 'yuna'
];

const allAssets = manifest.characters.flatMap((character) =>
  character.assets.map((asset) => ({ ...asset, characterId: character.characterId }))
);

test('character asset manifest remains an inventory, not a runtime asset declaration', () => {
  assert.equal(manifest.schemaVersion, 1);
  assert.match(manifest.status, /^inventory-only;/);
  assert.equal(manifest.rules.sourceUrlsAreNeverRuntimePaths, true);
  assert.match(manifest.rules.offlineReadyRequires, /local file exists/i);
  assert.match(manifest.rules.offlineReadyRequires, /service-worker cache policy/i);
  assert.match(manifest.rules.offlineReadyRequires, /offline test passes/i);
});

test('manifest contains all twelve unique character IDs and uniquely identified assets', () => {
  const ids = manifest.characters.map((character) => character.characterId);
  assert.equal(ids.length, 12);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual([...ids].sort(), expectedCharacterIds);

  const assetIds = allAssets.map((asset) => asset.assetId);
  assert.equal(assetIds.length, 21);
  assert.equal(new Set(assetIds).size, assetIds.length);
});

test('planned paths are safe, character-scoped, unique, and agree with localization state', () => {
  const plannedPaths = allAssets.map((asset) => asset.plannedPath);
  assert.equal(new Set(plannedPaths).size, plannedPaths.length);

  for (const asset of allAssets) {
    assert.match(asset.plannedPath, /^assets\/characters\/[a-z0-9_-]+\/[a-z0-9_.-]+\.png$/);
    assert.ok(!asset.plannedPath.includes('..'), asset.assetId + ' must not traverse directories');

    const absolutePath = path.resolve(root, asset.plannedPath);
    assert.ok(absolutePath.startsWith(path.join(root, 'assets', 'characters') + path.sep));

    const exists = fs.existsSync(absolutePath);
    if (asset.localizationStatus === 'localized') {
      assert.ok(exists, asset.assetId + ' is marked localized but its file is missing');
    } else {
      assert.ok(!exists, asset.assetId + ' has a planned path but is not marked localized');
    }
  }
});

test('source attachments and generated prototypes remain distinguishable', () => {
  for (const asset of allAssets) {
    if (asset.sourceAttachment) {
      assert.match(asset.sourceUrl, /^https:\/\/github\.com\/user-attachments\/assets\//);
    } else {
      assert.equal(asset.sourceUrl, null);
      assert.equal(asset.alphaMode, 'generated-prototype');
      assert.match(asset.localizationStatus, /^generated-locally-/);
      assert.ok(['human-review-required', 'not-production-eligible'].includes(asset.approvalStatus));
    }
  }
});

test('opaque official portraits are not mislabeled as transparent cutouts', () => {
  for (const characterId of ['serena', 'mira']) {
    const portrait = allAssets.find((asset) =>
      asset.characterId === characterId && asset.kind === 'fullBody'
    );
    assert.ok(portrait, characterId + ' full-body source must exist in the manifest');
    assert.equal(portrait.alphaMode, 'opaque');
  }
});
