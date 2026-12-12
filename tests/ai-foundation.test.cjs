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

const { analyzeStudyRecords, SUBJECTS } = require('../src/ai/analyst.cjs');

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

const { draftStudyPlan, createPlannerAdapter } = require('../src/ai/planner.cjs');

test('planner creates a seven-day plan within daily availability and workload caps', () => {
  const plan = draftStudyPlan({
    startDate: '2026-12-14',
    availableMinutes: [120, 90, 180, 0, 120, 60, 180],
    targetWeeklyMinutes: 900,
    priorities: { 数学: 5, 英語: 4, 国語: 2 }
  });
  assert.equal(plan.days.length, 7);
  assert.equal(plan.allocated_minutes, plan.target_minutes);
  assert.ok(plan.allocated_minutes <= 900);
  for (const day of plan.days) {
    const total = day.tasks.reduce((sum, task) => sum + task.minutes, 0);
    assert.ok(total <= Math.min(day.available_minutes, 240));
    assert.ok(total % 15 === 0);
    for (const task of day.tasks) {
      assert.ok(SUBJECTS.includes(task.subject));
      assert.ok(task.minutes >= 15 && task.minutes <= 60);
      assert.ok(task.minutes % 15 === 0);
    }
  }
  assert.ok(plan.subject_minutes['数学'] >= plan.subject_minutes['国語']);
});

test('planner rejects invalid dates, availability, and empty capacity', () => {
  assert.throws(() => draftStudyPlan({ startDate: '2026-02-30', availableMinutes: [60,60,60,60,60,60,60] }));
  assert.throws(() => draftStudyPlan({ startDate: '2026-12-14', availableMinutes: [60,60] }));
  assert.throws(() => draftStudyPlan({ startDate: '2026-12-14', availableMinutes: [0,0,0,0,0,0,0] }));
  assert.throws(() => draftStudyPlan({ startDate: '2026-12-14', availableMinutes: [600,60,60,60,60,60,60] }));
});

test('planner adapter returns a validated confirmation-required proposal', async () => {
  const plannerRequest = {
    schema_version: 1,
    request_id: 'plan_req_01',
    agent: 'PLANNER',
    task: 'plan.draft',
    context: {
      startDate: '2026-12-14',
      availableMinutes: [120, 120, 120, 120, 120, 120, 120],
      targetWeeklyMinutes: 600,
      priorities: { 数学: 5, 英語: 3 }
    },
    constraints: { proposal_only: true },
    created_at: '2026-12-12T07:00:00.000Z'
  };
  const result = await runAgent(plannerRequest, { PLANNER: createPlannerAdapter() });
  assert.equal(result.ok, true);
  assert.equal(result.response.proposals[0].action_type, 'plan.draft');
  assert.equal(result.response.proposals[0].requires_confirmation, true);
  assert.equal(result.response.proposals[0].payload.allocated_minutes, 600);
});

test('request validation bounds context and constraints before agent execution', () => {
  const hugeContext = { ...request, context: { note: 'x'.repeat(2001) } };
  const unsafeConstraints = { ...request, constraints: JSON.parse('{"constructor":{"prototype":{"polluted":true}}}') };
  assert.equal(validateRequest(hugeContext).valid, false);
  assert.equal(validateRequest(unsafeConstraints).valid, false);
});

const { buildMemoryCandidate, createArchivistAdapter } = require('../src/ai/archivist.cjs');

test('ARCHIVIST creates an unapproved, evidence-linked memory candidate', () => {
  const candidate = buildMemoryCandidate({
    category: 'learning_strategy',
    content: '短い復習を複数回に分けると取り組みやすい。',
    evidenceRefs: ['record_01', 'record_02', 'record_01'],
    confidence: 0.82,
    createdAt: '2026-12-12T07:00:00.000Z',
    reviewAt: '2027-01-12T07:00:00.000Z'
  });
  assert.equal(candidate.user_approved, false);
  assert.deepEqual(candidate.evidence_refs, ['record_01', 'record_02']);
  assert.equal(candidate.confidence, 0.82);
});

test('ARCHIVIST rejects unsupported, ungrounded, or expired memory candidates', () => {
  const base = {
    category: 'study_pattern',
    content: '朝の時間帯に復習を進めやすい。',
    evidenceRefs: ['record_01'],
    confidence: 0.8,
    createdAt: '2026-12-12T07:00:00.000Z',
    reviewAt: '2027-01-12T07:00:00.000Z'
  };
  assert.throws(() => buildMemoryCandidate({ ...base, category: 'health_profile' }));
  assert.throws(() => buildMemoryCandidate({ ...base, evidenceRefs: [] }));
  assert.throws(() => buildMemoryCandidate({ ...base, evidenceRefs: ['bad id!'] }));
  assert.throws(() => buildMemoryCandidate({ ...base, confidence: 0.2 }));
  assert.throws(() => buildMemoryCandidate({ ...base, reviewAt: base.createdAt }));
});

