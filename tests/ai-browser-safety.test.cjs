'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createBackupEnvelope, parseBackup, fingerprint, auditStudyDatabase, assertSafeJson
} = require('../src/ai/browser-safety.js');

function fixture() {
  return { records: [{ id: 'r1', date: '2026-12-12', subject: '英語', minutes: 60, content: 'private note' }], reports: [], bosses: [], claimed: {} };
}

test('browser backup envelope round-trips with a Web Crypto SHA-256 checksum', async () => {
  const envelope = await createBackupEnvelope(fixture(), { createdAt: '2026-12-12T09:00:00.000Z' });
  const result = await parseBackup(JSON.stringify(envelope));
  assert.equal(result.valid, true);
  assert.deepEqual(result.payload, fixture());
  assert.equal(result.checksum, envelope.sha256);
  assert.equal(Object.isFrozen(result.payload.records[0]), true);
});

test('browser parser rejects corruption, unsupported versions, and oversized payloads', async () => {
  const envelope = await createBackupEnvelope(fixture(), { createdAt: '2026-12-12T09:00:00.000Z' });
  const changed = JSON.parse(JSON.stringify(envelope));
  changed.payload.records[0].minutes = 10;
  assert.equal((await parseBackup(JSON.stringify(changed))).reason, 'checksum_mismatch');
  changed.version = 9;
  assert.equal((await parseBackup(JSON.stringify(changed))).reason, 'unsupported_backup_version');
  assert.equal((await parseBackup('x'.repeat(5 * 1024 * 1024 + 70000))).reason, 'backup_too_large');
  assert.equal((await parseBackup('{broken')).reason, 'invalid_json');
});

test('fingerprint is canonical and sensitive to every value', async () => {
  assert.equal(await fingerprint({ a: 1, b: 2 }), await fingerprint({ b: 2, a: 1 }));
  assert.notEqual(await fingerprint({ a: 1 }), await fingerprint({ a: 2 }));
});

test('browser audit is read-only and findings never contain user text', () => {
  const db = fixture();
  db.records.push({ id: 'r1', date: 'bad', subject: 'secret', minutes: 0, content: 'private title' });
  const before = JSON.stringify(db);
  const report = auditStudyDatabase(db);
  assert.equal(report.read_only, true);
  assert.ok(report.counts.errors >= 4);
  assert.equal(JSON.stringify(report).includes('private title'), false);
  assert.equal(JSON.stringify(db), before);
});

test('rejects dangerous keys and structural abuse in legacy JSON', () => {
  assert.throws(() => assertSafeJson(JSON.parse('{"records":[],"constructor":{"prototype":{}}}')), /dangerous/);
  assert.throws(() => assertSafeJson({ value: Number.NaN }), /non-finite/);
});
