const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js/data-storage.js'), 'utf8');
const context = {};
vm.runInNewContext(source, context, { filename: 'data-storage.js' });

test('legacy story progress is migrated without mutating the original object', () => {
  const original = {
    storyRead: { episodeA: true, episodeB: true },
    companionStoryRead: { episodeB: false, episodeC: true }
  };
  const normalized = context.normalizeStoryProgress(original);
  assert.deepEqual(JSON.parse(JSON.stringify(normalized)), {
    storyRead: [],
    companionStoryRead: { episodeA: true, episodeB: false, episodeC: true }
  });
  assert.deepEqual(original.storyRead, { episodeA: true, episodeB: true });
});

test('current chapter progress remains an array and malformed companion progress is reset', () => {
  const normalized = context.normalizeStoryProgress({
    storyRead: ['chapter-1'],
    companionStoryRead: ['invalid-shape']
  });
  assert.deepEqual(JSON.parse(JSON.stringify(normalized)), {
    storyRead: ['chapter-1'],
    companionStoryRead: {}
  });
});

test('persistence helper writes a JSON snapshot and reports success', () => {
  let written = null;
  const storage = { setItem(key, value) { written = [key, value]; } };
  const data = { records: [{ id: 'r1' }] };
  assert.equal(context.persistAsterData(storage, 'aster-data-v1', data), true);
  assert.deepEqual(written, ['aster-data-v1', JSON.stringify(data)]);
});

test('persistence helper reports storage failures without throwing', () => {
  const storage = { setItem() { throw new Error('quota exceeded'); } };
  assert.equal(context.persistAsterData(storage, 'aster-data-v1', {}), false);
});

test('corrupt stored JSON is reported and the original raw value is preserved', () => {
  const raw = '{"records": [broken';
  const result = context.readAsterData({ getItem() { return raw; } }, 'aster-data-v1', () => ({ records: [] }));
  assert.equal(result.error, 'parse');
  assert.equal(result.raw, raw);
  assert.deepEqual(JSON.parse(JSON.stringify(result.data)), { records: [] });
});

test('missing stored data starts with a fresh default without reporting corruption', () => {
  const result = context.readAsterData({ getItem() { return null; } }, 'aster-data-v1', () => ({ records: [] }));
  assert.equal(result.error, null);
  assert.equal(result.raw, null);
  assert.deepEqual(JSON.parse(JSON.stringify(result.data)), { records: [] });
});

test('storage read errors are surfaced instead of being treated as empty data', () => {
  const result = context.readAsterData({ getItem() { throw new Error('blocked'); } }, 'aster-data-v1', () => ({ records: [] }));
  assert.equal(result.error, 'read');
  assert.equal(result.raw, null);
  assert.deepEqual(JSON.parse(JSON.stringify(result.data)), { records: [] });
});

test('recovery snapshot is retained before a corrupt primary value can be replaced', () => {
  const values = new Map();
  const storage = { setItem(key, value) { values.set(key, value); } };
  assert.equal(context.preserveAsterRecoveryData(storage, 'aster-data-v1', '{broken'), true);
  const entries = [...values.entries()];
  assert.equal(entries.length, 1);
  assert.match(entries[0][0], /^aster-data-v1-recovery-\d+$/);
  assert.equal(entries[0][1], '{broken');
});

test('recovery snapshot failure is reported and does not throw', () => {
  const storage = { setItem() { throw new Error('quota exceeded'); } };
  assert.equal(context.preserveAsterRecoveryData(storage, 'aster-data-v1', '{broken'), false);
});


test('recovery snapshots can be listed without changing stored values', () => {
  const values = new Map([
    ['aster-data-v1', '{"records":[]}'],
    ['aster-data-v1-recovery-100', '{broken-old'],
    ['aster-data-v1-recovery-200', '{broken-new'],
    ['other-key-recovery-300', 'unrelated']
  ]);
  const storage = {
    get length() { return values.size; },
    key(index) { return [...values.keys()][index] ?? null; },
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, value); }
  };
  const result = context.listAsterRecoverySnapshots(storage, 'aster-data-v1');
  assert.equal(result.error, null);
  assert.deepEqual(JSON.parse(JSON.stringify(result.snapshots)), [
    { key: 'aster-data-v1-recovery-200', raw: '{broken-new' },
    { key: 'aster-data-v1-recovery-100', raw: '{broken-old' }
  ]);
  assert.equal(values.get('aster-data-v1-recovery-100'), '{broken-old');
  assert.equal(values.get('aster-data-v1-recovery-200'), '{broken-new');
});

