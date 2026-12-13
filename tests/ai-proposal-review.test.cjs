'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createProposalReview, recordProposalDecision } = require('../src/ai/proposal-review.cjs');

const response = {
  schema_version: 1,
  request_id: 'req_approval_01',
  status: 'ok',
  summary: '復習計画の案を作成しました。',
  findings: [],
  proposals: [{
    proposal_id: 'proposal_01',
    action_type: 'plan.update',
    description: '復習枠を追加する案。',
    payload: { subject: '英語', minutes: 30 },
    requires_confirmation: true
  }],
  uncertainties: []
};

test('creates an immutable preview without applying or mutating the proposal', () => {
  const before = JSON.stringify(response);
  const review = createProposalReview(response, 'req_approval_01', 'proposal_01');
  assert.equal(review.status, 'pending_confirmation');
  assert.equal(review.policy_mode, 'user_confirmation');
  assert.equal(review.application_performed, undefined);
  assert.equal(Object.isFrozen(review), true);
  assert.equal(Object.isFrozen(review.payload), true);
  assert.equal(JSON.stringify(response), before);
});

test('rejects malformed, mismatched, or missing proposals before preview', () => {
  assert.throws(() => createProposalReview(response, 'wrong_request', 'proposal_01'), /invalid/);
  assert.throws(() => createProposalReview(response, 'req_approval_01', 'missing'), /not found/);
  assert.throws(() => createProposalReview({ ...response, proposals: [{ ...response.proposals[0], requires_confirmation: false }] }, 'req_approval_01', 'proposal_01'), /invalid/);
});

test('records explicit approval only when IDs and action type match; never applies it', () => {
  const review = createProposalReview(response, 'req_approval_01', 'proposal_01');
  assert.throws(() => recordProposalDecision(review, { approved: true }), /explicitly match/);
  assert.throws(() => recordProposalDecision(review, {
    approved: true, proposal_id: 'other', action_type: 'plan.update', decided_at: '2026-12-13T05:00:00.000Z'
  }), /explicitly match/);
  const result = recordProposalDecision(review, {
    approved: true, proposal_id: 'proposal_01', action_type: 'plan.update', decided_at: '2026-12-13T05:00:00.000Z'
  });
  assert.equal(result.status, 'approved');
  assert.equal(result.application_performed, false);
  assert.equal(Object.isFrozen(result), true);
});

test('records rejection and rejects attempts to reuse a completed review', () => {
  const review = createProposalReview(response, 'req_approval_01', 'proposal_01');
  const result = recordProposalDecision(review, {
    approved: false, proposal_id: 'proposal_01', action_type: 'plan.update', decided_at: '2026-12-13T05:00:00.000Z'
  });
  assert.equal(result.status, 'rejected');
  assert.throws(() => recordProposalDecision({ ...review, status: 'approved' }, {
    approved: true, proposal_id: 'proposal_01', action_type: 'plan.update', decided_at: '2026-12-13T05:00:00.000Z'
  }), /pending proposal review/);
});

test('does not accept unexpected decision fields or invalid timestamps', () => {
  const review = createProposalReview(response, 'req_approval_01', 'proposal_01');
  assert.throws(() => recordProposalDecision(review, {
    approved: true, proposal_id: 'proposal_01', action_type: 'plan.update',
    decided_at: '2026-12-13T05:00:00.000Z', apply_now: true
  }), /explicitly match/);
  assert.throws(() => recordProposalDecision(review, {
    approved: true, proposal_id: 'proposal_01', action_type: 'plan.update', decided_at: 'not-a-date'
  }), /explicitly match/);
});
