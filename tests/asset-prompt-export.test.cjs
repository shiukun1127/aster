'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createPromptPack } = require('../scripts/export-asset-prompts.cjs');

function spec(overrides = {}) {
  return {
    id: 'lilia-home-halfbody',
    characterId: 'lilia',
    kind: 'character_halfbody',
    purpose: 'Home screen character presentation',
    references: [{ source: 'canonical:lilia', role: 'identity reference' }],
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
    status: 'planned',
    ...overrides
  };
}

test('exports one deterministic, provider-neutral prompt job for each planned spec', () => {
  const manifest = { schemaVersion: 1, assets: [spec()] };
  const first = createPromptPack(manifest);
  const second = createPromptPack(manifest);
  assert.deepEqual(first, second);
  assert.equal(first.generatedCount, 1);
  assert.equal(first.jobs[0].id, 'lilia-home-halfbody');
  assert.match(first.jobs[0].providerPrompt, /transparent background/);
  assert.match(first.jobs[0].providerPrompt, /exactly one deliverable/);
  assert.equal(first.jobs[0].references[0].role, 'identity reference');
});

test('never exports rejected, approved, or already generated specs as generation jobs', () => {
  const manifest = { schemaVersion: 1, assets: [
    spec(),
    spec({ id: 'already-generated', status: 'generated', output: { ...spec().output, path: 'assets/generated.webp' } })
  ] };
  const pack = createPromptPack(manifest);
  assert.deepEqual(pack.jobs.map(job => job.id), ['lilia-home-halfbody']);
});

test('sprite-sheet prompt enforces exact rectangular grid and cell geometry', () => {
  const asset = spec({
    id: 'ui-icons-grid',
    characterId: null,
    kind: 'sprite_sheet',
    output: { path: 'assets/ui/icons.webp', format: 'webp', width: 1024, height: 512, alpha: 'optional' },
    artDirection: { ...spec().artDirection, background: 'transparent' },
    sheet: { rows: 2, columns: 4, cellWidth: 256, cellHeight: 256, uniformCells: true }
  });
  const job = createPromptPack({ schemaVersion: 1, assets: [asset] }).jobs[0];
  assert.match(job.providerPrompt, /exactly 2 rows and 4 columns/);
  assert.match(job.providerPrompt, /256x256 pixels/);
  assert.doesNotMatch(job.providerPrompt, /Never place multiple poses/);
});

test('specific ID selection fails closed when the ID is not a planned job', () => {
  assert.throws(
    () => createPromptPack({ schemaVersion: 1, assets: [spec()] }, { id: 'unknown' }),
    /No planned asset spec/
  );
});

test('invalid specs cannot be exported', () => {
  const broken = spec();
  broken.identity.preserveFace = false;
  assert.throws(
    () => createPromptPack({ schemaVersion: 1, assets: [broken] }),
    /Invalid asset manifest/
  );
});


test('chibi prompt explicitly requires one transparent cutout and forbids multi-pose sheets', () => {
  const asset = spec({
    id: 'kael-home-chibi',
    characterId: 'kael',
    kind: 'character_chibi',
    output: { path: 'assets/characters/kael/chibi-home.png', format: 'png', width: 1024, height: 1024, alpha: 'required' },
    artDirection: {
      composition: 'One full-body chibi centered in a square canvas with safe transparent margins',
      pose: 'A character-specific neutral waiting pose',
      background: 'transparent',
      prompt: 'Create one dedicated chibi illustration using the official full-body character reference.'
    }
  });
  const job = createPromptPack({ schemaVersion: 1, assets: [asset] }).jobs[0];
  assert.match(job.providerPrompt, /one isolated character image with a transparent background/);
  assert.match(job.providerPrompt, /Never place multiple poses, characters, or irregular cutouts on a sheet/);
  assert.match(job.providerPrompt, /1024x1024 pixels, PNG, alpha required/);
});