test('ARCHIVIST adapter returns a validated confirmation-required memory proposal', async () => {
  const archivistRequest = {
    schema_version: 1,
    request_id: 'memory_req_01',
    agent: 'ARCHIVIST',
    task: 'memory.summarize',
    context: {
      category: 'study_pattern',
      content: '週の前半に数学を進めやすい。',
      evidenceRefs: ['record_01', 'record_02'],
      confidence: 0.75,
      createdAt: '2026-12-12T07:00:00.000Z',
      reviewAt: '2027-01-12T07:00:00.000Z'
    },
    constraints: { user_approval_required: true },
    created_at: '2026-12-12T07:00:00.000Z'
  };
  const result = await runAgent(archivistRequest, { ARCHIVIST: createArchivistAdapter() });
  assert.equal(result.ok, true);
  assert.equal(result.response.proposals[0].action_type, 'memory.candidate');
  assert.equal(result.response.proposals[0].payload.user_approved, false);
});


const { validateTutorDraft, createTutorAdapter } = require('../src/ai/tutor.cjs');

test('TUTOR accepts explanations and questions only when every claim cites supplied sources', () => {
  const draft = {
    topic: '律令国家の形成',
    explanation: '中央集権的な統治制度が整えられた。',
    evidenceRefs: ['textbook_p42', 'textbook_p43'],
    questions: [{
      prompt: '律令国家の統治制度を何と呼ぶか。',
      answer: '律令制',
      rationale: '法令に基づく国家統治の仕組みだから。',
      evidenceRefs: ['textbook_p42']
    }]
  };
  const result = validateTutorDraft(draft, ['textbook_p42', 'textbook_p43']);
  assert.equal(result.topic, draft.topic);
  assert.deepEqual(result.questions[0].evidence_refs, ['textbook_p42']);
  assert.throws(() => validateTutorDraft(draft, ['textbook_p42']));
  assert.throws(() => validateTutorDraft({ ...draft, questions: [{ ...draft.questions[0], evidenceRefs: ['invented_source'] }] }, ['textbook_p42', 'textbook_p43']));
});

test('TUTOR rejects incomplete, oversized, and ungrounded practice content', () => {
  const base = {
    topic: '古文助動詞',
    explanation: '意味と接続を整理する。',
    evidenceRefs: ['grammar_01'],
    questions: [{
      prompt: '「む」の代表的な意味を一つ答えよ。',
      answer: '推量',
      rationale: '文脈により意味を判定する。',
      evidenceRefs: ['grammar_01']
    }]
  };
  assert.throws(() => validateTutorDraft({ ...base, explanation: '' }, ['grammar_01']));
  assert.throws(() => validateTutorDraft({ ...base, questions: [{ ...base.questions[0], answer: '' }] }, ['grammar_01']));
  assert.throws(() => validateTutorDraft({ ...base, questions: Array(11).fill(base.questions[0]) }, ['grammar_01']));
  assert.throws(() => validateTutorDraft(base, []));
});

test('TUTOR adapter returns a validated confirmation-required content proposal', async () => {
  const tutorRequest = {
    schema_version: 1,
    request_id: 'tutor_req_01',
    agent: 'TUTOR',
    task: 'tutor.practice',
    context: {
      topic: '鎌倉幕府の成立',
      sourceRefs: ['history_p88'],
      sourceText: '源頼朝が守護・地頭を設置した。',
      difficulty: 'standard'
    },
    constraints: { source_grounded: true, proposal_only: true },
    created_at: '2026-12-12T07:00:00.000Z'
  };
  const provider = async input => ({
    topic: input.context.topic,
    explanation: '提示された史料情報に基づく説明。',
    evidenceRefs: input.sourceRefs,
    questions: [{
      prompt: '源頼朝が設置した役職を二つ答えよ。',
      answer: '守護・地頭',
      rationale: '提示された教材本文に記載されている。',
      evidenceRefs: input.sourceRefs
    }]
  });
  const result = await runAgent(tutorRequest, { TUTOR: createTutorAdapter(provider) });
  assert.equal(result.ok, true);
  assert.equal(result.response.proposals[0].action_type, 'tutor.content');
  assert.equal(result.response.proposals[0].requires_confirmation, true);
  assert.equal(result.response.proposals[0].payload.questions.length, 1);
});