test('recovery snapshot listing fails closed when storage cannot be read', () => {
  const storage = {
    get length() { return 1; },
    key() { throw new Error('blocked'); },
    getItem() { return null; }
  };
  const result = context.listAsterRecoverySnapshots(storage, 'aster-data-v1');
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { snapshots: [], error: 'read' });
});


test('data integrity check accepts a valid data set without mutating it', () => {
  const data = {
    records: [{ date: '2026-12-12', minutes: 45, subject: '英語' }],
    reports: [], studyTasks: [{ date: '2026-12-13', minutes: 30, title: '復習' }],
    bosses: [], inventory: [], partyMembers: ['lilia'],
    claimed: {}, equipped: {}, companionStoryRead: {}, goal: 180
  };
  const before = JSON.stringify(data);
  const result = context.validateAsterDataIntegrity(data);
  assert.equal(result.healthy, true);
  assert.equal(result.checked, 3);
  assert.deepEqual(JSON.parse(JSON.stringify(result.issues)), []);
  assert.equal(JSON.stringify(data), before);
});

test('data integrity check reports malformed collections and record fields without repairing them', () => {
  const data = {
    records: [{ date: '2026-02-31', minutes: -5, subject: '' }, null],
    reports: 'not-an-array', studyTasks: [{ date: 'tomorrow', minutes: -1 }],
    bosses: [], inventory: [], partyMembers: [],
    claimed: [], equipped: {}, companionStoryRead: {}, goal: 0
  };
  const result = context.validateAsterDataIntegrity(data);
  const codes = result.issues.map(issue => issue.code);
  assert.equal(result.healthy, false);
  assert.ok(codes.includes('record.date'));
  assert.ok(codes.includes('record.minutes'));
  assert.ok(codes.includes('record.subject'));
  assert.ok(codes.includes('item.invalid'));
  assert.ok(codes.includes('collection.invalid'));
  assert.ok(codes.includes('task.date'));
  assert.ok(codes.includes('task.minutes'));
  assert.ok(codes.includes('object.invalid'));
  assert.ok(codes.includes('goal.invalid'));
  assert.equal(data.records[0].minutes, -5);
  assert.equal(data.claimed.length, 0);
});

test('data integrity check handles an invalid root safely', () => {
  const result = context.validateAsterDataIntegrity(null);
  assert.equal(result.healthy, false);
  assert.equal(result.issues[0].code, 'root.invalid');
});


test('repair plan is a read-only manual review proposal and never guesses replacement values', () => {
  const data = {
    records: [{ date: 'not-a-date', minutes: -10, subject: '' }],
    reports: [], studyTasks: [], bosses: [], inventory: [], partyMembers: [],
    claimed: {}, equipped: {}, companionStoryRead: {}, goal: 180
  };
  const before = JSON.stringify(data);
  const validation = context.validateAsterDataIntegrity(data);
  const plan = context.createAsterRepairPlan(data, validation);
  assert.equal(plan.issueCount, validation.issues.length);
  assert.equal(plan.automaticCount, 0);
  assert.equal(plan.manualCount, validation.issues.length);
  assert.ok(plan.proposals.every(item => item.mode === 'manual-review' && item.requiresUserInput));
  assert.ok(plan.proposals.some(item => item.path === 'records[0].date' && item.currentValue === 'not-a-date'));
  assert.equal(JSON.stringify(data), before);
});

test('repair plan handles healthy data with no proposals', () => {
  const data = { records: [], reports: [], studyTasks: [], bosses: [], inventory: [], partyMembers: [], claimed: {}, equipped: {}, companionStoryRead: {}, goal: 180 };
  const plan = context.createAsterRepairPlan(data);
  assert.equal(plan.issueCount, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(plan.proposals)), []);
});
