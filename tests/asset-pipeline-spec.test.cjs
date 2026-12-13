'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateManifest } = require('../scripts/validate-asset-specs.cjs');

const root = path.join(__dirname, '..');
const baseAsset = () => ({
  id: 'lilia-home-halfbody',
  characterId: 'lilia',
  kind: 'character_halfbody',
  purpose: 'Home screen character presentation',
  reuseFirst: true,
  references: [{ source: 'existing:lilia-canonical', role: 'identity reference' }],
  output: { path: 'assets/companions/lilia-home.webp', format: 'webp', width: 1024, height: 1024, alpha: 'required' },
  artDirection: {
    composition: 'Waist-up, centered with safe margins',
    pose: 'A distinct relaxed greeting pose',
    background: 'transparent',
    prompt: 'Preserve the approved character design while creating a clean waist-up greeting illustration.'
  },
  identity: {
    preserveFace: true, preserveHair: true, preserveCostume: true, preservePalette: true,
    notes: 'Match the canonical Lilia reference exactly.'
  },
  acceptance: { visualReview: true, alphaReview: true, identityReview: true, mobilePreview: true },
  status: 'planned'
});

test('JSON Schema contract is valid JSON and rejects undeclared top-level fields by design', () => {
  const schema = JSON.parse(fs.readFileSync(path.join(root, 'docs/asset-pipeline/asset-spec.schema.json'), 'utf8'));
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.equal(schema.additionalProperties, false);
  assert.equal(schema.$defs.asset.additionalProperties, false);
});

test('repository asset manifest contains eleven individually planned transparent chibi assets', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'docs/asset-pipeline/asset-specs.json'), 'utf8'));
  assert.deepEqual(validateManifest(manifest), []);
  assert.equal(manifest.assets.length, 11);
  const ids = manifest.assets.map(asset => asset.characterId).sort();
  assert.deepEqual(ids, ['akari', 'haru', 'itsuki', 'kael', 'mira', 'nagi', 'noel', 'ren', 'serena', 'theo', 'yuna']);
  for (const asset of manifest.assets) {
    assert.equal(asset.kind, 'character_chibi');
    assert.equal(asset.output.format, 'png');
    assert.equal(asset.output.width, 1024);
    assert.equal(asset.output.height, 1024);
    assert.equal(asset.output.alpha, 'required');
    assert.equal(asset.artDirection.background, 'transparent');
    assert.equal(asset.status, 'planned');
    assert.equal(asset.references.length, 1);
    assert.match(asset.references[0].source, /^https:\/\/github\.com\/user-attachments\/assets\//);
    assert.match(asset.output.path, new RegExp('^assets/characters/' + asset.characterId + '/chibi-home\\.png
});

test('valid individual transparent character asset spec passes', () => {
  assert.deepEqual(validateManifest({ schemaVersion: 1, assets: [baseAsset()] }), []);
});

test('rejects duplicate IDs and duplicate output destinations', () => {
  const first = baseAsset();
  const second = { ...baseAsset() };
  assert.ok(validateManifest({ schemaVersion: 1, assets: [first, second] }).some(x => x.includes('duplicates')));
});

test('rejects unsafe paths, format mismatches, and missing identity locks', () => {
  const asset = baseAsset();
  asset.output.path = 'assets/../outside.webp';
  asset.output.format = 'png';
  asset.identity.preserveFace = false;
  const errors = validateManifest({ schemaVersion: 1, assets: [asset] });
  assert.ok(errors.some(x => x.includes('safe repository-relative')));
  assert.ok(errors.some(x => x.includes('extension must match')));
  assert.ok(errors.some(x => x.includes('preserveFace')));
});

test('transparent character cutouts require alpha and separate deliverables', () => {
  const asset = baseAsset();
  asset.output.alpha = 'forbidden';
  const errors = validateManifest({ schemaVersion: 1, assets: [asset] });
  assert.ok(errors.some(x => x.includes('transparent character art must require alpha')));
});

test('sprite sheets require regular rectangular cell geometry', () => {
  const asset = baseAsset();
  asset.kind = 'sprite_sheet';
  asset.output = { path: 'assets/ui/icons.webp', format: 'webp', width: 1000, height: 1000, alpha: 'optional' };
  asset.sheet = { rows: 2, columns: 4, cellWidth: 256, cellHeight: 256, uniformCells: true };
  const errors = validateManifest({ schemaVersion: 1, assets: [asset] });
  assert.ok(errors.some(x => x.includes('geometry must exactly match')));
});

test('approved assets require a named human reviewer', () => {
  const asset = baseAsset();
  asset.status = 'approved';
  assert.ok(validateManifest({ schemaVersion: 1, assets: [asset] }).some(x => x.includes('named reviewer')));
});
));
  }
});

test('valid individual transparent character asset spec passes', () => {
  assert.deepEqual(validateManifest({ schemaVersion: 1, assets: [baseAsset()] }), []);
});

test('rejects duplicate IDs and duplicate output destinations', () => {
  const first = baseAsset();
  const second = { ...baseAsset() };
  assert.ok(validateManifest({ schemaVersion: 1, assets: [first, second] }).some(x => x.includes('duplicates')));
});

test('rejects unsafe paths, format mismatches, and missing identity locks', () => {
  const asset = baseAsset();
  asset.output.path = 'assets/../outside.webp';
  asset.output.format = 'png';
  asset.identity.preserveFace = false;
  const errors = validateManifest({ schemaVersion: 1, assets: [asset] });
  assert.ok(errors.some(x => x.includes('safe repository-relative')));
  assert.ok(errors.some(x => x.includes('extension must match')));
  assert.ok(errors.some(x => x.includes('preserveFace')));
});

test('transparent character cutouts require alpha and separate deliverables', () => {
  const asset = baseAsset();
  asset.output.alpha = 'forbidden';
  const errors = validateManifest({ schemaVersion: 1, assets: [asset] });
  assert.ok(errors.some(x => x.includes('transparent character art must require alpha')));
});

test('sprite sheets require regular rectangular cell geometry', () => {
  const asset = baseAsset();
  asset.kind = 'sprite_sheet';
  asset.output = { path: 'assets/ui/icons.webp', format: 'webp', width: 1000, height: 1000, alpha: 'optional' };
  asset.sheet = { rows: 2, columns: 4, cellWidth: 256, cellHeight: 256, uniformCells: true };
  const errors = validateManifest({ schemaVersion: 1, assets: [asset] });
  assert.ok(errors.some(x => x.includes('geometry must exactly match')));
});

test('approved assets require a named human reviewer', () => {
  const asset = baseAsset();
  asset.status = 'approved';
  assert.ok(validateManifest({ schemaVersion: 1, assets: [asset] }).some(x => x.includes('named reviewer')));
});


test('dedicated chibi assets are accepted only as individual transparent character images', () => {
  const asset = baseAsset();
  asset.id = 'kael-home-chibi';
  asset.characterId = 'kael';
  asset.kind = 'character_chibi';
  asset.output = { path: 'assets/characters/kael/chibi-home.png', format: 'png', width: 1024, height: 1024, alpha: 'required' };
  asset.artDirection.background = 'transparent';
  assert.deepEqual(validateManifest({ schemaVersion: 1, assets: [asset] }), []);
  asset.output.alpha = 'forbidden';
  assert.ok(validateManifest({ schemaVersion: 1, assets: [asset] }).some(x => x.includes('transparent character art must require alpha')));
});
