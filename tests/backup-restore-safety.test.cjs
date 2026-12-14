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
  const context = {
    ASTER: { learning: { practiceEvidence } },
    SUBJECTS: [['国語'], ['数学'], ['英語'], ['日本史'], ['倫理'], ['理科基礎'], ['情報']],
    PARTY: [], SHOP_ITEMS: [], db: original,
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
  assert.throws(() => validateBackup(invalid), /invalid practiceEvents/);
  assert.deepEqual(context.db, original);
});


test('actual backup import handler rejects malformed practiceEvents before confirmation, commit, or storage change', async () => {
  const storedMatch = html.match(/function validateStoredCollections\(data\)\{[\s\S]*?\n\}/);
  const backupMatch = html.match(/function validateBackup\(x\)\{[^\n]*\}/);
  const commitMatch = html.match(/function commitBackupRestore\(x\)\{[^\n]*\}/);
  const handlerMatch = html.match(/document\.getElementById\('importFile'\)\.addEventListener\('change',async e=>\{[^\n]*\}\);/);
  assert.ok(storedMatch && backupMatch && commitMatch && handlerMatch, 'real stored, backup, commit, and import handler source must exist');
  const original = { records: [{ id: 'keep' }], reports: [], bosses: [], goal: 180 };
  const rawBefore = '{"records":[{"id":"keep"}],"goal":180}';
  let handler, saveCalls = 0, confirmCalls = 0, renderCalls = 0;
  const rawStorage = { value: rawBefore };
  const toasts = [];
  const context = {
    ASTER: { learning: { practiceEvidence } },
    SUBJECTS: [['国語'], ['数学'], ['英語'], ['日本史'], ['倫理'], ['理科基礎'], ['情報']],
    PARTY: [], SHOP_ITEMS: [], db: original,
    blank: () => ({ records: [], reports: [], bosses: [], goal: 180 }),
    save() { saveCalls++; return true; },
    localStorage: { getItem() { return rawStorage.value; }, setItem(_key, value) { rawStorage.value = value; } },
    iso: date => {
      const d = new Date(date);
      return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
    },
    normalizeLegacyStoryRead: value => value,
    confirm() { confirmCalls++; return true; },
    render() { renderCalls++; },
    toast(message) { toasts.push(message); },
    document: { getElementById() { return { addEventListener(_type, callback) { handler = callback; } }; } },
  };
  vm.runInNewContext([storedMatch[0], backupMatch[0], commitMatch[0], handlerMatch[0]].join('\n'), context);
  const malformed = { records: [], reports: [], bosses: [], practiceEvents: [{ id: 'broken' }] };
  await handler({ target: { files: [{ size: 100, async text() { return JSON.stringify(malformed); } }] } });
  assert.equal(confirmCalls, 0, 'invalid data must be rejected before user confirmation');
  assert.equal(saveCalls, 0, 'invalid data must never reach persistence');
  assert.equal(renderCalls, 0, 'invalid data must never render as restored');
  assert.deepEqual(JSON.parse(JSON.stringify(context.db)), original);
  assert.equal(rawStorage.value, rawBefore, 'rejected import must preserve the original raw localStorage payload');
  assert.ok(toasts.some(message => message.includes('復元できない')));
});

