'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAiControlTower } = require('../src/server/ai-control-tower.cjs');

function request(id, agent = 'ANALYST') {
  return {
    schema_version: 1, request_id: id, agent, task: 'read_only',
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
