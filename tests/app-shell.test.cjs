const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

test('the main application contains at least one parseable inline script', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)]
    .map(match => match[1].trim())
    .filter(Boolean);

  assert.ok(scripts.length > 0, 'Expected an inline application script');
  scripts.forEach((script, index) => {
    assert.doesNotThrow(
      () => new vm.Script(script, { filename: `index-inline-${index + 1}.js` }),
      `Inline script ${index + 1} must be syntactically valid`
    );
  });
});

test('the PWA manifest is valid JSON and its declared local icon exists', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0);

  for (const icon of manifest.icons) {
    if (typeof icon.src === 'string' && icon.src.startsWith('./')) {
      const iconPath = path.resolve(root, icon.src);
      assert.ok(iconPath.startsWith(root + path.sep), 'Icon path must stay inside the app root');
      assert.ok(fs.existsSync(iconPath), `Missing PWA icon: ${icon.src}`);
    }
  }
});

test('critical rewards and purchases roll back when persistence fails', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const guardedMutations = [
    /function buyItem\\([\\s\\S]*?if\\(!save\\(\\)\\)\\{db\\.inventory=previous;return\\}/,
    /function drawGacha\\([\\s\\S]*?if\\(!save\\(\\)\\)\\{db\\.bonusGems=previousGems;db\\.inventory=previousInventory;return\\}/,
    /function claimTreasure\\([\\s\\S]*?if\\(!save\\(\\)\\)\\{if\\(previous===undefined\\)delete db\\.claimed\\[key\\]/,
    /function questClaim\\([\\s\\S]*?if\\(!save\\(\\)\\)\\{delete db\\.claimed\\[key\\];return\\}/,
    /function claimWeeklyEvent\\([\\s\\S]*?if\\(!save\\(\\)\\)\\{delete db\\.claimed\\[e\\.key\\];return\\}/,
    /function claimDailyEvent\\([\\s\\S]*?if\\(!save\\(\\)\\)\\{delete db\\.claimed\\[e\\.key\\];return\\}/
  ];

  guardedMutations.forEach((pattern, index) => {
    assert.match(html, pattern, `Critical persistence guard ${index + 1} must remain in place`);
  });
});
