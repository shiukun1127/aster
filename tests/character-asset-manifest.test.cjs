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
      assert.equal(
        asset.sourceUrl,
        'https://github.com/user-attachments/assets/' + asset.sourceAttachment,
        asset.assetId + ' source URL must match its exact attachment ID'
      );
    } else {
      assert.equal(asset.sourceUrl, null);
      assert.equal(asset.alphaMode, 'generated-prototype');
      assert.match(asset.localizationStatus, /^generated-locally-/);
      assert.ok(['human-review-required', 'not-production-eligible'].includes(asset.approvalStatus));
    }
  }
});

test('Nagi primary and alternate full-body sources remain distinct and provenance-backed', () => {
  const nagi = manifest.characters.find((character) => character.characterId === 'nagi');
  const primary = nagi.assets.find((asset) => asset.assetId === 'character.nagi.full_body.official_v1');
  assert.equal(primary.sourceAttachment, 'df779948-167e-4393-ab6f-c412f2640019');
  assert.equal(primary.sourceUrl, 'https://github.com/user-attachments/assets/' + primary.sourceAttachment);
  assert.equal(primary.sourceDimensions[0], 1024);
  assert.equal(primary.sourceDimensions[1], 1536);
  assert.equal(primary.alphaMode, 'has-transparency');
  assert.equal(primary.alternateSources.length, 1);
  const alternate = primary.alternateSources[0];
  assert.equal(alternate.sourceAttachment, 'bdc77ac9-7e5f-4f52-a61b-757345845932');
  assert.equal(alternate.sourceUrl, 'https://github.com/user-attachments/assets/' + alternate.sourceAttachment);
  assert.equal(alternate.dimensions, null);
  assert.equal(alternate.alphaMode, 'unknown');
  assert.match(alternate.sourceStatus, /not-retrieved/);
});

test('PR #66 source audit metadata is reconciled for all ten overlapping primary portraits', () => {
  const audited = allAssets.filter((asset) => asset.kind === 'fullBody' && asset.sourceAudit);
  assert.equal(audited.length, 10);
  for (const asset of audited) {
    assert.ok(asset.sourceAudit.sourceFile.endsWith('.png'));
    assert.ok(Number.isInteger(asset.sourceAudit.byteSize) && asset.sourceAudit.byteSize > 0);
    assert.ok(['RGB', 'RGBA'].includes(asset.sourceAudit.decodedMode));
    assert.equal(asset.sourceAudit.hasTransparentPixels, asset.sourceAudit.decodedMode === 'RGBA');
    assert.equal(asset.sourceAudit.hasTransparentPixels, asset.alphaMode === 'has-transparency');
    assert.equal(asset.sourceAudit.auditedRevision, '983770c65da6433267e00aa5eb0806b16431ab17');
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

test('Ren and Serena uploaded chibi candidates remain held until safe-margin review passes', () => {
  const heldCandidates = [
    {
      characterId: 'ren',
      assetId: 'character.ren.chibi.uploaded_v1',
      dimensions: [1254, 1254]
    },
    {
      characterId: 'serena',
      assetId: 'character.serena.chibi.uploaded_v1',
      dimensions: [1024, 1024]
    }
  ];

  for (const expected of heldCandidates) {
    const asset = allAssets.find((candidate) =>
      candidate.characterId === expected.characterId &&
      candidate.assetId === expected.assetId
    );

    assert.ok(asset, expected.assetId + ' must remain inventoried');
    assert.deepEqual(asset.sourceDimensions, expected.dimensions);
    assert.match(asset.sourceUrl, /^https:\/\/github\.com\/user-attachments\/assets\//);
    assert.equal(asset.localizationStatus, 'source-attached-not-localized');
    assert.equal(asset.approvalStatus, 'on-hold-edge-margin-review-required');
    assert.equal(asset.alphaMode, 'rgba-alpha-channel-verified');
  }
});
