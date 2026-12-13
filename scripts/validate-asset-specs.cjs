'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const MANIFEST = path.join(ROOT, 'docs/asset-pipeline/asset-specs.json');

function validateManifest(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return ['manifest must be an object'];
  }
  if (manifest.schemaVersion !== 1) errors.push('schemaVersion must equal 1');
  if (!Array.isArray(manifest.assets)) return [...errors, 'assets must be an array'];

  const ids = new Set();
  const outputPaths = new Set();
  const allowedKinds = new Set([
    'character_fullbody', 'character_halfbody', 'character_icon', 'character_chibi',
    'expression', 'ui_icon', 'background', 'sprite_sheet'
  ]);

  manifest.assets.forEach((asset, index) => {
    const at = 'assets[' + index + ']';
    if (!asset || typeof asset !== 'object' || Array.isArray(asset)) {
      errors.push(at + ' must be an object');
      return;
    }
    const required = ['id', 'kind', 'purpose', 'output', 'artDirection', 'identity', 'acceptance', 'status'];
    for (const key of required) if (!(key in asset)) errors.push(at + '.' + key + ' is required');
    if (typeof asset.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(asset.id)) {
      errors.push(at + '.id must be a kebab-case identifier');
    } else if (ids.has(asset.id)) errors.push(at + '.id duplicates ' + asset.id);
    else ids.add(asset.id);

    if (!allowedKinds.has(asset.kind)) errors.push(at + '.kind is unsupported');
    if (typeof asset.purpose !== 'string' || asset.purpose.trim().length < 8) errors.push(at + '.purpose must explain its use');
    if (asset.characterId !== undefined && asset.characterId !== null &&
        (typeof asset.characterId !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(asset.characterId))) {
      errors.push(at + '.characterId must be a stable kebab-case ID or null');
    }

    const output = asset.output || {};
    if (typeof output.path !== 'string' ||
        !/^(assets|public\/assets)\/[A-Za-z0-9._/-]+\.(png|webp|svg)$/.test(output.path) ||
        output.path.split('/').includes('..')) {
      errors.push(at + '.output.path must be a safe repository-relative asset path');
    } else if (outputPaths.has(output.path)) errors.push(at + '.output.path duplicates ' + output.path);
    else outputPaths.add(output.path);
    if (!['png', 'webp', 'svg'].includes(output.format)) errors.push(at + '.output.format is unsupported');
    if (!Number.isInteger(output.width) || output.width < 1 || output.width > 8192) errors.push(at + '.output.width must be 1..8192');
    if (!Number.isInteger(output.height) || output.height < 1 || output.height > 8192) errors.push(at + '.output.height must be 1..8192');
    if (!['required', 'forbidden', 'optional'].includes(output.alpha)) errors.push(at + '.output.alpha is invalid');
    if (output.path && output.format && !output.path.endsWith('.' + output.format)) errors.push(at + '.output.path extension must match format');

    const direction = asset.artDirection || {};
    for (const key of ['composition', 'pose', 'background', 'prompt']) {
      if (typeof direction[key] !== 'string' || direction[key].trim().length < (key === 'prompt' ? 20 : 3)) {
        errors.push(at + '.artDirection.' + key + ' is missing or too short');
      }
    }
    if (!['transparent', 'opaque', 'scene', 'not_applicable'].includes(direction.background)) {
      errors.push(at + '.artDirection.background is invalid');
    }

    const identity = asset.identity || {};
    for (const key of ['preserveFace', 'preserveHair', 'preserveCostume', 'preservePalette']) {
      if (identity[key] !== true) errors.push(at + '.identity.' + key + ' must be true');
    }
    if (typeof identity.notes !== 'string' || identity.notes.trim().length < 8) errors.push(at + '.identity.notes must document identity constraints');

    const acceptance = asset.acceptance || {};
    for (const key of ['visualReview', 'alphaReview', 'identityReview', 'mobilePreview']) {
      if (acceptance[key] !== true) errors.push(at + '.acceptance.' + key + ' must be required');
    }
    if (!['planned', 'generated', 'technical_pass', 'approved', 'integrated', 'rejected'].includes(asset.status)) {
      errors.push(at + '.status is invalid');
    }

    if (asset.kind === 'sprite_sheet') {
      const sheet = asset.sheet || {};
      for (const key of ['rows', 'columns', 'cellWidth', 'cellHeight']) {
        if (!Number.isInteger(sheet[key]) || sheet[key] < 1) errors.push(at + '.sheet.' + key + ' must be a positive integer');
      }
      if (sheet.uniformCells !== true) errors.push(at + '.sheet.uniformCells must be true');
      if (Number.isInteger(sheet.rows) && Number.isInteger(sheet.columns) &&
          Number.isInteger(sheet.cellWidth) && Number.isInteger(sheet.cellHeight) &&
          (output.width !== sheet.columns * sheet.cellWidth || output.height !== sheet.rows * sheet.cellHeight)) {
        errors.push(at + '.sheet geometry must exactly match output dimensions');
      }
    } else if (asset.sheet !== undefined) {
      errors.push(at + '.sheet is only allowed for sprite_sheet assets');
    }
    if (['character_fullbody', 'character_halfbody', 'character_icon', 'character_chibi', 'expression'].includes(asset.kind) &&
        output.alpha !== 'required' && direction.background === 'transparent') {
      errors.push(at + ' transparent character art must require alpha');
    }
    if (asset.status === 'approved' || asset.status === 'integrated') {
      if (!asset.review || typeof asset.review.reviewer !== 'string' || !asset.review.reviewer.trim()) {
        errors.push(at + ' approved assets require a named reviewer');
      }
    }
  });
  return errors;
}

function main() {
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  } catch (error) {
    process.stderr.write('Unable to read asset manifest: ' + error.message + '\n');
    process.exitCode = 1;
    return;
  }
  const errors = validateManifest(manifest);
  if (errors.length) {
    process.stderr.write(errors.map(error => '- ' + error).join('\n') + '\n');
    process.exitCode = 1;
    return;
  }
  process.stdout.write('Asset manifest valid (' + manifest.assets.length + ' specs).\n');
}

if (require.main === module) main();
module.exports = { validateManifest };
