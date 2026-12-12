'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createProposalLifecycle } = require('../src/ai/proposal-lifecycle.cjs');

function makeProposal(id = 'proposal_001') {
  return {
    proposal_id: id,
    action_type: 'quest.create',
    description: 'Create a suggested quest',
    payload: { title: 'Review algebra' },
    requires_confirmation: true
  };
}

test('registers a minimal proposal record without storing payload or description', () => {
  const lifecycle = createProposalLifecycle({ now: () => Date.parse('2026-12-12T00:00:00.000Z') });
  const result = lifecycle.register(makeProposal());
  assert.equal(result.ok, true);
  assert.deepEqual(Object.keys(result.record).sort(), [
    'action_type', 'created_at', 'expires_at', 'proposal_id', 'status', 'updated_at'
  ]);
  assert.equal(result.record.status, 'proposed');
  assert.equal(Object.isFrozen(result.record), true);
  assert.equal(lifecycle.get('proposal_001').action_type, 'quest.create');
});

test('tracks acceptance, partial adoption, and completion as explicit user decisions', () => {
  let time = Date.parse('2026-12-12T00:00:00.000Z');
  const lifecycle = createProposalLifecycle({ now: () => time });
  lifecycle.register(makeProposal());
  assert.equal(lifecycle.transition('proposal_001', 'accepted').record.status, 'accepted');
  time += 1000;
  assert.equal(lifecycle.transition('proposal_001', 'partially_adopted').record.status, 'partially_adopted');
  assert.equal(lifecycle.transition('proposal_001', 'completed').record.status, 'completed');
  assert.equal(lifecycle.transition('proposal_001', 'accepted').status, 'invalid_transition');
  assert.deepEqual(lifecycle.snapshot().counts, {
    proposed: 0, accepted: 0, partially_adopted: 0, rejected: 0, expired: 0, completed: 1
  });
});

test('rejects duplicate IDs, unknown states, and invalid proposal payloads', () => {
  const lifecycle = createProposalLifecycle();
  assert.equal(lifecycle.register(makeProposal()).ok, true);
  assert.equal(lifecycle.register(makeProposal()).status, 'duplicate_proposal');
  assert.equal(lifecycle.transition('proposal_001', 'deleted').status, 'invalid_transition');
  assert.equal(lifecycle.register({ ...makeProposal('bad'), requires_confirmation: false }).status, 'confirmation_flag_required');
});

test('expires proposals without allowing them to be revived', () => {
  let time = Date.parse('2026-12-12T00:00:00.000Z');
  const lifecycle = createProposalLifecycle({ now: () => time });
  lifecycle.register(makeProposal());
  time += 31 * 24 * 60 * 60 * 1000;
  assert.equal(lifecycle.get('proposal_001').status, 'expired');
  assert.equal(lifecycle.transition('proposal_001', 'accepted').status, 'proposal_expired');
});

test('bounds retention and never evicts active proposals to make room', () => {
  const lifecycle = createProposalLifecycle({ maxRecords: 1 });
  lifecycle.register(makeProposal('first'));
  assert.equal(lifecycle.register(makeProposal('second')).status, 'capacity_reached');
  lifecycle.transition('first', 'rejected');
  assert.equal(lifecycle.register(makeProposal('second')).ok, true);
  assert.equal(lifecycle.get('first'), null);
});

test('validates expiry range and tracker configuration', () => {
  const lifecycle = createProposalLifecycle({ now: () => Date.parse('2026-12-12T00:00:00.000Z') });
  assert.equal(lifecycle.register(makeProposal(), '2026-12-11T00:00:00.000Z').status, 'invalid_expiry');
  assert.throws(() => createProposalLifecycle({ maxRecords: 0 }), /maxRecords/);
});
