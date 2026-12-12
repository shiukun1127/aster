'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const REGISTRY_PATH = path.join(ROOT, 'docs/ui-assets/source-registry.json');
const MANIFEST_PATH = path.join(ROOT, 'docs/asset-pipeline/asset-specs.json');

function validateRegistry(registry) {
  const errors = [];
  if (!registry || typeof registry !== 'object' || Array.isArray(registry)) return ['registry must be an object'];
  if (registry.schemaVersion !== 1) errors.push('registry.schemaVersion must equal 1');
  if (!Array.isArray(registry.assets)) return [...errors, 'registry.assets must be an array'];
  const ids = new Set();
  const sources = new Set();
  const targets = new Set();
  registry.assets.forEach((asset, index) => {
    const at = 'registry.assets[' + index + ']';
    if (!asset || typeof asset !== 'object' || Array.isArray(asset)) {
      errors.push(at + ' must be an object');
      return;
    }
    for (const key of ['id', 'source', 'target', 'role', 'usage', 'offlinePriority']) {
      if (!(key in asset)) errors.push(at + '.' + key + ' is required');
    }
    if (typeof asset.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(asset.id)) errors.push(at + '.id is invalid');
    else if (ids.has(asset.id)) errors.push(at + '.id is duplicated');
    else ids.add(asset.id);
    if (typeof asset.source !== 'string' || !/^https:\/\/github\.com\/user-attachments\/assets\/[0-9a-f-]+$/.test(asset.source)) {
      errors.push(at + '.source must be a GitHub user-attachment URL');
    } else if (sources.has(asset.source)) errors.push(at + '.source is duplicated');
    else sources.add(asset.source);
    if (typeof asset.target !== 'string' || !/^assets\/[A-Za-z0-9._/-]+\.(png|webp|svg)$/.test(asset.target) || asset.target.split('/').includes('..')) {
      errors.push(at + '.target must be a safe repository-relative asset path');
    } else if (targets.has(asset.target)) errors.push(at + '.target is duplicated');
    else targets.add(asset.target);
    if (typeof asset.role !== 'string' || !asset.role.trim()) errors.push(at + '.role must be non-empty');
    if (!Array.isArray(asset.usage) || asset.usage.length === 0 || asset.usage.some(item => typeof item !== 'string' || !item.trim())) {
      errors.push(at + '.usage must contain non-empty strings');
    }
    if (!['high', 'medium', 'low'].includes(asset.offlinePriority)) errors.push(at + '.offlinePriority is invalid');
  });
  return errors;
}

function buildCoverage(registry, manifest) {
  const registryErrors = validateRegistry(registry);
  if (registryErrors.length) throw new Error('Invalid UI source registry:\n' + registryErrors.join('\n'));
  if (!manifest || manifest.schemaVersion !== 1 || !Array.isArray(manifest.assets)) {
    throw new Error('Invalid asset manifest: expected schemaVersion 1 and an assets array');
  }

  const rows = registry.assets.map(sourceAsset => {
    const matches = manifest.assets.filter(spec =>
      Array.isArray(spec.references) &&
      spec.references.some(reference => reference && reference.source === sourceAsset.source)
    );
    if (matches.length > 1) {
      throw new Error('Multiple asset specs reference UI source ' + sourceAsset.id);
    }
    if (matches.length === 0) {
      return {
        id: sourceAsset.id,
        role: sourceAsset.role,
        source: sourceAsset.source,
        target: sourceAsset.target,
        usage: sourceAsset.usage,
        offlinePriority: sourceAsset.offlinePriority,
        state: 'needs-spec'
      };
    }
    const spec = matches[0];
    const targetMatches = spec.output && spec.output.path === sourceAsset.target;
    return {
      id: sourceAsset.id,
      role: sourceAsset.role,
      source: sourceAsset.source,
      target: sourceAsset.target,
      usage: sourceAsset.usage,
      offlinePriority: sourceAsset.offlinePriority,
      specId: spec.id,
      specStatus: spec.status,
      state: targetMatches ? 'spec-' + spec.status : 'target-mismatch',
      actualTarget: spec.output && spec.output.path || null
    };
  });

  const counts = rows.reduce((result, row) => {
    result[row.state] = (result[row.state] || 0) + 1;
    return result;
  }, {});
  return {
    schemaVersion: 1,
    status: 'read-only-coverage-report',
    note: 'This report never creates specs, downloads assets, changes runtime references, or edits the Service Worker.',
    total: rows.length,
    counts,
    assets: rows
  };
}

function main() {
  try {
    const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    process.stdout.write(JSON.stringify(buildCoverage(registry, manifest), null, 2) + '\n');
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}

if (require.main === module) main();
module.exports = { validateRegistry, buildCoverage };
