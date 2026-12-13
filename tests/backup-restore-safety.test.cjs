const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const match = html.match(/function commitBackupRestore\(x\)\{[^\n]*\}/);
assert.ok(match, 'commitBackupRestore helper must exist');

function harness(saveResult) {
  const original = { records: [{ id: 'old' }], goal: 180 };
  const context = {
    db: original,
    blank: () => ({ records: [], reports: [], goal: 180 }),
    save: () => saveResult,
  };
  const commit = vm.runInNewContext(match[0] + '; commitBackupRestore', context);
  return { context, original, commit };
}

test('backup restore rolls back the complete in-memory state when persistence fails', () => {
  const h = harness(false);
  assert.equal(h.commit({ records: [{ id: 'new' }], goal: 240 }), false);
  assert.equal(h.context.db, h.original);
  assert.deepEqual(JSON.parse(JSON.stringify(h.context.db)), { records: [{ id: 'old' }], goal: 180 });
});

test('backup restore commits merged defaults and imported data only after persistence succeeds', () => {
  const h = harness(true);
  assert.equal(h.commit({ records: [{ id: 'new' }], goal: 240 }), true);
  assert.notEqual(h.context.db, h.original);
  assert.deepEqual(JSON.parse(JSON.stringify(h.context.db)), { records: [{ id: 'new' }], reports: [], goal: 240 });
});


test('backup import accepts valid review and mistake due dates', () => {
  const storedMatch = html.match(/function validateStoredCollections\(data\)\{[\s\S]*?\n\}/);
  const backupMatch = html.match(/function validateBackup\(x\)\{[^\n]*\}/);
  assert.ok(storedMatch, 'stored collection validator must exist');
  assert.ok(backupMatch, 'backup validator must exist');
  const context = {
    SUBJECTS: [['数学']],
    PARTY: [],
    SHOP_ITEMS: [],
    iso: date => {
      const d = new Date(date);
      return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
    },
  };
  vm.runInNewContext(storedMatch[0] + '\n' + backupMatch[0], context);
  const validate = vm.runInNewContext('validateBackup', context);
  const payload = {
    records: [], reports: [], bosses: [],
    reviews: [{ id: 'review-1', subject: '数学', title: '復習', dueDate: '2026-12-14', step: 0, completed: false, history: [] }],
    mistakes: [{ id: 'mistake-1', subject: '数学', title: '計算ミス', error: '符号', solution: '確認', dueDate: '2026-12-14', completed: false }],
  };
  assert.equal(validate(payload), true);
});
