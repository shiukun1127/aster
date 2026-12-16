const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const practiceEvidence = require('../src/learning/practice-evidence.js');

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

test('stored reviews, backup validation, and export share the 0-4 review lifecycle', () => {
  const storedMatch = html.match(/function validateStoredCollections\(data\)\{[\s\S]*?\n\}/);
  const backupMatch = html.match(/function validateBackup\(x\)\{[^\n]*\}/);
  const serializeMatch = html.match(/function serializeBackup\(data\)\{[^\n]*\}/);
  assert.ok(storedMatch && backupMatch && serializeMatch, 'all persistence and backup validators must exist');
  const context = {
    SUBJECTS: [['数学']], PARTY: [], SHOP_ITEMS: [],
    iso: date => {
      const d = new Date(date);
      return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
    },
  };
  vm.runInNewContext(storedMatch[0] + '\n' + backupMatch[0] + '\n' + serializeMatch[0], context);
  const validateStored = vm.runInNewContext('validateStoredCollections', context);
  const validateBackup = vm.runInNewContext('validateBackup', context);
  const serializeBackup = vm.runInNewContext('serializeBackup', context);
  const payload = step => ({
    records: [], reports: [], bosses: [],
    reviews: [{ id: 'review-step', subject: '数学', title: '復習', dueDate: '2026-12-14', step, completed: false, history: [] }],
  });
  for (const step of [0, 4]) {
    assert.equal(validateStored(payload(step)), true, 'stored state accepts step ' + step);
    assert.equal(validateBackup(payload(step)), true, 'backup accepts step ' + step);
    assert.equal(JSON.parse(serializeBackup(payload(step)).json).reviews[0].step, step, 'export preserves step ' + step);
  }
  assert.throws(() => validateStored(payload(5)), /invalid reviews/);
  assert.throws(() => validateBackup(payload(5)), /invalid reviews/);
  assert.throws(() => serializeBackup(payload(5)), /invalid reviews/);
});


test('backup import validation rejects malformed practiceEvents before live state can change', () => {
  const storedMatch = html.match(/function validateStoredCollections\(data\)\{[\s\S]*?\n\}/);
  const backupMatch = html.match(/function validateBackup\(x\)\{[^\n]*\}/);
  assert.ok(storedMatch && backupMatch, 'stored and backup validators must exist');
  const original = { records: [{ id: 'keep' }], reports: [], bosses: [], goal: 180 };
  const rawStorage = JSON.stringify(original);
  let commitAttempted = false;
  const context = {
    ASTER: { learning: { practiceEvidence } },
    SUBJECTS: [['国語'], ['数学'], ['英語'], ['日本史'], ['倫理'], ['理科基礎'], ['情報']],
    PARTY: [], SHOP_ITEMS: [], db: original,
    localStorage: { value: rawStorage, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } },
    commitBackupRestore() { commitAttempted = true; },
    iso: date => {
      const d = new Date(date);
      return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
    },
  };
  vm.runInNewContext([storedMatch[0], backupMatch[0]].join('\n'), context);
  const validateBackup = vm.runInNewContext('validateBackup', context);
  const event = {
    date: '2026-12-14', occurredAt: '2026-12-14T10:00:00.000Z', subject: '英語',
    questionCount: 1, correctCount: 1, retryCount: 0, hintCount: 0, curriculumRefs: [],
  };
  const exactCap = Array.from({ length: 10000 }, (_, i) => ({ ...event, id: 'import-cap-' + i }));
  assert.doesNotThrow(() => validateBackup({ records: [], reports: [], bosses: [], practiceEvents: exactCap }));
  const invalid = { records: [], reports: [], bosses: [], practiceEvents: [{ id: 'broken' }] };
  assert.throws(() => {
    validateBackup(invalid);
    context.commitBackupRestore(invalid);
  }, /invalid practiceEvents/);
  assert.equal(commitAttempted, false);
  assert.deepEqual(context.db, original);
  assert.equal(context.localStorage.value, rawStorage);
});
