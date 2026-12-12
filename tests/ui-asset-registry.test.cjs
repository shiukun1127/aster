'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

test('UI source registry maps every non-character GitHub image URL exactly once', () => {
  const registry = JSON.parse(fs.readFileSync(path.join(root, 'docs/ui-assets/source-registry.json'), 'utf8'));
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const companionBlock = html.match(/const COMPANION_ART=Object\\.freeze\\(\\{([\\s\\S]*?)\\n\\}\\);/);
  assert.ok(companionBlock, 'Expected the canonical companion art map');
  const companionUrls = new Set(companionBlock[1].match(/https:\\/\\/github\\.com\\/user-attachments\\/assets\\/[0-9a-f-]+/g) || []);
  const allUrls = new Set(html.match(/https:\\/\\/github\\.com\\/user-attachments\\/assets\\/[0-9a-f-]+/g) || []);
  const uiUrls = [...allUrls].filter(url => !companionUrls.has(url)).sort();
  const registryUrls = registry.assets.map(asset => asset.source).sort();

  assert.equal(registry.status, 'source-inventory-only');
  assert.equal(registry.assets.length, 20);
  assert.deepEqual(registryUrls, uiUrls);
});

test('UI asset registry identifiers, source URLs, and future local paths are unique and safe', () => {
  const registry = JSON.parse(fs.readFileSync(path.join(root, 'docs/ui-assets/source-registry.json'), 'utf8'));
  const ids = registry.assets.map(asset => asset.id);
  const sources = registry.assets.map(asset => asset.source);
  const targets = registry.assets.map(asset => asset.target);

  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(sources).size, sources.length);
  assert.equal(new Set(targets).size, targets.length);

  for (const asset of registry.assets) {
    assert.match(asset.source, /^https:\\/\\/github\\.com\\/user-attachments\\/assets\\/[0-9a-f-]+$/);
    assert.match(asset.target, /^assets\\/ui\\/[a-z0-9-]+\\.webp$/);
    assert.ok(asset.role.length > 0);
    assert.ok(Array.isArray(asset.usage) && asset.usage.length > 0);
    assert.equal(asset.formatDecision, 'pending-source-inspection');
  }
});
