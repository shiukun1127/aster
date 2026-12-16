'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createReviewRecord,
  decideReviewRecord,
  hasExactApproval
} = require('../src/ai-image-studio/review-workflow.js');

const checksum = 'a'.repeat(64);
const base = {
  assetId: 'lilia.profile.hero',
  category: 'character-profile',
  intendedSurface: 'profile',
  filename: 'lilia-profile.png',
  sha256: checksum,
  source: 'User-provided approved source attachment #10',
  byteLength: 1024,
  width: 1024,
  height: 1400,
  qa: { transparentPixels: 100, transparentRatio: 0.1, safeMargins: true, findings: [] },
  createdAt: '2026-12-16T00:00:00.000Z'
};

test('creates a qa-pending record with provenance and exact checksum', () => {
  const result = createReviewRecord(base);
  assert.equal(result.valid, true);
  assert.equal(result.record.status, 'qa-pending');
  assert.equal(result.record.sha256, checksum);
  assert.equal(result.record.approvalChecksum, null);
});

test('rejects invalid IDs, category, target surface, provenance and checksum', () => {
  const result = createReviewRecord({ ...base, assetId: '../unsafe', category: 'unknown', intendedSurface: 'unknown', source: '', sha256: 'bad' });
  assert.equal(result.valid, false);
  assert.ok(result.errors.includes('asset_id_invalid'));
  assert.ok(result.errors.includes('category_invalid'));
  assert.ok(result.errors.includes('surface_invalid'));
  assert.ok(result.errors.includes('source_invalid'));
  assert.ok(result.errors.includes('checksum_invalid'));
});

test('approval is bound to the exact candidate checksum', () => {
  const pending = createReviewRecord(base).record;
  const mismatch = decideReviewRecord(pending, 'approved', 'b'.repeat(64), '2026-12-16T01:00:00.000Z');
  assert.equal(mismatch.valid, false);
  assert.equal(mismatch.error, 'review_checksum_mismatch');
  const approved = decideReviewRecord(pending, 'approved', checksum, '2026-12-16T01:00:00.000Z');
  assert.equal(approved.valid, true);
  assert.equal(hasExactApproval(approved.record, checksum), true);
  assert.equal(hasExactApproval(approved.record, 'b'.repeat(64)), false);
});

test('blocking QA errors prevent approval while warnings remain reviewable', () => {
  const blocked = createReviewRecord({
    ...base,
    qa: { ...base.qa, findings: [{ code: 'transparency_not_found', severity: 'error' }] }
  }).record;
  const result = decideReviewRecord(blocked, 'approved', checksum, '2026-12-16T01:00:00.000Z');
  assert.equal(result.valid, false);
  assert.equal(result.error, 'review_qa_blocking_error');
  const warning = createReviewRecord({
    ...base,
    qa: { ...base.qa, findings: [{ code: 'safe_margin_below_target', severity: 'warning' }] }
  }).record;
  assert.equal(decideReviewRecord(warning, 'approved', checksum, '2026-12-16T01:00:00.000Z').valid, true);
});

test('rejection cannot be mistaken for approval and terminal decisions cannot be rewritten', () => {
  const pending = createReviewRecord(base).record;
  const rejected = decideReviewRecord(pending, 'rejected', checksum, '2026-12-16T01:00:00.000Z');
  assert.equal(rejected.valid, true);
  assert.equal(rejected.record.status, 'rejected');
  assert.equal(rejected.record.approvalChecksum, null);
  assert.equal(hasExactApproval(rejected.record, checksum), false);
  assert.equal(decideReviewRecord(rejected.record, 'approved', checksum).error, 'review_transition_invalid');
});

test('invalid decisions and malformed records are rejected', () => {
  assert.equal(decideReviewRecord({}, 'approved', checksum).valid, false);
  const pending = createReviewRecord(base).record;
  assert.equal(decideReviewRecord(pending, 'staged', checksum).valid, false);
});
