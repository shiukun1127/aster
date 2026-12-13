'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { validateManifest } = require('./validate-asset-specs.cjs');

const ROOT = path.join(__dirname, '..');
const MANIFEST = path.join(ROOT, 'docs/asset-pipeline/asset-specs.json');

function buildPromptJob(asset) {
  const output = asset.output;
  const direction = asset.artDirection;
  const identity = asset.identity;
  const references = (asset.references || []).map(reference => ({
    source: reference.source,
    role: reference.role
  }));
  const hardRules = [
    'Create exactly one deliverable for asset ID "' + asset.id + '".',
    'Do not invent, redesign, or drift from the canonical character identity.',
    'Preserve face, hair, costume-defining features, and palette exactly as specified.',
    'Do not add text, logos, watermarks, UI frames, borders, or extra subjects unless explicitly requested.',
    'Do not crop important anatomy or defining costume details.'
  ];
  if (asset.kind === 'sprite_sheet') {
    hardRules.push(
      'This is a sprite sheet: use exactly ' + asset.sheet.rows + ' rows and ' + asset.sheet.columns + ' columns.',
      'Every cell must be a uniform rectangle of ' + asset.sheet.cellWidth + 'x' + asset.sheet.cellHeight + ' pixels.',
      'Keep every frame fully inside its own cell; no gutters, labels, borders, or spillover.'
    );
  } else if (['character_fullbody', 'character_halfbody', 'character_icon', 'character_chibi', 'expression'].includes(asset.kind) &&
             direction.background === 'transparent') {
    hardRules.push(
      'Return one isolated character image with a transparent background.',
      'Never place multiple poses, characters, or irregular cutouts on a sheet.'
    );
  }
  const negative = [
    'identity drift', 'different face', 'different hairstyle', 'costume redesign',
    'unrequested palette shift', 'extra character', 'collage', 'watermark', 'caption',
    'blurry details', 'anatomy cropped at unintended joints'
  ];
  if (direction.negativePrompt) negative.push(direction.negativePrompt);

  return {
    id: asset.id,
    characterId: asset.characterId || null,
    kind: asset.kind,
    status: asset.status,
    output: {
      path: output.path,
      format: output.format,
      width: output.width,
      height: output.height,
      alpha: output.alpha
    },
    references,
    providerPrompt: [
      'ASTER VISUAL ASSET BRIEF',
      'Purpose: ' + asset.purpose,
      'Composition: ' + direction.composition,
      'Pose: ' + direction.pose,
      'Background: ' + direction.background,
      'Creative direction: ' + direction.prompt,
      'Identity constraints: ' + identity.notes,
      'Hard requirements:',
      ...hardRules.map(rule => '- ' + rule),
      'Output requirements: ' + output.width + 'x' + output.height + ' pixels, ' +
        output.format.toUpperCase() + ', alpha ' + output.alpha + '.',
      'References are supplied separately; use them according to their declared roles.'
    ].join('\n'),
    negativePrompt: negative.join(', '),
    reviewChecklist: [
      'Compare face and identity against canonical references.',
      'Check hair, costume details, palette, and silhouette.',
      'Verify dimensions, file format, and alpha behavior.',
      'Preview at actual mobile UI size and confirm the intended crop.',
      'Do not mark approved until a human reviewer has inspected the actual output.'
    ]
  };
}

function createPromptPack(manifest, options = {}) {
  const errors = validateManifest(manifest);
  if (errors.length) throw new Error('Invalid asset manifest:\n' + errors.join('\n'));
  const requestedId = options.id || null;
  const planned = manifest.assets.filter(asset =>
    asset.status === 'planned' && (!requestedId || asset.id === requestedId)
  );
  if (requestedId && planned.length === 0) {
    throw new Error('No planned asset spec found for ID: ' + requestedId);
  }
  return {
    schemaVersion: 1,
    status: 'prompt-export-only',
    generatedCount: planned.length,
    note: 'Prompts are deterministic handoff briefs. No image provider is called and no files are generated.',
    jobs: planned.map(buildPromptJob)
  };
}

function main(argv = process.argv.slice(2)) {
  const idArg = argv.find(arg => arg.startsWith('--id='));
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
    const pack = createPromptPack(manifest, { id: idArg ? idArg.slice(5) : null });
    process.stdout.write(JSON.stringify(pack, null, 2) + '\n');
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}

if (require.main === module) main();
module.exports = { buildPromptJob, createPromptPack };
