'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAiControlTower } = require('../src/server/ai-control-tower.cjs');

function request(id, agent = 'ANALYST') {
  return {
    schema_version: 1, request_id: id, agent, task: 'study.analyze',
    context: {}, constraints: {}, created_at: '2026-12-12T07:00:00.000Z'
  };
}

function response(req) {
  return {
    schema_version: 1, request_id: req.request_id, status: 'ok',
    summary: 'ok', findings: [], proposals: [], uncertainties: []
  };
}

test('control tower enforces a per-agent daily request quota', async () => {
  let time = Date.parse('2026-12-12T07:00:00.000Z');
  const tower = createAiControlTower({ dailyLimitPerAgent: 1, now: () => time });
  const adapters = { ANALYST: async req => response(req) };
  assert.equal((await tower.execute(request('first'), adapters)).ok, true);
  const denied = await tower.execute(request('second'), adapters);
  assert.equal(denied.stage, 'quota');
  assert.equal(tower.snapshot().requests_by_agent.ANALYST, 1);
  time += 24 * 60 * 60 * 1000;
  assert.equal((await tower.execute(request('third'), adapters)).ok, true);
});

test('control tower bounds concurrent runs and releases capacity after failure', async () => {
  const tower = createAiControlTower({ maxConcurrentRuns: 1 });
  let release;
  const pending = tower.execute(request('slow'), {
    ANALYST: () => new Promise(resolve => { release = resolve; })
  });
  await new Promise(resolve => setImmediate(resolve));
  const busy = await tower.execute(request('busy'), { ANALYST: async req => response(req) });
  assert.equal(busy.stage, 'capacity');
  release(response(request('slow')));
  assert.equal((await pending).ok, true);
  assert.equal(tower.snapshot().active_runs, 0);
});

test('control tower rejects malformed requests without consuming quota', async () => {
  const tower = createAiControlTower({ dailyLimitPerAgent: 1 });
  const invalid = await tower.execute({ schema_version: 1 }, {});
  assert.equal(invalid.stage, 'request_validation');
  assert.deepEqual(tower.snapshot().requests_by_agent, {});
});


test('control tower records content-free success and provider-failure telemetry', async () => {
  const tower = createAiControlTower({ now: () => Date.parse('2026-12-12T08:00:00.000Z') });
  const success = await tower.execute(request('telemetry_ok'), {
    ANALYST: async req => response(req)
  });
  assert.equal(success.ok, true);
  const failure = await tower.execute(request('telemetry_fail'), {
    ANALYST: async () => { throw new Error('private provider detail'); }
  });
  assert.equal(failure.ok, false);
  const metrics = tower.snapshot().telemetry.by_agent.ANALYST;
  assert.equal(metrics.requests, 2);
  assert.equal(metrics.successes, 1);
  assert.equal(metrics.failures, 1);
  assert.equal(JSON.stringify(tower.snapshot()).includes('private provider detail'), false);
});

test('control tower records task authorization failures without calling a provider', async () => {
  const tower = createAiControlTower();
  let called = false;
  const invalidTask = { ...request('bad_task'), task: 'not.registered' };
  const result = await tower.execute(invalidTask, {
    ANALYST: async req => { called = true; return response(req); }
  });
  assert.equal(result.ok, false);
  assert.equal(result.stage, 'task_authorization');
  assert.equal(called, false);
  const event = tower.snapshot().telemetry.recent_events[0];
  assert.equal(event.stage, 'task_authorization');
  assert.equal(event.outcome, 'failure');
});


test('control tower reserves and settles estimated token usage before and after provider execution', async () => {
  const tower = createAiControlTower({
    usageBudgetOptions: { dailyTokenLimit: 100, dailyRequestLimit: 10, perAgentRequestLimit: 10 },
    estimateTokens: () => 80
  });
  const adapters = { ANALYST: async req => response(req) };
  assert.equal((await tower.execute(request('budget_one'), adapters)).ok, true);
  const usage = tower.snapshot().usage_budget;
  assert.ok(usage.settled_tokens > 0);
  assert.equal(usage.active_reservations, 0);
  const second = await tower.execute(request('budget_two'), adapters);
  assert.equal(second.stage, 'budget');
});

test('failed provider attempts release reserved tokens but retain request quota', async () => {
  const tower = createAiControlTower({
    usageBudgetOptions: { dailyTokenLimit: 100, dailyRequestLimit: 10, perAgentRequestLimit: 10 },
    estimateTokens: () => 80
  });
  const failed = await tower.execute(request('budget_fail'), {
    ANALYST: async () => { throw new Error('private provider failure'); }
  });
  assert.equal(failed.ok, false);
  assert.equal(tower.snapshot().usage_budget.reserved_tokens, 0);
  assert.equal(tower.snapshot().usage_budget.settled_tokens, 80);
  assert.equal(tower.snapshot().usage_budget.requests, 1);
});
