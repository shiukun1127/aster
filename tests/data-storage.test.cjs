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
  const storage = { getItem(key) { return values.has(key) ? values.get(key) : null; }, setItem(key, value) { values.set(key, value); } };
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


test('repair transaction backs up the exact source before writing and verifies the result', () => {
  const values = new Map([['aster-data-v1', '{"records":[]}']]);
  const writes = [];
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { writes.push(key); values.set(key, value); }
  };
  const candidate = { records: [{ id: 'r1' }] };
  const result = context.applyAsterRepairCandidate(storage, 'aster-data-v1', '{"records":[]}', candidate, value => Array.isArray(value.records));
  assert.equal(result.ok, true);
  assert.equal(result.stage, 'complete');
  assert.equal(values.get(result.backupKey), '{"records":[]}');
  assert.deepEqual(JSON.parse(values.get('aster-data-v1')), candidate);
  assert.deepEqual(writes, [result.backupKey, 'aster-data-v1']);
});

test('repair transaction refuses stale source data without writing anything', () => {
  const values = new Map([['aster-data-v1', '{"records":[1]}']]);
  const storage = { getItem(key) { return values.get(key) ?? null; }, setItem(key, value) { values.set(key, value); } };
  const result = context.applyAsterRepairCandidate(storage, 'aster-data-v1', '{"records":[]}', { records: [] }, value => Array.isArray(value.records));
  assert.equal(result.error, 'source-changed');
  assert.equal(values.size, 1);
  assert.equal(values.get('aster-data-v1'), '{"records":[1]}');
});

test('repair transaction does not write when candidate validation fails', () => {
  const values = new Map([['aster-data-v1', '{"records":[]}']]);
  const storage = { getItem(key) { return values.get(key) ?? null; }, setItem(key, value) { values.set(key, value); } };
  const result = context.applyAsterRepairCandidate(storage, 'aster-data-v1', '{"records":[]}', { records: 'bad' }, value => Array.isArray(value.records));
  assert.equal(result.stage, 'validate-before');
  assert.equal(values.size, 1);
  assert.equal(values.get('aster-data-v1'), '{"records":[]}');
});

test('repair transaction rolls back to the original raw data after a failed write', () => {
  const original = '{"records":[]}';
  const values = new Map([['aster-data-v1', original]]);
  let primaryWrites = 0;
  const storage = {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) {
      if (key === 'aster-data-v1' && primaryWrites++ === 0) throw new Error('quota exceeded');
      values.set(key, value);
    }
  };
  const result = context.applyAsterRepairCandidate(storage, 'aster-data-v1', original, { records: [{ id: 'r1' }] }, value => Array.isArray(value.records));
  assert.equal(result.ok, false);
  assert.equal(result.rolledBack, true);
  assert.equal(values.get('aster-data-v1'), original);
  assert.equal(values.get(result.backupKey), original);
});

test('repair transaction preserves backup and reports when rollback cannot be verified', () => {
  const original = '{"records":[]}';
  const values = new Map([['aster-data-v1', original]]);
  let primaryWrites = 0;
  const storage = {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) {
      if (key === 'aster-data-v1' && primaryWrites++ > 0) throw new Error('blocked');
      values.set(key, value);
    }
  };
  let validationCalls = 0;
  const result = context.applyAsterRepairCandidate(storage, 'aster-data-v1', original, { records: [{ id: 'r1' }] }, value => Array.isArray(value.records) && ++validationCalls < 3);
  assert.equal(result.ok, false);
  assert.equal(result.rolledBack, false);
  assert.equal(values.get(result.backupKey), original);
});


test('repair transaction rejects candidates that become invalid after JSON serialization', () => {
  const original = '{"records":[]}';
  const values = new Map([['aster-data-v1', original]]);
  const storage = { getItem(key) { return values.get(key) ?? null; }, setItem(key, value) { values.set(key, value); } };
  let calls = 0;
  const result = context.applyAsterRepairCandidate(
    storage, 'aster-data-v1', original, { records: [], hidden: undefined },
    value => { calls++; return calls === 1 ? true : Object.prototype.hasOwnProperty.call(value, 'hidden'); }
  );
  assert.equal(result.ok, false);
  assert.equal(result.stage, 'validate-serialized');
  assert.equal(values.size, 1);
  assert.equal(values.get('aster-data-v1'), original);
});

test('repair transaction stops if the backup cannot be verified', () => {
  const original = '{"records":[]}';
  const values = new Map([['aster-data-v1', original]]);
  let unverifiedBackupKey = null;
  const storage = {
    getItem(key) { return key === unverifiedBackupKey ? 'wrong-backup' : (values.get(key) ?? null); },
    setItem(key, value) { values.set(key, value); if (key.includes('-pre-repair-')) unverifiedBackupKey = key; }
  };
  const result = context.applyAsterRepairCandidate(storage, 'aster-data-v1', original, { records: [] }, value => Array.isArray(value.records));
  assert.equal(result.ok, false);
  assert.equal(result.stage, 'backup-verify');
  assert.equal(values.get('aster-data-v1'), original);
});

test('repair transaction detects source changes after backup and keeps the backup', () => {
  const original = '{"records":[]}';
  const changed = '{"records":[{"id":"new"}]}';
  const values = new Map([['aster-data-v1', original]]);
  let primaryReads = 0;
  const storage = {
    getItem(key) {
      if (key === 'aster-data-v1' && ++primaryReads === 2) {
        values.set(key, changed);
      }
      return values.get(key) ?? null;
    },
    setItem(key, value) { values.set(key, value); }
  };
  const result = context.applyAsterRepairCandidate(storage, 'aster-data-v1', original, { records: [] }, value => Array.isArray(value.records));
  assert.equal(result.ok, false);
  assert.equal(result.stage, 'conflict-after-backup');
  assert.equal(values.get('aster-data-v1'), changed);
  assert.equal(values.get(result.backupKey), original);
});


