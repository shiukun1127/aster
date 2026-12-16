'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateImageJob, JOB_STATUSES } = require('../src/ai-image-studio/job-contract.cjs');

function validJob(overrides = {}) {
  return {
    schemaVersion: 1,
    jobId: 'job-20261216-001',
    assetId: 'character.kael.profile.hero_v1',
    category: 'character-profile',
    intendedSurface: 'profile',
    prompt: 'Create a reviewed candidate using the approved character reference.',
    references: [{ referenceId: 'source.kael.official_v1', role: 'identity-anchor' }],
    status: 'draft',
    createdAt: '2026-12-16T00:00:00.000Z',
    updatedAt: '2026-12-16T00:00:00.000Z',
    ...overrides
  };
}

test('accepts a bounded local-first draft', () => {
  assert.deepEqual(validateImageJob(validJob()), { valid: true, errors: [] });
});

test('keeps the lifecycle local and excludes provider execution states', () => {
  assert.deepEqual(JOB_STATUSES, ['draft', 'imported', 'qa-pending', 'approved', 'rejected', 'staged', 'pr-open']);
  for (const status of ['awaiting-consent', 'queued', 'generating']) {
    assert.equal(validateImageJob(validJob({ status })).valid, false);
  }
});

test('rejects non-object jobs and arrays', () => {
  assert.equal(validateImageJob(null).valid, false);
  assert.equal(validateImageJob([]).valid, false);
});

test('rejects unknown fields to prevent unreviewed payload expansion', () => {
  const result = validateImageJob(validJob({ arbitraryPath: '../../assets/overwrite.png' }));
  assert.equal(result.valid, false);
  assert.match(result.errors.join(' '), /unknown job fields/);
});

test('rejects provider-related fields so this contract cannot initiate paid processing', () => {
  assert.equal(validateImageJob(validJob({ providerMode: 'external' })).valid, false);
  assert.equal(validateImageJob(validJob({ externalProcessingConsent: { granted: true } })).valid, false);
});

test('rejects paths and URLs where stable asset IDs are required', () => {
  assert.equal(validateImageJob(validJob({ assetId: '../assets/replace.png' })).valid, false);
  assert.equal(validateImageJob(validJob({ assetId: 'https://example.invalid/image.png' })).valid, false);
});

test('rejects unapproved categories and target surfaces', () => {
  assert.equal(validateImageJob(validJob({ category: 'executable-code' })).valid, false);
  assert.equal(validateImageJob(validJob({ intendedSurface: 'filesystem' })).valid, false);
});

test('bounds prompt length and reference count', () => {
  assert.equal(validateImageJob(validJob({ prompt: 'x'.repeat(4001) })).valid, false);
  assert.equal(validateImageJob(validJob({ references: Array.from({ length: 5 }, (_, i) => ({ referenceId: 'ref.' + i, role: 'identity-anchor' })) })).valid, false);
});

test('rejects timestamps that move backwards', () => {
  const result = validateImageJob(validJob({ updatedAt: '2026-12-15T00:00:00.000Z' }));
  assert.equal(result.valid, false);
  assert.match(result.errors.join(' '), /must not precede/);
});

test('does not mutate the submitted job', () => {
  const job = validJob();
  const before = JSON.stringify(job);
  validateImageJob(job);
  assert.equal(JSON.stringify(job), before);
});
