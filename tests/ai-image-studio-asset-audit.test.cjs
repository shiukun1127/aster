'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { auditAssetInventory, safeRelativePath } = require('../src/ai-image-studio/asset-audit.cjs');

function fixture() {
  return {
    manifest: {
      schemaVersion: 1,
      currentMainAssets: [
        { assetId: 'character.lilia.legacy_shared_v1', path: 'assets/lilia.webp', existsOnMain: true },
        { assetId: 'ui.home_scenes.legacy_v1', path: 'assets/home-scenes.webp', existsOnMain: true }
      ],
      characters: [
        { characterId: 'lilia', assets: [
          { assetId: 'character.lilia.profile.v1', plannedPath: 'assets/characters/lilia/profile.png', localizationStatus: 'localized', approvalStatus: 'approved' },
          { assetId: 'character.lilia.sd.v1', plannedPath: 'assets/characters/lilia/sd.png', localizationStatus: 'source-attached-not-localized', approvalStatus: 'human-review-required' }
        ] },
        { characterId: 'kael', assets: [
          { assetId: 'character.kael.profile.v1', plannedPath: 'assets/characters/kael/profile.png', localizationStatus: 'localized', approvalStatus: 'human-review-required' }
        ] }
      ]
    },
    files: ['assets/characters/lilia/profile.png', 'assets/lilia.webp', 'assets/unused.webp'],
    runtimeReferences: [
      { assetId: 'character.lilia.profile.v1', path: 'assets/characters/lilia/profile.png' },
      { assetId: 'character.kael.profile.v1', path: 'assets/characters/kael/profile.png' },
      { assetId: 'ui.home-scenes.v1', path: 'assets/home-scenes.webp' }
    ]
  };
}

test('reports localized missing files without treating planned candidates as missing binaries', () => {
  const report = auditAssetInventory(fixture());
  assert.deepEqual(report.localizedMissingFiles, [
    { assetId: 'character.kael.profile.v1', characterId: 'kael', path: 'assets/characters/kael/profile.png' }
  ]);
  assert.equal(report.plannedButNotLocalized.length, 1);
});

test('reports missing runtime files and unregistered runtime IDs separately', () => {
  const report = auditAssetInventory(fixture());
  assert.deepEqual(report.runtimeMissingFiles, [
    { assetId: 'character.kael.profile.v1', path: 'assets/characters/kael/profile.png' },
    { assetId: 'ui.home-scenes.v1', path: 'assets/home-scenes.webp' }
  ]);
  assert.deepEqual(report.runtimeUnregistered, [
    { assetId: 'ui.home-scenes.v1', path: 'assets/home-scenes.webp' }
  ]);
});

test('reports unreferenced local files without deleting them', () => {
  const report = auditAssetInventory(fixture());
  assert.deepEqual(report.unreferencedFiles, ['assets/unused.webp']);
  assert.equal(report.readOnly, true);
});

test('flags localized candidates that do not have explicit approval', () => {
  const report = auditAssetInventory(fixture());
  assert.deepEqual(report.candidateNotApproved, [
    { assetId: 'character.kael.profile.v1', approvalStatus: 'human-review-required' }
  ]);
});

test('detects duplicate asset IDs', () => {
  const data = fixture();
  data.manifest.characters[1].assets.push({ assetId: 'character.lilia.profile.v1', plannedPath: 'assets/duplicate.png' });
  const report = auditAssetInventory(data);
  assert.deepEqual(report.duplicateAssetIds, [{ assetId: 'character.lilia.profile.v1', count: 2 }]);
});

test('rejects unsafe repository paths and malformed inputs', () => {
  assert.equal(safeRelativePath('../secret'), false);
  assert.equal(safeRelativePath('/absolute/path'), false);
  assert.equal(safeRelativePath('assets\\file.png'), false);
  assert.throws(() => auditAssetInventory({ manifest: { characters: [] }, files: ['../outside'], runtimeReferences: [] }), /safe repository-relative/);
});

test('does not mutate the supplied inventory', () => {
  const data = fixture();
  const before = JSON.stringify(data);
  auditAssetInventory(data);
  assert.equal(JSON.stringify(data), before);
});
