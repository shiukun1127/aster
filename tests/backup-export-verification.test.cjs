const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const practiceEvidenceSource = fs.readFileSync(path.join(__dirname, '..', 'src/learning/practice-evidence.js'), 'utf8');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const serializeMatch = html.match(/function serializeBackup\(data\)\{[^\n]*\}/);
const exportMatch = html.match(/function exportData\(\)\{[^\n]*\}/);
assert.ok(serializeMatch, 'serializeBackup helper must exist');
assert.ok(exportMatch, 'exportData handler must exist');

function harness(data, validationError = null) {
  const status = { textContent: '' };
  const button = { disabled: false };
  const anchor = { href: '', download: '', clicked: false, click() { this.clicked = true; }, remove() {} };
  const toasts = [];
  const context = {
    db: data,
    recordBackupExport() {},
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


test('JSON backup export preserves canonical practiceEvents and rejects invalid collections', () => {
  const storedMatch = html.match(/function validateStoredCollections\(data\)\{[\s\S]*?\n\}/);
  const backupMatch = html.match(/function validateBackup\(x\)\{[^\n]*\}/);
  const serializeMatch = html.match(/function serializeBackup\(data\)\{[^\n]*\}/);
  assert.ok(storedMatch && backupMatch && serializeMatch, 'stored, backup, and export validators must exist');
  const context = {
    ASTER: { learning: {} },
    SUBJECTS: [['国語'], ['数学'], ['英語'], ['日本史'], ['倫理'], ['理科基礎'], ['情報']],
    PARTY: [], SHOP_ITEMS: [],
    iso: date => {
      const d = new Date(date);
      return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
    },
  };
  // Evaluate the canonical module in the same realm as JSON.parse inside serializeBackup.
  // The canonical UMD module is evaluated in this VM realm; the exported payload originates in the host realm.
  vm.runInNewContext(practiceEvidenceSource, context);
  vm.runInNewContext([storedMatch[0], backupMatch[0], serializeMatch[0]].join('\n'), context);
  const serialize = vm.runInNewContext('serializeBackup', context);
  const event = {
    id: 'practice-export-1', date: '2026-12-14', occurredAt: '2026-12-14T10:00:00.000Z',
    subject: '英語', questionCount: 1, correctCount: 1, retryCount: 0, hintCount: 0, curriculumRefs: [],
  };
  const payload = { records: [], reports: [], bosses: [], practiceEvents: [event] };
  const result = serialize(payload);
  assert.deepEqual(JSON.parse(result.json).practiceEvents, [event]);
  const exactCap = Array.from({ length: 10000 }, (_, i) => ({ ...event, id: 'cap-' + i }));
  const capResult = serialize({ ...payload, practiceEvents: exactCap });
  const restoredCap = JSON.parse(capResult.json).practiceEvents;
  assert.equal(restoredCap.length, 10000);
  assert.deepEqual(restoredCap[0], exactCap[0]);
  assert.deepEqual(restoredCap[9999], exactCap[9999]);
  assert.throws(() => serialize({ ...payload, practiceEvents: [{ id: 'invalid' }] }), /invalid practiceEvents/);
  assert.throws(() => serialize({ ...payload, practiceEvents: Array.from({ length: 10001 }, (_, i) => ({ ...event, id: 'e-' + i })) }), /invalid practiceEvents/);
});