test('repair diff reports added, removed, and changed paths without mutating snapshots', () => {
  const before = { records: [{ id: 'a', minutes: 20 }], goal: 60, settings: { sound: true } };
  const after = { records: [{ id: 'a', minutes: 30 }, { id: 'b', minutes: 15 }], settings: { sound: false }, theme: 'night' };
  const beforeRaw = JSON.stringify(before);
  const afterRaw = JSON.stringify(after);
  const diff = context.createAsterRepairDiff(before, after);
  assert.equal(diff.changeCount, 5);
  assert.deepEqual(JSON.parse(JSON.stringify(diff.changes.map(({ path, kind }) => ({ path, kind })))), [
    { path: '$.goal', kind: 'removed' },
    { path: '$.records[0].minutes', kind: 'changed' },
    { path: '$.records[1]', kind: 'added' },
    { path: '$.settings.sound', kind: 'changed' },
    { path: '$.theme', kind: 'added' }
  ]);
  assert.equal(JSON.stringify(before), beforeRaw);
  assert.equal(JSON.stringify(after), afterRaw);
});

test('repair diff treats a replaced array or primitive as a single exact change', () => {
  const diff = context.createAsterRepairDiff({ records: [] , mode: 'old' }, { records: {}, mode: 'new' });
  assert.equal(diff.changeCount, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(diff.changes.map(({ path, kind }) => ({ path, kind })))), [
    { path: '$.mode', kind: 'changed' },
    { path: '$.records', kind: 'changed' }
  ]);
});

test('repair diff returns no changes for equivalent primitive snapshots', () => {
  const diff = context.createAsterRepairDiff({ records: [1, 2], goal: 60 }, { records: [1, 2], goal: 60 });
  assert.equal(diff.changeCount, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(diff.changes)), []);
});


test('repair history entry stores metadata only and classifies rollback outcome', () => {
  const completed = context.createAsterRepairHistoryEntry(
    { ok: true, stage: 'complete', backupKey: 'backup-1' },
    { timestamp: 123, changeCount: 2, reviewedByUser: true }
  );
  assert.deepEqual(JSON.parse(JSON.stringify(completed)), {
    ok: true,
    entry: { timestamp: 123, status: 'completed', stage: 'complete', backupKey: 'backup-1',
      rolledBack: false, changeCount: 2, reviewedByUser: true }
  });
  const failed = context.createAsterRepairHistoryEntry(
    { ok: false, stage: 'write-or-verify', backupKey: 'backup-1', rolledBack: true },
    { timestamp: 124 }
  );
  assert.equal(failed.entry.status, 'rolled-back');
  assert.equal(Object.hasOwn(failed.entry, 'before'), false);
  assert.equal(Object.hasOwn(failed.entry, 'after'), false);
});

test('repair history append preserves existing entries and verifies the write', () => {
  const values = new Map();
  const storage = { getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value) };
  const first = { timestamp: 1, status: 'completed', stage: 'complete' };
  const second = { timestamp: 2, status: 'failed', stage: 'backup' };
  assert.deepEqual(JSON.parse(JSON.stringify(context.appendAsterRepairHistory(storage, 'history', first))),
    { ok: true, count: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(context.appendAsterRepairHistory(storage, 'history', second))),
    { ok: true, count: 2 });
  assert.deepEqual(JSON.parse(values.get('history')), [first, second]);
});

test('repair history refuses to overwrite malformed history', () => {
  const values = new Map([['history', '{broken']]);
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const result = context.appendAsterRepairHistory(storage, 'history',
    { timestamp: 1, status: 'completed', stage: 'complete' });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'history-read-failed');
  assert.equal(values.get('history'), '{broken');
});

test('repair history write failure does not alter the primary data key', () => {
  const values = new Map([['primary', '{"safe":true}']]);
  const storage = { getItem: key => values.get(key) ?? null, setItem() { throw new Error('quota'); } };
  const result = context.appendAsterRepairHistory(storage, 'history',
    { timestamp: 1, status: 'completed', stage: 'complete' });
  assert.equal(result.ok, false);
  assert.equal(values.get('primary'), '{"safe":true}');
});


test('repair history read returns entries without changing stored bytes', () => {
  const raw = JSON.stringify([{ timestamp: 10, status: 'completed', stage: 'complete' }]);
  const values = new Map([['history', raw]]);
  const storage = { getItem: key => values.get(key) ?? null, setItem() { throw new Error('must not write'); } };
  const result = context.readAsterRepairHistory(storage, 'history');
  assert.equal(result.ok, true);
  assert.equal(result.entries.length, 1);
  assert.equal(values.get('history'), raw);
});

test('repair history read reports malformed data without replacing it', () => {
  const raw = '[{"timestamp":"bad","status":"completed","stage":"complete"}]';
  const values = new Map([['history', raw]]);
  const storage = { getItem: key => values.get(key) ?? null, setItem() { throw new Error('must not write'); } };
  const result = context.readAsterRepairHistory(storage, 'history');
  assert.equal(result.ok, false);
  assert.equal(result.error, 'history-invalid-preserved');
  assert.equal(values.get('history'), raw);
});

test('missing repair history is an empty read-only history', () => {
  const storage = { getItem: () => null, setItem() { throw new Error('must not write'); } };
  assert.deepEqual(JSON.parse(JSON.stringify(context.readAsterRepairHistory(storage, 'history'))),
    { ok: true, entries: [] });
});


