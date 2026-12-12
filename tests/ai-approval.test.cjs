'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createApprovalExecutor } = require('../src/ai/approval.cjs');

function proposal(action = 'quest.create') {
  return {
    proposal_id: 'proposal_001',
    action_type: action,
    description: 'Create a suggested quest',
    payload: { title: 'Review algebra' },
    requires_confirmation: true
  };
}
function approval(p) {
  return { approved: true, proposal_id: p.proposal_id, action_type: p.action_type };
}

test('approval executor refuses missing or mismatched user approval', async () => {
  const executor = createApprovalExecutor({ handlers: { 'quest.create': async () => ({ id: 'q1' }) } });
  const p = proposal();
  assert.equal((await executor.apply(p, {})).status, 'user_approval_required');
  assert.equal((await executor.apply(p, { ...approval(p), proposal_id: 'other' })).status, 'user_approval_required');
  assert.deepEqual(executor.snapshot(), { pending: 0, applied: 0, failed: 0 });
});

test('approval executor applies a confirmed action once and blocks duplicate application', async () => {
  let calls = 0;
  const executor = createApprovalExecutor({
    handlers: { 'quest.create': async (p, meta) => { calls += 1; return { id: 'q1', title: p.payload.title, key: meta.idempotency_key }; } }
  });
  const p = proposal();
  const first = await executor.apply(p, approval(p));
  const second = await executor.apply(p, approval(p));
  assert.equal(first.status, 'applied');
  assert.equal(second.status, 'already_applied');
  assert.equal(calls, 1);
});

test('proposal-only actions cannot cross the mutation boundary', async () => {
  let calls = 0;
  const executor = createApprovalExecutor({ handlers: { 'plan.draft': async () => { calls += 1; } } });
  const p = proposal('plan.draft');
  assert.equal((await executor.apply(p, approval(p))).status, 'proposal_only_action');
  assert.equal(calls, 0);
});

test('approval executor does not pass mutable proposal data to handlers', async () => {
  let received;
  const executor = createApprovalExecutor({ handlers: { 'quest.create': async p => { received = p; return { ok: true }; } } });
  const p = proposal();
  await executor.apply(p, approval(p));
  assert.equal(Object.isFrozen(received), true);
  assert.equal(Object.isFrozen(received.payload), true);
  assert.equal(p.payload.title, 'Review algebra');
});

test('approval executor sanitizes handler errors and retries failed actions', async () => {
  let calls = 0;
  const executor = createApprovalExecutor({
    handlers: { 'quest.create': async () => { calls += 1; if (calls === 1) throw new Error('private database detail'); return { ok: true }; } }
  });
  const p = proposal();
  assert.equal((await executor.apply(p, approval(p))).status, 'action_failed');
  assert.equal((await executor.apply(p, approval(p))).status, 'applied');
  assert.equal(calls, 2);
});