test('TUTOR adapter blocks provider output that cites sources not supplied by ASTER', async () => {
  const tutorRequest = {
    schema_version: 1, request_id: 'tutor_req_02', agent: 'TUTOR', task: 'tutor.explain',
    context: { topic: '確認', sourceRefs: ['source_a'] },
    constraints: {}, created_at: '2026-12-12T07:00:00.000Z'
  };
  const result = await runAgent(tutorRequest, {
    TUTOR: createTutorAdapter(async () => ({
      topic: '確認', explanation: '説明', evidenceRefs: ['fabricated'],
      questions: []
    }))
  });
  assert.equal(result.ok, false);
  assert.equal(result.stage, 'provider');
});


const { buildQuestSuggestion, createGameMasterAdapter } = require('../src/ai/game-master.cjs');

test('GAME MASTER derives a bounded quest from verified subject aggregates', () => {
  const suggestion = buildQuestSuggestion({
    weekStart: '2026-12-07',
    weekEnd: '2026-12-13',
    weeklyTargetMinutes: 600,
    subjectMinutes: { 英語: 180, 数学: 240, 日本史: 120 }
  });
  assert.equal(suggestion.observed_minutes, 540);
  assert.equal(suggestion.quest.subject, '日本史');
  assert.equal(suggestion.quest.target_minutes, 60);
  assert.equal(suggestion.reward.currency, 0);
  assert.ok(suggestion.reward.xp <= 30);
});

test('GAME MASTER rejects malformed periods, targets, and impossible aggregates', () => {
  const base = {
    weekStart: '2026-12-07',
    weekEnd: '2026-12-13',
    weeklyTargetMinutes: 600,
    subjectMinutes: { 英語: 180 }
  };
  assert.throws(() => buildQuestSuggestion({ ...base, weekStart: '2026-02-30' }));
  assert.throws(() => buildQuestSuggestion({ ...base, weeklyTargetMinutes: 0 }));
  assert.throws(() => buildQuestSuggestion({ ...base, subjectMinutes: { 英語: -1 } }));
  assert.throws(() => buildQuestSuggestion({ ...base, subjectMinutes: { 英語: 10081 } }));
  assert.throws(() => buildQuestSuggestion({ ...base, subjectMinutes: {} }));
});

test('GAME MASTER returns separate confirmation-required quest and reward proposals', async () => {
  const gameRequest = {
    schema_version: 1,
    request_id: 'game_req_01',
    agent: 'GAME_MASTER',
    task: 'game.quest_suggest',
    context: {
      weekStart: '2026-12-07',
      weekEnd: '2026-12-13',
      weeklyTargetMinutes: 600,
      subjectMinutes: { 数学: 240, 英語: 180, 日本史: 120 }
    },
    constraints: { proposal_only: true },
    created_at: '2026-12-12T07:00:00.000Z'
  };
  const result = await runAgent(gameRequest, { GAME_MASTER: createGameMasterAdapter() });
  assert.equal(result.ok, true);
  assert.deepEqual(result.response.proposals.map(item => item.action_type), ['quest.create', 'game.reward.propose']);
  assert.ok(result.response.proposals.every(item => item.requires_confirmation === true));
});


const { createJsonProviderAdapter } = require('../src/ai/provider.cjs');

test('provider adapter passes a frozen minimized request and parses JSON output', async () => {
  const adapter = createJsonProviderAdapter({
    generate: async ({ request: safeRequest, response_format }) => {
      assert.equal(response_format, 'aster-ai-envelope-v1');
      assert.equal(Object.isFrozen(safeRequest), true);
      assert.equal(Object.isFrozen(safeRequest.context), true);
      return JSON.stringify({
        schema_version: 1,
        request_id: safeRequest.request_id,
        status: 'ok',
        summary: 'provider output',
        findings: [],
        proposals: [],
        uncertainties: []
      });
    }
  });
  const result = await adapter(request);
  assert.equal(result.request_id, request.request_id);
  assert.equal(result.summary, 'provider output');
});

test('provider adapter enforces output size and JSON shape', async () => {
  const tooLarge = createJsonProviderAdapter({
    maxOutputBytes: 256,
    generate: async () => JSON.stringify({ content: 'x'.repeat(300) })
  });
  await assert.rejects(() => tooLarge(request), /provider_output_too_large/);
  const invalid = createJsonProviderAdapter({ generate: async () => 'not json' });
  await assert.rejects(() => invalid(request), SyntaxError);
});

test('provider adapter aborts and times out slow providers', async () => {
  let signal;
  const adapter = createJsonProviderAdapter({
    timeoutMs: 100,
    generate: ({ signal: currentSignal }) => {
      signal = currentSignal;
      return new Promise(() => {});
    }
  });
  await assert.rejects(() => adapter(request), /provider_timeout/);
  assert.equal(signal.aborted, true);
});