test('repair with history requires explicit review and records verified outcome', () => {
  const values = new Map([['primary', JSON.stringify({ value: 1 })]]);
  const storage = { getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value) };
  const blocked = context.applyAsterRepairCandidateWithHistory(
    storage, 'primary', values.get('primary'), { value: 2 }, () => true, 'history', {}
  );
  assert.equal(blocked.repair.error, 'explicit-review-required');
  assert.equal(values.get('primary'), '{"value":1}');
  assert.equal(values.has('history'), false);

  const result = context.applyAsterRepairCandidateWithHistory(
    storage, 'primary', values.get('primary'), { value: 2 }, () => true, 'history',
    { reviewedByUser: true, timestamp: 99, changeCount: 1 }
  );
  assert.equal(result.repair.ok, true);
  assert.equal(result.audit.ok, true);
  assert.deepEqual(JSON.parse(values.get('primary')), { value: 2 });
  const history = JSON.parse(values.get('history'));
  assert.equal(history.length, 1);
  assert.equal(history[0].status, 'completed');
  assert.equal(history[0].reviewedByUser, true);
  assert.equal(history[0].changeCount, 1);
});

test('audit write failure is reported separately from successful repair', () => {
  const values = new Map([['primary', '{"value":1}']]);
  const storage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => { if (key === 'history') throw new Error('quota'); values.set(key, value); }
  };
  const result = context.applyAsterRepairCandidateWithHistory(
    storage, 'primary', values.get('primary'), { value: 2 }, () => true, 'history',
    { reviewedByUser: true, timestamp: 100 }
  );
  assert.equal(result.repair.ok, true);
  assert.equal(result.audit.ok, false);
  assert.equal(result.audit.error, 'history-write-failed');
  assert.deepEqual(JSON.parse(values.get('primary')), { value: 2 });
});


test('live integrity check also runs the shared full backup schema validator', () => {
  let called = 0;
  context.validateBackup = data => {
    called++;
    assert.equal(data.marker, 'checked');
    throw new Error('invalid nested practice result');
  };
  const result = context.validateAsterDataIntegrity({
    marker: 'checked',
    records: [], reports: [], studyTasks: [], bosses: [], inventory: [], partyMembers: [],
    claimed: {}, equipped: {}, companionStoryRead: {}, goal: 180
  });
  assert.equal(called, 1);
  assert.equal(result.healthy, false);
  assert.ok(result.issues.some(issue =>
    issue.code === 'schema.invalid' &&
    issue.path === 'root' &&
    issue.message.includes('invalid nested practice result')
  ));
  delete context.validateBackup;
});

test('live integrity check stays healthy when the shared full schema validator accepts data', () => {
  let called = 0;
  context.validateBackup = () => { called++; return true; };
  const result = context.validateAsterDataIntegrity({
    records: [], reports: [], studyTasks: [], bosses: [], inventory: [], partyMembers: [],
    claimed: {}, equipped: {}, companionStoryRead: {}, goal: 180
  });
  assert.equal(called, 1);
  assert.equal(result.healthy, true);
  delete context.validateBackup;
});

test('repository adapter delegates reads and writes without changing the stored JSON contract', () => {
  const values = new Map();
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, value); }
  };
  const repository = context.createAsterRepository(storage, 'aster-data-v1');
  const fallback = () => ({ records: [] });
  assert.deepEqual(JSON.parse(JSON.stringify(repository.read(fallback))), {
    data: { records: [] }, raw: null, error: null
  });
  const snapshot = { records: [{ id: 'r1', minutes: 25 }] };
  assert.equal(repository.write(snapshot), true);
  const storedSnapshot = { ...snapshot, _asterSchemaVersion: 1 };
  const storedRaw = JSON.stringify(storedSnapshot);
  assert.equal(values.get('aster-data-v1'), storedRaw);
  const reread = repository.read(fallback);
  assert.deepEqual(JSON.parse(JSON.stringify(reread.data)), storedSnapshot);
  assert.equal(reread.raw, storedRaw);
  assert.equal(reread.error, null);
  assert.equal(reread.migration.migrated, false);
  assert.deepEqual(JSON.parse(JSON.stringify(repository.readRaw())), {
    raw: storedRaw, error: null
  });
  assert.equal(repository.key, 'aster-data-v1');
});

test('repository adapter reports storage failures and never invents empty success', () => {
  const repository = context.createAsterRepository({
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); }
  }, 'aster-data-v1');
  assert.equal(repository.read(() => ({ records: [] })).error, 'read');
  assert.equal(repository.write({ records: [] }), false);
  assert.deepEqual(JSON.parse(JSON.stringify(repository.readRaw())), { raw: null, error: 'read' });
});

test('repository prevents a stale tab from overwriting another tab and can refresh its baseline', () => {
  const values = new Map();
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, value); }
  };
  const fallback = () => ({ records: [] });
  const firstTab = context.createAsterRepository(storage, 'aster-data-v1');
  const secondTab = context.createAsterRepository(storage, 'aster-data-v1');
  firstTab.read(fallback);
  secondTab.read(fallback);

  assert.equal(firstTab.write({ records: [{ id: 'first', minutes: 20 }] }), true);
  const firstWrite = values.get('aster-data-v1');
  assert.equal(secondTab.write({ records: [{ id: 'stale', minutes: 10 }] }), false);
  assert.equal(secondTab.getLastError(), 'conflict');
  assert.equal(values.get('aster-data-v1'), firstWrite);

  const refreshed = secondTab.refresh(fallback);
  assert.equal(refreshed.error, null);
  assert.equal(refreshed.data.records[0].id, 'first');
  assert.equal(secondTab.write({ records: [{ id: 'first', minutes: 20 }, { id: 'second', minutes: 15 }] }), true);
  assert.equal(JSON.parse(values.get('aster-data-v1')).records.length, 2);
});

