'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { auditStudyDatabase } = require('../src/ai/data-integrity.cjs');

function db(records = []) {
  return { records, reports: [], bosses: [], studyTasks: [], claimed: {} };
}

test('reports a clean dataset without mutating source data', () => {
  const input = db([
    { id: 'r1', date: '2026-12-12', subject: '英語', content: 'private title', minutes: 60 },
    { id: 'r2', date: '2026-12-11', subject: '日本史', content: 'private note', minutes: 45, difficulty: 'hard' }
  ]);
  const before = JSON.stringify(input);
  const result = auditStudyDatabase(input);
  assert.deepEqual(result.counts, { errors: 0, warnings: 0, info: 0 });
  assert.equal(result.collections.records.valid, 2);
  assert.equal(result.read_only, true);
  assert.equal(result.safe_to_repair_automatically, false);
  assert.equal(JSON.stringify(input), before);
  assert.equal(Object.isFrozen(result), true);
});

test('detects invalid fields and duplicate identifiers without exposing record content', () => {
  const result = auditStudyDatabase(db([
    { id: 'same', date: '2026-02-30', subject: '英語', content: 'secret text', minutes: 30 },
    { id: 'same', date: '2026-12-12', subject: '物理', content: 'another secret', minutes: 0 }
  ]));
  const codes = result.findings.map(item => item.code);
  assert.ok(codes.includes('invalid_record_date'));
  assert.ok(codes.includes('duplicate_record_id'));
  assert.ok(codes.includes('unknown_subject'));
  assert.ok(codes.includes('invalid_record_minutes'));
  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes('secret text'), false);
  assert.equal(serialized.includes('another secret'), false);
});

test('flags possible duplicates and unusual durations as warnings, not automatic deletion', () => {
  const result = auditStudyDatabase(db([
    { id: 'a', date: '2026-12-12', subject: '数学', minutes: 650 },
    { id: 'b', date: '2026-12-12', subject: '数学', minutes: 650 }
  ]));
  assert.ok(result.findings.some(item => item.code === 'unusually_long_record' && item.severity === 'warnings'));
  assert.ok(result.findings.some(item => item.code === 'possible_duplicate_record' && item.severity === 'warnings'));
  assert.equal(result.safe_to_repair_automatically, false);
});

test('bounds findings and rejects oversized collections', () => {
  const many = db(Array.from({ length: 8 }, (_, index) => ({
    id: 'bad' + index, date: 'bad', subject: 'unknown', minutes: -1
  })));
  const limited = auditStudyDatabase(many, { maxFindings: 3 });
  assert.equal(limited.findings.length, 3);
  assert.equal(limited.truncated, true);
  const oversized = auditStudyDatabase(db(new Array(20001).fill(null)));
  assert.ok(oversized.findings.some(item => item.code === 'collection_limit_exceeded'));
});

test('handles malformed database roots and dangerous keys safely', () => {
  assert.ok(auditStudyDatabase(null).findings.some(item => item.code === 'invalid_database_object'));
  const poisoned = JSON.parse('{"records":[],"__proto__":{"polluted":true}}');
  assert.ok(auditStudyDatabase(poisoned).findings.some(item => item.code === 'invalid_database_object'));
  assert.throws(() => auditStudyDatabase(db(), { maxFindings: 0 }), /maxFindings/);
});

test('marks missing IDs as informational because legacy rows may omit them', () => {
  const result = auditStudyDatabase(db([
    { date: '2026-12-12', subject: '国語', minutes: 25 }
  ]));
  assert.equal(result.counts.errors, 0);
  assert.ok(result.findings.some(item => item.code === 'record_id_missing' && item.severity === 'info'));
});
