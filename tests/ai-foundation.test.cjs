const test = require('node:test');
const assert = require('node:assert/strict');
const { validateRequest, validateResponse } = require('../src/ai/contract.cjs');
const { evaluateProposal, getPolicy } = require('../src/ai/policy.cjs');
const { getAgent, listAgents } = require('../src/ai/agents.cjs');

const request = {
  schema_version: 1, request_id: 'req_001', agent: 'ANALYST',
  task: 'study.analyze', context: { totals: { minutes: 120 } },
  constraints: { read_only: true }, created_at: '2026-12-12T07:00:00.000Z'
};
const response = {
  schema_version: 1, request_id: 'req_001', status: 'ok',
  summary: '学習時間の集計を確認しました。',
  findings: [{ claim: '英語の学習時間が増加しています。', evidence: ['今週: 240分', '先週: 180分'], confidence: 0.92 }],
  proposals: [{ proposal_id: 'p_001', action_type: 'plan.draft', description: '英語の復習枠を含む案を作成する。', requires_confirmation: true }],
  uncertainties: []
};

test('valid request envelope passes and unknown fields are rejected', () => {
  assert.equal(validateRequest(request).valid, true);
  assert.equal(validateRequest({ ...request, api_key: 'never-allow' }).valid, false);
  assert.equal(validateRequest({ ...request, agent: 'ROOT' }).valid, false);
  assert.equal(validateRequest({ ...request, created_at: 'not-a-date' }).valid, false);
});

test('valid response passes and request identity must match', () => {
  assert.equal(validateResponse(response, 'req_001').valid, true);
  assert.equal(validateResponse(response, 'different').valid, false);
});

test('response rejects executable or unexpected model output shapes', () => {
  assert.equal(validateResponse({ ...response, javascript: 'alert(1)' }, 'req_001').valid, false);
  assert.equal(validateResponse({ ...response, proposals: [{ ...response.proposals[0], requires_confirmation: false }] }, 'req_001').valid, false);
  assert.equal(validateResponse({ ...response, findings: [{ claim: 'x', evidence: [], confidence: 4 }] }, 'req_001').valid, false);
  assert.equal(validateResponse({ ...response, proposals: [{ ...response.proposals[0], action_type: 'database.delete_all' }] }, 'req_001').valid, false);
});

test('mutating proposals cannot pass without matching explicit user approval', () => {
  const proposal = { proposal_id: 'p_2', action_type: 'quest.create', requires_confirmation: true };
  assert.equal(evaluateProposal(proposal).allowed, false);
  assert.equal(evaluateProposal(proposal, { approved: true, proposal_id: 'wrong', action_type: 'quest.create' }).allowed, false);
  assert.equal(evaluateProposal(proposal, { approved: true, proposal_id: 'p_2', action_type: 'quest.create' }).allowed, true);
});

test('unknown actions are denied and read-only content proposals remain non-mutating', () => {
  assert.equal(evaluateProposal({ action_type: 'db.drop', requires_confirmation: true }).allowed, false);
  assert.equal(evaluateProposal({ action_type: 'tutor.content', requires_confirmation: true }).allowed, true);
  assert.equal(getPolicy()['plan.update'], 'user_confirmation');
});

test('five logical agents are registered with bounded tasks and access levels', () => {
  assert.equal(listAgents().length, 5);
  assert.equal(getAgent('ANALYST').access, 'read_only');
  assert.equal(getAgent('PLANNER').access, 'proposal_only');
  assert.equal(getAgent('UNKNOWN'), null);
});

test('response rejects oversized, deeply nested, and prototype-sensitive payloads', () => {
  const tooDeep = { a: { b: { c: { d: { e: { f: { g: 'no' } } } } } } };
  const prototypeKey = JSON.parse('{"__proto__":{"polluted":true}}');
  assert.equal(validateResponse({ ...response, proposals: [{ ...response.proposals[0], payload: tooDeep }] }, 'req_001').valid, false);
  assert.equal(validateResponse({ ...response, proposals: [{ ...response.proposals[0], payload: prototypeKey }] }, 'req_001').valid, false);
  assert.equal(validateResponse({ ...response, proposals: [{ ...response.proposals[0], payload: { note: 'x'.repeat(2001) } }] }, 'req_001').valid, false);
});