test('three-way merge combines independent object edits without mutating snapshots', () => {
  const base = { settings: { sound: true, theme: 'light' }, goal: 120 };
  const local = { settings: { sound: false, theme: 'light' }, goal: 120 };
  const remote = { settings: { sound: true, theme: 'dark' }, goal: 150 };
  const before = JSON.stringify([base, local, remote]);
  const result = context.createAsterThreeWayMerge(base, local, remote);
  assert.equal(result.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(result.merged)), {
    settings: { sound: false, theme: 'dark' }, goal: 150
  });
  assert.deepEqual(JSON.parse(JSON.stringify(result.conflicts)), []);
  assert.equal(JSON.stringify([base, local, remote]), before);
});

test('three-way merge flags same-field and array conflicts instead of guessing', () => {
  const base = { goal: 120, records: [{ id: 'a', minutes: 20 }] };
  const local = { goal: 150, records: [{ id: 'a', minutes: 30 }] };
  const remote = { goal: 180, records: [{ id: 'a', minutes: 25 }] };
  const result = context.createAsterThreeWayMerge(base, local, remote);
  assert.equal(result.ok, false);
  assert.deepEqual(JSON.parse(JSON.stringify(result.conflicts.map(item => item.path))), ['$.goal', '$.records.0.minutes']);
  assert.equal(result.merged.goal, 180);
  assert.equal(result.merged.records[0].minutes, 25);
});

test('three-way merge handles independent additions and deletions', () => {
  const result = context.createAsterThreeWayMerge(
    { a: 1, b: 2 },
    { a: 1, c: 3 },
    { a: 4, b: 2 }
  );
  assert.equal(result.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(result.merged)), { a: 4, c: 3 });
});

test('repository provides a three-way conflict preview without changing storage', () => {
  const values = new Map();
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, value); }
  };
  values.set('aster-data-v1', JSON.stringify({ _asterSchemaVersion: 1, settings: { sound: true, theme: 'light' } }));
  const repository = context.createAsterRepository(storage, 'aster-data-v1');
  repository.read(() => ({}));
  const remote = { _asterSchemaVersion: 1, settings: { sound: true, theme: 'dark' } };
  values.set('aster-data-v1', JSON.stringify(remote));
  const preview = repository.getConflictPreview({
    _asterSchemaVersion: 1,
    settings: { sound: false, theme: 'light' }
  });
  assert.equal(preview.ok, true);
  assert.equal(preview.merge.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(preview.merge.merged.settings)), { sound: false, theme: 'dark' });
  assert.deepEqual(JSON.parse(values.get('aster-data-v1')), remote);
});

test('repository refuses writes until it has a successful baseline read', () => {
  const repository = context.createAsterRepository({
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('should not write'); }
  }, 'aster-data-v1');
  assert.equal(repository.write({ records: [] }), false);
  assert.equal(repository.getLastError(), 'baseline-unavailable');
});

test('schema migration upgrades legacy unversioned data without mutating the source', () => {
  const legacy = { records: [{ id: 'r1' }], customField: { retained: true } };
  const before = JSON.stringify(legacy);
  const result = context.migrateAsterData(legacy);
  assert.equal(result.ok, true);
  assert.equal(result.fromVersion, 0);
  assert.equal(result.toVersion, 1);
  assert.equal(result.migrated, true);
  assert.equal(result.data._asterSchemaVersion, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(result.data.customField)), { retained: true });
  assert.equal(JSON.stringify(legacy), before);
});

test('schema migration is idempotent for current data', () => {
  const current = { records: [], _asterSchemaVersion: 1 };
  const result = context.migrateAsterData(current);
  assert.equal(result.ok, true);
  assert.equal(result.migrated, false);
  assert.equal(result.fromVersion, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(result.data)), current);
});

test('schema migration refuses invalid and future versions without changing input', () => {
  for (const data of [
    { _asterSchemaVersion: -1 },
    { _asterSchemaVersion: 1.5 },
    { _asterSchemaVersion: '1' },
    { _asterSchemaVersion: 99, records: [{ id: 'keep' }] }
  ]) {
    const before = JSON.stringify(data);
    const result = context.migrateAsterData(data);
    assert.equal(result.ok, false);
    assert.equal(JSON.stringify(data), before);
  }
  assert.equal(context.migrateAsterData({ _asterSchemaVersion: 99 }).error, 'future-schema-version');
});

test('repository migrates reads in memory and persists the version on the next successful write', () => {
  const values = new Map([['aster-data-v1', '{"records":[],"custom":"preserve"}']]);
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const repository = context.createAsterRepository(storage, 'aster-data-v1');
  const read = repository.read(() => ({ records: [] }));
  assert.equal(read.error, null);
  assert.equal(read.migration.migrated, true);
  assert.equal(read.data._asterSchemaVersion, 1);
  assert.equal(JSON.parse(values.get('aster-data-v1'))._asterSchemaVersion, undefined);
  assert.equal(repository.write(read.data), true);
  assert.equal(JSON.parse(values.get('aster-data-v1'))._asterSchemaVersion, 1);
  assert.equal(JSON.parse(values.get('aster-data-v1')).custom, 'preserve');
});

test('repository blocks writes when stored data declares a newer schema', () => {
  const raw = '{"records":[],"_asterSchemaVersion":99}';
  const values = new Map([['aster-data-v1', raw]]);
  const repository = context.createAsterRepository({
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  }, 'aster-data-v1');
  const read = repository.read(() => ({ records: [] }));
  assert.equal(read.error, 'future-schema-version');
  assert.equal(values.get('aster-data-v1'), raw);
  assert.equal(repository.write({ records: [], _asterSchemaVersion: 99 }), false);
  assert.equal(values.get('aster-data-v1'), raw);
});


