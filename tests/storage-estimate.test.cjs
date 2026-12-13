const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const helperMatch = html.match(/function formatStorageEstimate\(estimate\)\{[\\s\\S]*?\n\}/);
const refreshMatch = html.match(/async function refreshStorageEstimate\(\)\{[\\s\\S]*?\n\}/);
assert.ok(helperMatch, 'storage estimate formatter must exist');
assert.ok(refreshMatch, 'storage estimate refresh action must exist');

function formatter() { return vm.runInNewContext(helperMatch[0] + '; formatStorageEstimate', {}); }

test('storage estimate reports approximate usage and remaining capacity', () => {
  const result = formatter()({ usage: 25 * 1024 * 1024, quota: 100 * 1024 * 1024 });
  assert.equal(result.level, 'ok');
  assert.match(result.message, /25\.0MB/);
  assert.match(result.message, /100\.0MB/);
  assert.match(result.message, /75\.0MB/);
  assert.match(result.message, /ASTER単独の使用量ではない/);
});

test('storage estimate warns at 80 percent and escalates at 95 percent', () => {
  const format = formatter();
  assert.equal(format({ usage: 80, quota: 100 }).level, 'warning');
  assert.equal(format({ usage: 95, quota: 100 }).level, 'critical');
  assert.equal(format({ usage: 101, quota: 100 }).level, 'critical');
});

test('storage estimate handles missing and invalid browser estimates safely', () => {
  const format = formatter();
  for (const value of [null, {}, { usage: -1, quota: 100 }, { usage: 1, quota: 0 }, { usage: NaN, quota: 100 }]) {
    assert.equal(format(value).level, 'unknown');
  }
});

test('refresh action explains unsupported browser API and restores its button', async () => {
  const status = { textContent: '' }, button = { disabled: false, textContent: '' };
  const context = { window: { navigator: {} }, document: { getElementById: id => id === 'storageEstimateStatus' ? status : button } };
  const run = vm.runInNewContext(refreshMatch[0] + '; refreshStorageEstimate', context);
  await run();
  assert.match(status.textContent, /対応していない/);
  assert.equal(button.disabled, false);
  assert.equal(button.textContent, '保存容量を確認');
});

test('refresh action displays the estimate and handles browser API failures', async () => {
  const status = { textContent: '' }, button = { disabled: false, textContent: '' };
  const context = {
    window: { navigator: { storage: { estimate: async () => ({ usage: 90, quota: 100 }) } } },
    document: { getElementById: id => id === 'storageEstimateStatus' ? status : button },
    formatStorageEstimate: formatter(),
  };
  await vm.runInNewContext(refreshMatch[0] + '; refreshStorageEstimate', context)();
  assert.match(status.textContent, /注意/);
  context.window.navigator.storage.estimate = async () => { throw new Error('denied'); };
  await vm.runInNewContext(refreshMatch[0] + '; refreshStorageEstimate', context)();
  assert.match(status.textContent, /取得できなかった/);
});