const { runAgent } = require('../src/ai/runner.cjs');

test('agent runner validates tasks and provider responses before returning results', async () => {
  const adapters = {
    ANALYST: async input => ({ ...response, request_id: input.request_id })
  };
  const result = await runAgent(request, adapters);
  assert.equal(result.ok, true);
  assert.equal(result.response.request_id, request.request_id);
});

test('agent runner blocks unregistered tasks and mismatched provider responses', async () => {
  const wrongTask = await runAgent({ ...request, task: 'database.erase' }, { ANALYST: async () => response });
  assert.equal(wrongTask.ok, false);
  assert.equal(wrongTask.stage, 'task_authorization');

  const mismatch = await runAgent(request, { ANALYST: async () => ({ ...response, request_id: 'other_request' }) });
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.stage, 'response_validation');
});

test('agent runner returns safe errors when no provider adapter is configured', async () => {
  const result = await runAgent(request, {});
  assert.equal(result.ok, false);
  assert.equal(result.stage, 'adapter_resolution');
});

const { analyzeStudyRecords } = require('../src/ai/analyst.cjs');

test('read-only analyst summarizes seven-day study totals by subject', () => {
  const result = analyzeStudyRecords([
    { id: 'a1', date: '2026-12-12', subject: '英語', minutes: 60, content: 'not forwarded' },
    { id: 'a2', date: '2026-12-11', subject: '数学', minutes: 45 },
    { id: 'a3', date: '2026-12-05', subject: '英語', minutes: 90 }
  ], { endDate: '2026-12-12' });
  assert.equal(result.metrics.total_minutes, 105);
  assert.equal(result.metrics.previous_total_minutes, 90);
  assert.equal(result.metrics.active_days, 2);
  assert.equal(result.metrics.subject_minutes['英語'], 60);
  assert.equal(result.metrics.subject_minutes['数学'], 45);
  assert.equal(result.findings.length, 3);
  assert.equal(JSON.stringify(result).includes('not forwarded'), false);
});

test('read-only analyst ignores malformed or unsupported records', () => {
  const result = analyzeStudyRecords([
    { date: '2026-12-12', subject: '英語', minutes: 30 },
    { date: '2026-02-30', subject: '英語', minutes: 500 },
    { date: '2026-12-12', subject: '未知科目', minutes: 20 },
    { date: '2026-12-12', subject: '数学', minutes: 2000 }
  ], { endDate: '2026-12-12' });
  assert.equal(result.metrics.total_minutes, 30);
  assert.equal(result.metrics.valid_record_count, 1);
  assert.throws(() => analyzeStudyRecords([], { endDate: '2026-02-30' }));
});

test('read-only analyst handles a week with no study records', () => {
  const result = analyzeStudyRecords([], { endDate: '2026-12-12' });
  assert.equal(result.metrics.total_minutes, 0);
  assert.equal(result.metrics.active_days, 0);
  assert.match(result.findings[0].claim, /記録がありません/);
});

test('ANALYST adapter runs through the shared validator without exposing raw study notes', async () => {
  const { createAnalystAdapter } = require('../src/ai/analyst.cjs');
  const adapter = createAnalystAdapter(async () => [
    { id: 'safe1', date: '2026-12-12', subject: '英語', minutes: 80, content: 'private note must not leak' }
  ]);
  const analystRequest = {
    ...request,
    context: { endDate: '2026-12-12' }
  };
  const result = await runAgent(analystRequest, { ANALYST: adapter });
  assert.equal(result.ok, true);
  assert.equal(result.response.findings.length, 2);
  assert.equal(JSON.stringify(result.response).includes('private note'), false);
});
