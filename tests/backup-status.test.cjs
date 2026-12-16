const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const keyMatch = html.match(/const BACKUP_STATUS_KEY='([^']+)'/);
const helperMatch = html.match(/const BACKUP_STATUS_KEY='[^']+';[\\s\\S]*?function renderBackupStatus\\(\\)\\{[^\\n]*\\}/);
assert.ok(keyMatch && helperMatch, 'backup status helpers must exist');
const key = keyMatch[1];

function harness(initial = null, failWrite = false) {
  const values = new Map(initial === null ? [] : [[key, initial]]);
  const elements = {
    jsonBackupStatus: { textContent: '' },
    photoBackupStatus: { textContent: '' },
  };
  const context = {
    localStorage: {
      getItem(name) { return values.has(name) ? values.get(name) : null; },
      setItem(name, value) { if (failWrite) throw new Error('quota'); values.set(name, value); },
    },
    document: { getElementById(id) { return elements[id] || null; } },
    toast() {},
    Date,
  };
  vm.runInNewContext(helperMatch[0], context);
  return { context, values, elements };
}

test('JSON and photo ZIP export timestamps are stored independently', () => {
  const h = harness();
  h.context.recordBackupExport('json', { records: 12 });
  const afterJson = JSON.parse(h.values.get(key));
  assert.equal(afterJson.json.details.records, 12);
  assert.equal(afterJson.photo, undefined);
  h.context.recordBackupExport('photo', { photos: 4, bytes: 1024 });
  const final = JSON.parse(h.values.get(key));
  assert.equal(final.json.details.records, 12);
  assert.equal(final.photo.details.photos, 4);
  assert.ok(Date.parse(final.json.at));
  assert.ok(Date.parse(final.photo.at));
});

test('backup status is restored and clearly labels the operation as an export request', () => {
  const saved = JSON.stringify({
    json: { at: '2026-12-16T10:00:00.000Z', details: {} },
    photo: { at: '2026-12-15T10:00:00.000Z', details: {} },
  });
  const h = harness(saved);
  h.context.renderBackupStatus();
  assert.match(h.elements.jsonBackupStatus.textContent, /JSON：/);
  assert.match(h.elements.jsonBackupStatus.textContent, /書き出し操作/);
  assert.match(h.elements.photoBackupStatus.textContent, /写真ZIP：/);
  assert.match(h.elements.photoBackupStatus.textContent, /保存先のファイル確認が必要/);
});

test('unavailable or malformed metadata never blocks the underlying export flow', () => {
  const malformed = harness('{not-json');
  assert.match(malformed.elements.jsonBackupStatus.textContent, '');
  malformed.context.renderBackupStatus();
  assert.match(malformed.elements.jsonBackupStatus.textContent, /まだ書き出し操作はない/);
  const failed = harness(null, true);
  assert.doesNotThrow(() => failed.context.recordBackupExport('json', { records: 1 }));
});
