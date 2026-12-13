'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateRequest, validateResponse } = require('../src/ai/contract.cjs');
const { evaluateProposal, getPolicy } = require('../src/ai/policy.cjs');
const { getAgent, listAgents } = require('../src/ai/agents.cjs');

const request = {
  schema_version: 1,
  request_id: 'req_001',
  agent: 'ANALYST',
  task: 'study.analyze',
  context: { totals: { minutes: 120 } },
  constraints: { read_only: true },
  created_at: '2026-12-12T07:00:00.000Z'
};

const response = {
  schema_version: 1,
  request_id: 'req_001',
  status: 'ok',
  summary: '学習時間の集計を確認しました。',
  findings: [{ claim: '英語の学習時間が増加しています。', evidence: ['今週: 240分'], confidence: 0.92 }],
  proposals: [{ proposal_id: 'p_001', action_type: 'plan.draft', description: '復習枠を含む案を作成する。', requires_confirmation: true }],
  uncertainties: []
};

test('five task agents expose stable, bounded task allowlists', () => {
  assert.equal(listAgents().length, 5);
  assert.equal(getAgent('ANALYST').access, 'read_only');
  assert.equal(getAgent('PLANNER').access, 'proposal_only');
  assert.equal(getAgent('UNKNOWN'), null);
  for (const agent of listAgents()) {
    assert.ok(agent.tasks.length > 0);
    assert.ok(agent.tasks.every(task => /^[a-z][a-z0-9_.-]*$/.test(task)));
  }
});

test('request contract accepts registered tasks and rejects cross-agent task confusion', () => {
  assert.equal(validateRequest(request).valid, true);
  assert.equal(validateRequest({ ...request, agent: 'TUTOR', task: 'study.analyze' }).valid, false);
  assert.equal(validateRequest({ ...request, agent: 'ROOT' }).valid, false);
  assert.equal(validateRequest({ ...request, task: 'database.erase' }).valid, false);
  assert.equal(validateRequest({ ...request, api_key: 'never-allow' }).valid, false);
});

test('request contract rejects oversized, deep, and prototype-sensitive context', () => {
  assert.equal(validateRequest({ ...request, context: { note: 'x'.repeat(2001) } }).valid, false);
  assert.equal(validateRequest({ ...request, context: { a: { b: { c: { d: { e: { f: { g: true } } } } } } } }).valid, false);
  assert.equal(validateRequest({ ...request, constraints: JSON.parse('{"constructor":{"prototype":{"polluted":true}}}') }).valid, false);
  assert.equal(validateRequest({ ...request, created_at: 'not-a-date' }).valid, false);
});

test('response contract requires a matching request ID and confirmation on every proposal', () => {
  assert.equal(validateResponse(response, 'req_001').valid, true);
  assert.equal(validateResponse(response, 'different').valid, false);
  assert.equal(validateResponse({ ...response, javascript: 'alert(1)' }, 'req_001').valid, false);
  assert.equal(validateResponse({ ...response, proposals: [{ ...response.proposals[0], requires_confirmation: false }] }, 'req_001').valid, false);
  assert.equal(validateResponse({ ...response, findings: [{ claim: 'x', evidence: [], confidence: 4 }] }, 'req_001').valid, false);
  assert.equal(validateResponse({ ...response, proposals: [{ ...response.proposals[0], action_type: 'database.delete_all' }] }, 'req_001').valid, false);
});

test('response contract rejects duplicate proposal identifiers', () => {
  const duplicate = { ...response.proposals[0], action_type: 'quest.create' };
  assert.equal(validateResponse({ ...response, proposals: [response.proposals[0], duplicate] }, 'req_001').valid, false);
});

test('response contract rejects oversized and prototype-sensitive proposal payloads', () => {
  const tooDeep = { a: { b: { c: { d: { e: { f: { g: 'no' } } } } } } };
  const prototypeKey = JSON.parse('{"__proto__":{"polluted":true}}');
  assert.equal(validateResponse({ ...response, proposals: [{ ...response.proposals[0], payload: tooDeep }] }, 'req_001').valid, false);
  assert.equal(validateResponse({ ...response, proposals: [{ ...response.proposals[0], payload: prototypeKey }] }, 'req_001').valid, false);
  assert.equal(validateResponse({ ...response, proposals: [{ ...response.proposals[0], payload: { note: 'x'.repeat(2001) } }] }, 'req_001').valid, false);
});

test('mutating proposals require matching explicit user approval', () => {
  const proposal = { proposal_id: 'p_2', action_type: 'quest.create', requires_confirmation: true };
  assert.equal(evaluateProposal(proposal).allowed, false);
  assert.equal(evaluateProposal(proposal, { approved: true, proposal_id: 'wrong', action_type: 'quest.create' }).allowed, false);
  assert.equal(evaluateProposal(proposal, { approved: true, proposal_id: 'p_2', action_type: 'quest.create' }).allowed, true);
});

test('unknown actions are denied and content proposals remain proposal-only', () => {
  assert.equal(evaluateProposal({ action_type: 'db.drop', requires_confirmation: true }).allowed, false);
  assert.equal(evaluateProposal({ action_type: 'tutor.content', requires_confirmation: true }).allowed, true);
  assert.equal(getPolicy()['plan.update'], 'user_confirmation');
});