test('three-way merge combines distinct record and task additions by stable ID', () => {
  const base = { records: [{ id: 'old', date: '2026-12-01', minutes: 20, subject: '英語' }], studyTasks: [] };
  const local = { records: [...base.records, { id: 'local', date: '2026-12-02', minutes: 30, subject: '数学' }], studyTasks: [{ id: 'task-local', title: '復習' }] };
  const remote = { records: [...base.records, { id: 'remote', date: '2026-12-03', minutes: 40, subject: '日本史' }], studyTasks: [{ id: 'task-remote', title: '演習' }] };
  const result = context.createAsterThreeWayMerge(base, local, remote);
  assert.equal(result.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(result.merged.records.map(x => x.id))), ['old', 'local', 'remote']);
  assert.deepEqual(JSON.parse(JSON.stringify(result.merged.studyTasks.map(x => x.id))), ['task-local', 'task-remote']);
});

test('three-way merge combines independent edits to the same stable-ID record', () => {
  const base = { records: [{ id: 'r1', minutes: 20, memo: 'before' }] };
  const local = { records: [{ id: 'r1', minutes: 30, memo: 'before' }] };
  const remote = { records: [{ id: 'r1', minutes: 20, memo: 'after' }] };
  const result = context.createAsterThreeWayMerge(base, local, remote);
  assert.equal(result.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(result.merged.records[0])), { id: 'r1', minutes: 30, memo: 'after' });
});

test('three-way merge flags conflicting edits and delete-versus-edit at the individual record field', () => {
  const sameId = context.createAsterThreeWayMerge(
    { records: [{ id: 'r1', minutes: 20 }] },
    { records: [{ id: 'r1', minutes: 30 }] },
    { records: [{ id: 'r1', minutes: 40 }] }
  );
  assert.equal(sameId.ok, false);
  assert.deepEqual(JSON.parse(JSON.stringify(sameId.conflicts.map(x => x.path))), ['$.records.0.minutes']);

  const deletion = context.createAsterThreeWayMerge(
    { records: [{ id: 'r1', minutes: 20 }] },
    { records: [] },
    { records: [{ id: 'r1', minutes: 25 }] }
  );
  assert.equal(deletion.ok, false);
  assert.deepEqual(JSON.parse(JSON.stringify(deletion.conflicts.map(x => x.path))), ['$.records.0']);
});

test('reports merge by date and malformed keyed collections safely fall back to array conflict', () => {
  const reports = context.createAsterThreeWayMerge(
    { reports: [{ date: '2026-12-01', focus: '3' }] },
    { reports: [{ date: '2026-12-01', focus: '3' }, { date: '2026-12-02', focus: '4' }] },
    { reports: [{ date: '2026-12-01', focus: '3' }, { date: '2026-12-03', focus: '2' }] }
  );
  assert.equal(reports.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(reports.merged.reports.map(x => x.date))), ['2026-12-01', '2026-12-02', '2026-12-03']);

  const malformed = context.createAsterThreeWayMerge(
    { records: [{ id: 'r1' }] },
    { records: [{ id: 'r1' }, { id: 'duplicate' }, { id: 'duplicate' }] },
    { records: [{ id: 'r1' }, { id: 'remote' }] }
  );
  assert.equal(malformed.ok, false);
  assert.deepEqual(JSON.parse(JSON.stringify(malformed.conflicts.map(x => x.path))), ['$.records']);
});

test('stable-ID array merge is deterministic and does not mutate source snapshots', () => {
  const base = { records: [{ id: 'base', minutes: 10 }] };
  const local = { records: [...base.records, { id: 'local', minutes: 20 }] };
  const remote = { records: [...base.records, { id: 'remote', minutes: 30 }] };
  const before = JSON.stringify([base, local, remote]);
  const first = context.createAsterThreeWayMerge(base, local, remote);
  const second = context.createAsterThreeWayMerge(base, local, remote);
  assert.deepEqual(JSON.parse(JSON.stringify(first)), JSON.parse(JSON.stringify(second)));
  assert.equal(JSON.stringify([base, local, remote]), before);
});


test('delete-versus-edit conflict is raised at the whole record and retains a complete remote candidate', () => {
  const result = context.createAsterThreeWayMerge(
    { records: [{ id: 'r1', date: '2026-12-01', minutes: 20, subject: '英語' }] },
    { records: [] },
    { records: [{ id: 'r1', date: '2026-12-01', minutes: 25, subject: '英語' }] }
  );
  assert.equal(result.ok, false);
  assert.deepEqual(JSON.parse(JSON.stringify(result.conflicts.map(x => x.path))), ['$.records.0']);
  assert.deepEqual(JSON.parse(JSON.stringify(result.merged.records[0])), {
    id: 'r1', date: '2026-12-01', minutes: 25, subject: '英語'
  });
  assert.equal(result.conflicts[0].local, undefined);
  assert.equal(result.conflicts[0].remote.minutes, 25);
});

test('deep equality ignores object key insertion order while preserving array order', () => {
  const same = context.createAsterThreeWayMerge(
    { records: [{ id: 'r1', meta: { a: 1, b: 2 } }] },
    { records: [{ id: 'r1', meta: { a: 1, b: 2 } }] },
    { records: [{ id: 'r1', meta: { b: 2, a: 1 } }] }
  );
  assert.equal(same.ok, true);
  assert.equal(same.conflicts.length, 0);

  const differentOrder = context.createAsterThreeWayMerge(
    { settings: ['a', 'b'] },
    { settings: ['b', 'a'] },
    { settings: ['a', 'b'] }
  );
  assert.equal(differentOrder.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(differentOrder.merged.settings)), ['b', 'a']);
});


