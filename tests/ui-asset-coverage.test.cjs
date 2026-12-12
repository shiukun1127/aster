'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateRegistry, buildCoverage } = require('../scripts/report-ui-asset-coverage.cjs');

const root = path.join(__dirname, '..');

test('repository UI registry is valid and every unplanned source is visible in the coverage report', () => {
  const registry = JSON.parse(fs.readFileSync(path.join(root, 'docs/ui-assets/source-registry.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'docs/asset-pipeline/asset-specs.json'), 'utf8'));
  assert.deepEqual(validateRegistry(registry), []);
  const report = buildCoverage(registry, manifest);
  assert.equal(report.total, registry.assets.length);
  assert.equal(report.total, 20);
  assert.equal(report.counts['needs-spec'], 20);
  assert.ok(report.assets.every(asset => asset.state === 'needs-spec'));
});

test('matching source references link a spec to the registry and expose destination drift', () => {
  const registry = {
    schemaVersion: 1,
    assets: [{
      id: 'nav-home', source: 'https://github.com/user-attachments/assets/0ef81d59-2460-4082-ba68-df8792d1dd44',
      target: 'assets/ui/nav-home.webp', role: 'Home navigation icon', usage: ['go(home)'], offlinePriority: 'high'
    }]
  };
  const spec = {
    id: 'nav-home-icon', status: 'planned',
    references: [{ source: registry.assets[0].source, role: 'source image' }],
    output: { path: 'assets/ui/nav-home.png' }
  };
  const report = buildCoverage(registry, { schemaVersion: 1, assets: [spec] });
  assert.equal(report.assets[0].state, 'target-mismatch');
  assert.equal(report.assets[0].actualTarget, 'assets/ui/nav-home.png');
});

test('matching source and target reflect the specification lifecycle state', () => {
  const registry = {
    schemaVersion: 1,
    assets: [{
      id: 'nav-home', source: 'https://github.com/user-attachments/assets/0ef81d59-2460-4082-ba68-df8792d1dd44',
      target: 'assets/ui/nav-home.webp', role: 'Home navigation icon', usage: ['go(home)'], offlinePriority: 'high'
    }]
  };
  const spec = {
    id: 'nav-home-icon', status: 'technical_pass',
    references: [{ source: registry.assets[0].source, role: 'source image' }],
    output: { path: 'assets/ui/nav-home.webp' }
  };
  assert.equal(buildCoverage(registry, { schemaVersion: 1, assets: [spec] }).assets[0].state, 'spec-technical_pass');
});

test('rejects duplicate sources, unsafe targets, and ambiguous multiple spec matches', () => {
  const source = 'https://github.com/user-attachments/assets/0ef81d59-2460-4082-ba68-df8792d1dd44';
  const base = { id: 'nav-home', source, target: 'assets/ui/nav-home.webp', role: 'Home icon', usage: ['nav'], offlinePriority: 'high' };
  assert.ok(validateRegistry({ schemaVersion: 1, assets: [base, { ...base, id: 'nav-home-copy' }] }).some(error => error.includes('source is duplicated')));
  assert.ok(validateRegistry({ schemaVersion: 1, assets: [{ ...base, target: 'assets/../outside.webp' }] }).some(error => error.includes('safe repository-relative')));
  const second = { ...base, id: 'nav-home-copy', target: 'assets/ui/nav-home-copy.webp' };
  const spec = { id: 'nav-home-icon', status: 'planned', references: [{ source, role: 'source' }], output: { path: base.target } };
  assert.throws(() => buildCoverage({ schemaVersion: 1, assets: [base] }, { schemaVersion: 1, assets: [spec, { ...spec, id: 'duplicate-spec' }] }), /Multiple asset specs/);
});
