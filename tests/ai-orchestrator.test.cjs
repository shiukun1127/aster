'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { runStudyToPlanWorkflow } = require('../src/ai/orchestrator.cjs');

const createdAt = '2026-12-12T08:00:00.000Z';
const input = {
  request_id: 'workflow_01',
  created_at: createdAt,
  analysis_context: { endDate: '2026-12-12' },
  planning_context: {
    startDate: '2026-12-14',
    availableMinutes: [120, 120, 120, 120, 120, 120, 120],
    targetWeeklyMinutes: 600,
    priorities: { 数学: 5, 英語: 3 }
  }
};

function response(requestId, summary, proposals = []) {
  return {
    schema_version: 1,
    request_id: requestId,
    status: 'ok',
    summary,
    findings: [],
    proposals,
    uncertainties: []
  };
}

test('study-to-plan workflow runs ANALYST before PLANNER and returns a review-only proposal', async () => {
  const calls = [];
  const adapters = {
    ANALYST: async request => {
      calls.push(request.agent);
      return {
        ...response(request.request_id, '直近7日間の学習状況を集計しました。'),
        findings: [{
          claim: '数学の学習時間が最も多い。',
          evidence: ['数学: 240分'],
          confidence: 1
        }]
      };
    },
    PLANNER: async request => {
      calls.push(request.agent);
      assert.equal(request.context.analysis_reference.request_id, 'workflow_01_analysis');
      assert.equal(request.context.analysis_reference.findings[0].claim, '数学の学習時間が最も多い。');
      assert.equal(request.constraints.analysis_is_advisory, true);
      assert.equal(request.constraints.user_confirmation_required, true);
      return response(request.request_id, '7日間の計画案を作成しました。', [{
        proposal_id: 'plan_workflow_01_plan',
        action_type: 'plan.draft',
        description: '7日間の学習計画案を確認する。',
        payload: { allocated_minutes: 600 },
        requires_confirmation: true
      }]);
    }
  };

  const result = await runStudyToPlanWorkflow(input, adapters);
  assert.equal(result.ok, true);
  assert.deepEqual(calls, ['ANALYST', 'PLANNER']);
  assert.equal(result.workflow, 'study_to_plan');
  assert.equal(result.steps.length, 2);
  assert.equal(result.requires_user_review, true);
  assert.equal(result.applied_changes, 0);
});

test('study-to-plan workflow stops before PLANNER when ANALYST fails validation', async () => {
  let plannerCalled = false;
  const result = await runStudyToPlanWorkflow(input, {
    ANALYST: async request => response('wrong_request_id', 'bad result'),
    PLANNER: async () => { plannerCalled = true; return response('unused', 'unused'); }
  });
  assert.equal(result.ok, false);
  assert.equal(result.stage, 'analysis');
  assert.equal(plannerCalled, false);
});

test('study-to-plan workflow rejects invalid identifiers and oversized contexts before providers', async () => {
  let called = false;
  const adapters = {
    ANALYST: async () => { called = true; return response('x', 'x'); },
    PLANNER: async () => response('x', 'x')
  };
  const invalidId = await runStudyToPlanWorkflow({ ...input, request_id: 'bad id' }, adapters);
  assert.equal(invalidId.ok, false);
  assert.equal(invalidId.stage, 'workflow_input');
  assert.equal(called, false);

  const oversized = await runStudyToPlanWorkflow({
    ...input,
    analysis_context: { endDate: '2026-12-12', note: 'x'.repeat(2001) }
  }, adapters);
  assert.equal(oversized.ok, false);
  assert.equal(oversized.stage, 'analysis_request_validation');
  assert.equal(called, false);
});

test('study-to-plan workflow never proceeds when PLANNER fails', async () => {
  const result = await runStudyToPlanWorkflow(input, {
    ANALYST: async request => response(request.request_id, 'analysis ok'),
    PLANNER: async () => { throw new Error('provider secret must not leak'); }
  });
  assert.equal(result.ok, false);
  assert.equal(result.stage, 'planning');
  assert.equal(JSON.stringify(result).includes('provider secret'), false);
});