test('stable-ID collection merge refuses to silently discard an intentional reorder', () => {
  const result = context.createAsterThreeWayMerge(
    { records: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] },
    { records: [{ id: 'b' }, { id: 'a' }, { id: 'c' }] },
    { records: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }] }
  );
  assert.equal(result.ok, false);
  assert.deepEqual(JSON.parse(JSON.stringify(result.conflicts.map(x => x.path))), ['$.records']);
});


test('live-data integrity delegates to backup validation and reports schema failures', () => {
  const valid = {
    records: [], reports: [], studyTasks: [], bosses: [], inventory: [], partyMembers: [],
    claimed: {}, equipped: {}, companionStoryRead: {}, goal: 180
  };
  context.validateBackup = () => { throw new Error('invalid companion metadata'); };
  try {
    const result = context.validateAsterDataIntegrity(valid);
    assert.equal(result.healthy, false);
    assert.ok(result.issues.some(issue =>
      issue.code === 'schema.invalid' && issue.path === 'root' &&
      issue.message.includes('invalid companion metadata')
    ));
  } finally {
    delete context.validateBackup;
  }
});

test('record IDs use a strict safe format before stored collections are rendered', () => {
  assert.equal(context.isSafeRecordId('safe-id_123'), true);
  assert.equal(context.isSafeRecordId('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(context.isSafeRecordId("bad');alert(1);//"), false);
  assert.equal(context.isSafeRecordId('<img src=x>'), false);
  assert.equal(context.isSafeRecordId('a'.repeat(81)), false);
  const safe = { records: [{ id: 'r1' }], bosses: [], studyTasks: [], mistakes: [], reviews: [], curricula: [] };
  assert.equal(context.hasSafeAsterRecordIds(safe), true);
  assert.equal(context.hasSafeAsterRecordIds({ ...safe, records: [{ id: 'bad id' }] }), false);
  assert.equal(context.hasSafeAsterRecordIds({ ...safe, curricula: [{ id: 'c1', units: [{ id: 'bad/id' }] }] }), false);
});


test('three-way merge combines independent additions across all stable-ID collections', () => {
  const collections = ['bosses', 'mistakes', 'reviews', 'curricula'];
  const base = Object.fromEntries(collections.map(key => [key, []]));
  const local = Object.fromEntries(collections.map(key => [key, [{ id: key + '-local', title: 'local' }]]));
  const remote = Object.fromEntries(collections.map(key => [key, [{ id: key + '-remote', title: 'remote' }]]));
  const result = context.createAsterThreeWayMerge(base, local, remote);
  assert.equal(result.ok, true);
  for (const key of collections) {
    assert.deepEqual(
      JSON.parse(JSON.stringify(result.merged[key].map(item => item.id))),
      [key + '-local', key + '-remote']
    );
  }
});

test('three-way merge combines independent edits and additions inside curriculum units', () => {
  const base = { curricula: [{ id: 'course-1', name: '英語', units: [
    { id: 'unit-1', name: '文法', done: false }
  ] }] };
  const local = { curricula: [{ id: 'course-1', name: '英語', units: [
    { id: 'unit-1', name: '文法', done: true },
    { id: 'unit-local', name: '長文', done: false }
  ] }] };
  const remote = { curricula: [{ id: 'course-1', name: '英語', units: [
    { id: 'unit-1', name: '文法', done: false },
    { id: 'unit-remote', name: '英作文', done: false }
  ] }] };
  const result = context.createAsterThreeWayMerge(base, local, remote);
  assert.equal(result.ok, true);
  assert.deepEqual(
    JSON.parse(JSON.stringify(result.merged.curricula[0].units.map(unit => unit.id))),
    ['unit-1', 'unit-local', 'unit-remote']
  );
  assert.equal(result.merged.curricula[0].units[0].done, true);
});

test('three-way merge reports field-level conflicts for the same mistake or review', () => {
  for (const collection of ['mistakes', 'reviews']) {
    const result = context.createAsterThreeWayMerge(
      { [collection]: [{ id: 'item-1', status: 'open' }] },
      { [collection]: [{ id: 'item-1', status: 'done' }] },
      { [collection]: [{ id: 'item-1', status: 'deferred' }] }
    );
    assert.equal(result.ok, false);
    assert.deepEqual(JSON.parse(JSON.stringify(result.conflicts.map(item => item.path))), ['$.' + collection + '.0.status']);
  }
});


test('recovery snapshots never overwrite an existing snapshot and verify the new copy', () => {
  const originalDate = context.Date || Date;
  context.Date = class extends Date { static now() { return 123456; } };
  try {
    const values = new Map([
      ['aster-data-v1-recovery-123456', 'older-a'],
      ['aster-data-v1-recovery-123456-1', 'older-b']
    ]);
    const storage = {
      getItem(key) { return values.has(key) ? values.get(key) : null; },
      setItem(key, value) { values.set(key, String(value)); }
    };
    assert.equal(context.preserveAsterRecoveryData(storage, 'aster-data-v1', 'new-raw'), true);
    assert.equal(values.get('aster-data-v1-recovery-123456'), 'older-a');
    assert.equal(values.get('aster-data-v1-recovery-123456-1'), 'older-b');
    assert.equal(values.get('aster-data-v1-recovery-123456-2'), 'new-raw');
  } finally {
    context.Date = originalDate;
  }
});

test('recovery snapshot creation reports verification and storage failures', () => {
  const noVerify = {
    getItem() { return null; },
    setItem() {}
  };
  assert.equal(context.preserveAsterRecoveryData(noVerify, 'key', 'raw'), false);
  assert.equal(context.preserveAsterRecoveryData(null, 'key', 'raw'), false);
  assert.equal(context.preserveAsterRecoveryData({ getItem() { throw new Error('blocked'); }, setItem() {} }, 'key', 'raw'), false);
});


test('auxiliary storage batch writes and verifies every value', () => {
  const values = new Map([['tutorial-seen', '0']]);
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
  const result = context.writeAsterAuxiliaryBatch(storage, [
    { key: 'tutorial-seen', value: '1' },
    { key: 'tutorial-complete', value: '1' }
  ]);
  assert.equal(result.ok, true);
  assert.equal(values.get('tutorial-seen'), '1');
  assert.equal(values.get('tutorial-complete'), '1');
});

test('auxiliary storage batch rolls back earlier writes after a later write fails', () => {
  const values = new Map([['first', 'old-first'], ['second', 'old-second']]);
  let failSecondWrite = true;
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) {
      if (key === 'second' && failSecondWrite) { failSecondWrite = false; throw new Error('quota exceeded'); }
      values.set(key, String(value));
    },
    removeItem(key) { values.delete(key); }
  };
  const result = context.writeAsterAuxiliaryBatch(storage, [
    { key: 'first', value: 'new-first' },
    { key: 'second', value: 'new-second' }
  ]);
  assert.equal(result.ok, false);
  assert.equal(result.rollbackOk, true);
  assert.equal(values.get('first'), 'old-first');
  assert.equal(values.get('second'), 'old-second');
});

