'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createBackupEnvelope, validateBackupEnvelope, serializeBackup,
  parseBackup, fingerprintDatabase, prepareRestore
} = require('../src/ai/backup.cjs');

function fixture() {
  return {
    records: [{ id: 'r1', date: '2026-12-12', subject: '英語', minutes: 60, content: 'private study note' }],
    reports: [], studyTasks: [], reviews: [], mistakes: [], curricula: [], bosses: [], claimed: {}
  };
}

test('creates deterministic integrity metadata while preserving full local data', () => {
  const input = fixture();
  const envelope = createBackupEnvelope(input, { createdAt: '2026-12-12T09:00:00.000Z' });
  assert.equal(validateBackupEnvelope(envelope).valid, true);
  assert.equal(envelope.payload.records[0].content, 'private study note');
  assert.equal(envelope.sha256.length, 64);
  assert.equal(Object.isFrozen(envelope), true);
  assert.equal(JSON.stringify(input), JSON.stringify(fixture()));
});

test('round-trips a backup and rejects malformed or corrupted exports', () => {
  const envelope = createBackupEnvelope(fixture(), { createdAt: '2026-12-12T09:00:00.000Z' });
  const serialized = serializeBackup(envelope);
  const parsed = parseBackup(serialized);
  assert.equal(parsed.valid, true);
  assert.deepEqual(parsed.payload, fixture());
  const corrupted = JSON.parse(serialized);
  corrupted.payload.records[0].minutes = 5;
  assert.equal(validateBackupEnvelope(corrupted).reason, 'checksum_mismatch');
  assert.equal(parseBackup('{broken').reason, 'invalid_json');
  assert.equal(parseBackup('x'.repeat(5 * 1024 * 1024 + 70000)).reason, 'backup_too_large');
});

test('rejects unknown versions, dangerous keys, invalid timestamps, and oversized data', () => {
  const envelope = createBackupEnvelope(fixture(), { createdAt: '2026-12-12T09:00:00.000Z' });
  assert.equal(validateBackupEnvelope({ ...envelope, version: 99 }).reason, 'unsupported_backup_version');
  assert.throws(() => createBackupEnvelope(JSON.parse('{"records":[],"constructor":{"prototype":{}}}')), /dangerous key/);
  assert.throws(() => createBackupEnvelope(fixture(), { createdAt: 'yesterday' }), /timestamp/);
  assert.throws(() => createBackupEnvelope({ text: 'x'.repeat(5 * 1024 * 1024 + 1) }), /5 MiB/);
});

test('restore preparation is preview-only and detects stale live data', () => {
  const current = fixture();
  const envelope = createBackupEnvelope(fixture(), { createdAt: '2026-12-11T09:00:00.000Z' });
  const fingerprint = fingerprintDatabase(current);
  const plan = prepareRestore(envelope, current, fingerprint);
  assert.equal(plan.ready, true);
  assert.equal(plan.requires_confirmation, true);
  assert.equal(plan.writes_performed, 0);
  assert.equal(plan.candidate_database.records[0].content, 'private study note');
  assert.equal(prepareRestore(envelope, current, '0'.repeat(64)).status, 'current_database_changed');
  assert.equal(prepareRestore(envelope, current).status, 'expected_fingerprint_required');
  assert.equal(JSON.stringify(current), JSON.stringify(fixture()));
});

test('canonical fingerprint ignores object key order but includes all database values', () => {
  assert.equal(fingerprintDatabase({ a: 1, b: 2 }), fingerprintDatabase({ b: 2, a: 1 }));
  assert.notEqual(fingerprintDatabase({ a: 1 }), fingerprintDatabase({ a: 2 }));
});

 
test('deep-freezes backup payloads and rejects non-object payload roots', () => {
  const envelope = createBackupEnvelope(fixture(), { createdAt: '2026-12-12T09:00:00.000Z' });
  assert.equal(Object.isFrozen(envelope.payload), true);
  assert.equal(Object.isFrozen(envelope.payload.records), true);
  assert.equal(Object.isFrozen(envelope.payload.records[0]), true);
  assert.equal(Object.isFrozen(validateBackupEnvelope(envelope).payload), true);
  const arrayPayload = { ...envelope, payload: [], payload_bytes: 2, sha256: require('node:crypto').createHash('sha256').update('[]').digest('hex') };
  assert.equal(validateBackupEnvelope(arrayPayload).reason, 'invalid_payload_root');
});
