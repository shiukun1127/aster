const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const serializeMatch = html.match(/function serializeBackup\(data\)\{[^\n]*\}/);
const exportMatch = html.match(/function exportData\(\)\{[\s\S]*?\n\}/);
assert.ok(serializeMatch, 'serializeBackup helper must exist');
assert.ok(exportMatch, 'exportData handler must exist');

function harness(data, validationError = null) {
  const status = { textContent: '' };
  const button = { disabled: false };
  const anchor = { href: '', download: '', clicked: false, click() { this.clicked = true; }, remove() {} };
  const toasts = [];
  const context = {
    db: data,
    validateBackup(value) {
      if (validationError) throw new Error(validationError);
      if (!value || !Array.isArray(value.records) || !Array.isArray(value.reports) || !Array.isArray(value.bosses)) {
        throw new Error('invalid backup collections');
      }
    },
    document: {
      getElementById(id) { return id === 'backupExportStatus' ? status : button; },
      createElement() { return anchor; },
      body: { appendChild() {} },
    },
    Blob,
    URL: { createObjectURL() { return 'blob:verified-backup'; }, revokeObjectURL() {} },
    setTimeout() {},
    iso() { return '2026-12-13'; },
    toast(message) { toasts.push(message); },
  };
  const serializeBackup = vm.runInNewContext(serializeMatch[0] + '; serializeBackup', context);
  const exportData = vm.runInNewContext(exportMatch[0] + '; exportData', context);
  return { context, status, button, anchor, toasts, serializeBackup, exportData };
}

test('JSON backup is round-tripped and validated before download', () => {
  const source = {
    records: [{ id: 'r1', subject: '英語', minutes: 45 }],
    reports: [{ date: '2026-12-13', text: 'done' }],
    bosses: [],
    goal: 180,
  };
  const h = harness(source);
  const prepared = h.serializeBackup(source);
  assert.deepEqual(JSON.parse(prepared.json), source);
  assert.equal(prepared.recordCount, 1);
  assert.equal(prepared.reportCount, 1);
  assert.equal(prepared.bossCount, 0);
  h.exportData();
  assert.equal(h.anchor.clicked, true);
  assert.equal(h.anchor.download, 'aster-backup-2026-12-13.json');
  assert.match(h.status.textContent, /内容検証済み/);
  assert.match(h.status.textContent, /記録 1件/);
  assert.equal(h.button.disabled, false);
});

test('invalid backup data is not downloaded and the user gets an error status', () => {
  const h = harness({ records: [], reports: [], bosses: [] }, 'invalid record schema');
  h.exportData();
  assert.equal(h.anchor.clicked, false);
  assert.match(h.status.textContent, /書き出しを中止/);
  assert.match(h.status.textContent, /invalid record schema/);
  assert.equal(h.button.disabled, false);
  assert.ok(h.toasts.some(message => message.includes('書き出せなかった')));
});

test('backup UI explains that contents are validated and saved file must be checked', () => {
  assert.match(html, /backupExportStatus/);
  assert.match(html, /ダウンロード後は保存先にファイルがあることも確認してね/);
});