test('auxiliary storage batch detects silent writes and restores the original value', () => {
  const values = new Map([['goal-labels', 'old']]);
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { if (value !== 'new') values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
  const result = context.writeAsterAuxiliaryBatch(storage, [{ key: 'goal-labels', value: 'new' }]);
  assert.equal(result.ok, false);
  assert.equal(result.rollbackOk, true);
  assert.equal(values.get('goal-labels'), 'old');
});

test('auxiliary storage batch rejects duplicate keys before making changes', () => {
  const values = new Map([['same', 'original']]);
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
  const result = context.writeAsterAuxiliaryBatch(storage, [
    { key: 'same', value: 'one' },
    { key: 'same', value: 'two' }
  ]);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'invalid-entry');
  assert.equal(values.get('same'), 'original');
});

test('auxiliary storage reads return fallback for missing keys', () => {
  const result = context.readAsterAuxiliary({ getItem() { return null; } }, 'tutorial-complete', '0');
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { ok: true, value: '0', error: null });
});

test('auxiliary storage reads fail safely when storage is blocked or unavailable', () => {
  const blocked = context.readAsterAuxiliary({ getItem() { throw new Error('blocked'); } }, 'tutorial-complete', '0');
  assert.deepEqual(JSON.parse(JSON.stringify(blocked)), { ok: false, value: '0', error: 'read' });
  const unavailable = context.readAsterAuxiliary(null, 'tutorial-complete', '0');
  assert.deepEqual(JSON.parse(JSON.stringify(unavailable)), { ok: false, value: '0', error: 'invalid-input' });
});


test('repository restores the previous persisted snapshot when write verification fails', () => {
  const values = new Map([['aster-data-v1', JSON.stringify({ records: [], keep: 'original' })]]);
  let failVerification = false;
  const storage = {
    getItem(key) {
      if (failVerification) { failVerification = false; return 'unverified-value'; }
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, value);
      if (JSON.parse(value).keep !== 'original') failVerification = true;
    },
    removeItem(key) { values.delete(key); }
  };
  const repository = context.createAsterRepository(storage, 'aster-data-v1');
  repository.read(() => ({ records: [] }));
  assert.equal(repository.write({ records: [{ id: 'new' }], keep: 'changed' }), false);
  assert.equal(repository.getLastError(), 'write-unverified');
  assert.deepEqual(JSON.parse(values.get('aster-data-v1')), { records: [], keep: 'original' });
});


test('auxiliary backup collection includes recognized app state but excludes recovery snapshots', () => {
  const values = new Map([
    ['aster-focus-timer-v1', JSON.stringify({ status: 'idle', elapsed: 0 })],
    ['aster-home-goal-labels-v1', JSON.stringify(['A', 'B', 'C'])],
    ['aster-home-goals-2026-12-13', JSON.stringify([0, 2])],
    ['aster-data-v1-recovery-123', '{broken'],
    ['unrelated-key', 'secret']
  ]);
  const storage = {
    get length() { return values.size; },
    key(index) { return [...values.keys()][index] ?? null; },
    getItem(key) { return values.has(key) ? values.get(key) : null; }
  };
  const result = context.collectAsterAuxiliaryBackup(storage);
  assert.equal(result.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(result.values)), {
    'aster-focus-timer-v1': JSON.stringify({ status: 'idle', elapsed: 0 }),
    'aster-home-goal-labels-v1': JSON.stringify(['A', 'B', 'C']),
    'aster-home-goals-2026-12-13': JSON.stringify([0, 2])
  });
});

test('auxiliary backup validation rejects malformed values and unsafe keys', () => {
  assert.equal(context.validateAsterAuxiliaryBackup({ 'aster-tutorial-complete': '1' }), true);
  assert.equal(context.validateAsterAuxiliaryBackup({ 'aster-tutorial-complete': 'true' }), false);
  assert.equal(context.validateAsterAuxiliaryBackup({ 'aster-home-goal-labels-v1': JSON.stringify(['A']) }), false);
  assert.equal(context.validateAsterAuxiliaryBackup({ '../aster-focus-timer-v1': '{}' }), false);
  assert.equal(context.validateAsterAuxiliaryBackup({ 'aster-home-goals-2026-99-99': '[]' }), false);
});