test('actual backup import handler commits and persists an exact-cap practiceEvents collection', async () => {
  const storedMatch = html.match(/function validateStoredCollections\(data\)\{[\s\S]*?\n\}/);
  const backupMatch = html.match(/function validateBackup\(x\)\{[^\n]*\}/);
  const commitMatch = html.match(/function commitBackupRestore\(x\)\{[^\n]*\}/);
  const handlerMatch = html.match(/document\.getElementById\('importFile'\)\.addEventListener\('change',async e=>\{[^\n]*\}\);/);
  assert.ok(storedMatch && backupMatch && commitMatch && handlerMatch, 'real stored, backup, commit, and import handler source must exist');
  const original = { records: [{ id: 'keep' }], reports: [], bosses: [], goal: 180 };
  let handler, saveCalls = 0, renderCalls = 0, persisted;
  const toasts = [];
  const context = {
    ASTER: { learning: { practiceEvidence } },
    SUBJECTS: [['国語'], ['数学'], ['英語'], ['日本史'], ['倫理'], ['理科基礎'], ['情報']],
    PARTY: [], SHOP_ITEMS: [], db: original,
    blank: () => ({ records: [], reports: [], bosses: [], goal: 180 }),
    save() { saveCalls++; persisted = JSON.parse(JSON.stringify(this.db)); return true; },
    localStorage: { getItem() { return null; }, setItem() {} },
    iso: date => {
      const d = new Date(date);
      return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
    },
    normalizeLegacyStoryRead: value => value,
    confirm: () => true,
    render() { renderCalls++; },
    toast(message) { toasts.push(message); },
    document: { getElementById() { return { addEventListener(_type, callback) { handler = callback; } }; } },
  };
  vm.runInNewContext([storedMatch[0], backupMatch[0], commitMatch[0], handlerMatch[0]].join('\n'), context);
  const event = {
    date: '2026-12-14', occurredAt: '2026-12-14T10:00:00.000Z', subject: '英語',
    questionCount: 1, correctCount: 1, retryCount: 0, hintCount: 0, curriculumRefs: [],
  };
  const exactCap = Array.from({ length: 10000 }, (_, i) => ({ ...event, id: 'import-commit-' + i }));
  const backup = { records: [], reports: [], bosses: [], practiceEvents: exactCap };
  await handler({ target: { files: [{ size: 9 * 1024 * 1024, async text() { return JSON.stringify(backup); } }] } });
  assert.equal(saveCalls, 1, 'valid exact-cap import must reach the real persistence commit once');
  assert.equal(renderCalls, 1, 'successful restore renders after persistence');
  assert.equal(context.db.practiceEvents.length, 10000);
  assert.equal(persisted.practiceEvents.length, 10000, 'the committed snapshot contains all events');
  assert.equal(persisted.practiceEvents[0].id, 'import-commit-0');
  assert.equal(persisted.practiceEvents[9999].id, 'import-commit-9999');
  assert.ok(toasts.some(message => message.includes('安全に復元')));
});


test('actual backup import handler rolls back live state when persistence fails', async () => {
  const storedMatch = html.match(/function validateStoredCollections\(data\)\{[\s\S]*?\n\}/);
  const backupMatch = html.match(/function validateBackup\(x\)\{[^\n]*\}/);
  const commitMatch = html.match(/function commitBackupRestore\(x\)\{[^\n]*\}/);
  const saveMatch = html.match(/function save\(\)\{[\s\S]*?\n\}/);
  const handlerMatch = html.match(/document\.getElementById\('importFile'\)\.addEventListener\('change',async e=>\{[^\n]*\}\);/);
  assert.ok(storedMatch && backupMatch && commitMatch && saveMatch && handlerMatch, 'real stored, backup, save, commit, and import handler source must exist');
  const original = { records: [{ id: 'keep' }], reports: [], bosses: [], goal: 180 };
  const originalSnapshot = JSON.stringify(original);
  const rawStorage = { value: originalSnapshot };
  let handler, renderCalls = 0;
  const toasts = [];
  const context = {
    ASTER: { learning: { practiceEvidence } },
    SUBJECTS: [['国語'], ['数学'], ['英語'], ['日本史'], ['倫理'], ['理科基礎'], ['情報']],
    PARTY: [], SHOP_ITEMS: [], db: original,
    KEY: 'aster-data-v1', storageRecoveryRequired: false, storageConflictDetected: false,
    lastKnownStorageValue: originalSnapshot,
    localStorage: {
      getItem() { return rawStorage.value; },
      setItem(_key, _value) { throw new Error('simulated quota failure'); },
    },
    iso: date => {
      const d = new Date(date);
      return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
    },
    normalizeLegacyStoryRead: value => value,
    confirm: () => true,
    render() { renderCalls++; },
    toast(message) { toasts.push(message); },
    document: { getElementById() { return { addEventListener(_type, callback) { handler = callback; } }; } },
  };
  vm.runInNewContext([storedMatch[0], backupMatch[0], commitMatch[0], saveMatch[0], handlerMatch[0]].join('\n'), context);
  const event = {
    date: '2026-12-14', occurredAt: '2026-12-14T10:00:00.000Z', subject: '英語',
    questionCount: 1, correctCount: 1, retryCount: 0, hintCount: 0, curriculumRefs: [],
  };
  const backup = { records: [], reports: [], bosses: [], practiceEvents: [{ ...event, id: 'save-failure-event' }] };
  await handler({ target: { files: [{ size: 1000, async text() { return JSON.stringify(backup); } }] } });
  assert.equal(renderCalls, 0, 'failed persistence must not render imported state');
  assert.strictEqual(context.db, original, 'failed persistence restores the original live database reference');
  assert.deepEqual(JSON.parse(JSON.stringify(context.db)), original, 'failed persistence restores the original live database contents');
  assert.equal(rawStorage.value, originalSnapshot, 'real save() leaves the existing raw storage snapshot unchanged when setItem throws');
  assert.ok(toasts.some(message => message.includes('保存できなかった')), 'the real save() failure is reported');
  assert.equal(toasts.some(message => message.includes('安全に復元')), false, 'failed persistence must not report a successful restore');
});