test('versioned backup envelope preserves data and auxiliary state without mutating sources', () => {
  const data = { records: [{ id: 'r1' }], custom: { keep: true } };
  const auxiliary = { 'aster-tutorial-complete': '1' };
  const before = JSON.stringify([data, auxiliary]);
  const created = context.createAsterBackupEnvelope(data, auxiliary);
  assert.equal(created.ok, true);
  assert.equal(created.backup.format, 'ASTER_BACKUP');
  assert.equal(created.backup.version, 2);
  const normalized = context.normalizeAsterBackupEnvelope(created.backup);
  assert.equal(normalized.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(normalized.data)), data);
  assert.deepEqual(JSON.parse(JSON.stringify(normalized.auxiliary)), auxiliary);
  assert.equal(JSON.stringify([data, auxiliary]), before);
});

test('backup envelope reader remains compatible with legacy root-level JSON backups', () => {
  const legacy = { records: [], reports: [], bosses: [] };
  const normalized = context.normalizeAsterBackupEnvelope(legacy);
  assert.equal(normalized.ok, true);
  assert.equal(normalized.data, legacy);
  assert.equal(normalized.auxiliary, null);
});

test('backup envelope reader rejects unsupported versions and malformed auxiliary payloads', () => {
  assert.equal(context.normalizeAsterBackupEnvelope({
    format: 'ASTER_BACKUP', version: 99, data: {}, auxiliary: {}
  }).ok, false);
  assert.equal(context.normalizeAsterBackupEnvelope({
    format: 'ASTER_BACKUP', version: 2, data: {}, auxiliary: { unsafe: 'x' }
  }).ok, false);
});


test('auxiliary backup validates focus timer state shape and timing fields', () => {
  const valid = { status: 'running', elapsed: 1200, startedAt: 1760000000000, subject: '英語', content: '長文読解' };
  assert.equal(context.validateAsterAuxiliaryBackup({ 'aster-focus-timer-v1': JSON.stringify(valid) }), true);
  assert.equal(context.validateAsterAuxiliaryBackup({ 'aster-focus-timer-v1': JSON.stringify({ status: 'paused', elapsed: 5000, pendingRecord: true, pendingMinutes: 12 }) }), true);
  assert.equal(context.validateAsterAuxiliaryBackup({ 'aster-focus-timer-v1': JSON.stringify({ status: 'running', elapsed: -1, startedAt: 1760000000000 }) }), false);
  assert.equal(context.validateAsterAuxiliaryBackup({ 'aster-focus-timer-v1': JSON.stringify({ status: 'running', elapsed: 10 }) }), false);
  assert.equal(context.validateAsterAuxiliaryBackup({ 'aster-focus-timer-v1': JSON.stringify({ status: 'paused', elapsed: 10, startedAt: 1760000000000 }) }), false);
  assert.equal(context.validateAsterAuxiliaryBackup({ 'aster-focus-timer-v1': JSON.stringify({ status: 'paused', elapsed: 10, pendingRecord: true, pendingMinutes: 0 }) }), false);
  assert.equal(context.validateAsterAuxiliaryBackup({ 'aster-focus-timer-v1': JSON.stringify({ status: 'idle', elapsed: 0, unexpected: true }) }), false);
});


test('auxiliary backup accepts the normalized paused focus timer state', () => {
  const paused = { status: 'paused', elapsed: 120000, subject: '英語', content: '長文', pendingRecord: false, pendingMinutes: 0 };
  assert.equal(context.validateAsterAuxiliaryBackup({
    'aster-focus-timer-v1': JSON.stringify(paused)
  }), true);
});


test('versioned backup restore applies auxiliary state and primary data together', () => {
  const values = new Map([['aster-tutorial-complete', '1']]);
  const storage = {
    get length() { return values.size; },
    key(index) { return [...values.keys()][index] ?? null; },
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
  let primaryApplied = false;
  const result = context.restoreAsterBackupEnvelope(storage, {
    'aster-home-goal-labels-v1': JSON.stringify(['X', 'Y', 'Z'])
  }, () => { primaryApplied = true; return true; });
  assert.equal(result.ok, true);
  assert.equal(primaryApplied, true);
  assert.equal(values.has('aster-tutorial-complete'), false);
  assert.equal(values.get('aster-home-goal-labels-v1'), JSON.stringify(['X', 'Y', 'Z']));
});

test('versioned backup restore rolls auxiliary state back when primary persistence fails', () => {
  const oldRaw = JSON.stringify(['A', 'B', 'C']);
  const values = new Map([['aster-home-goal-labels-v1', oldRaw], ['aster-tutorial-complete', '1']]);
  const storage = {
    get length() { return values.size; },
    key(index) { return [...values.keys()][index] ?? null; },
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
  const result = context.restoreAsterBackupEnvelope(storage, {
    'aster-home-goal-labels-v1': JSON.stringify(['X', 'Y', 'Z'])
  }, () => false);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'primary-write');
  assert.equal(result.rollbackOk, true);
  assert.equal(values.get('aster-home-goal-labels-v1'), oldRaw);
  assert.equal(values.get('aster-tutorial-complete'), '1');
});

test('invalid auxiliary backup never calls the primary restore callback', () => {
  let called = false;
  const result = context.restoreAsterBackupEnvelope({}, { unsafe: 'value' }, () => { called = true; return true; });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'invalid-auxiliary');
  assert.equal(called, false);
});

test('legacy backup restore skips auxiliary storage and remains supported', () => {
  let called = false;
  const result = context.restoreAsterBackupEnvelope({}, null, () => { called = true; return true; });
  assert.equal(result.ok, true);
  assert.equal(called, true);
});
