'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createUsageBudget } = require('../src/ai/usage-budget.cjs');

test('reserves requests and estimated tokens before provider execution', () => {
  const budget = createUsageBudget({ dailyRequestLimit: 2, dailyTokenLimit: 1000, perAgentRequestLimit: 1 });
  const first = budget.reserve({ agent: 'ANALYST', estimatedTokens: 400 });
  assert.equal(first.ok, true);
  assert.equal(budget.snapshot().remaining_tokens, 600);
  assert.equal(budget.reserve({ agent: 'ANALYST', estimatedTokens: 100 }).status, 'agent_request_limit');
  assert.equal(budget.reserve({ agent: 'TUTOR', estimatedTokens: 700 }).status, 'daily_token_limit');
});

test('settles actual usage and reports budget overruns honestly', () => {
  const budget = createUsageBudget({ dailyTokenLimit: 500 });
  const reservation = budget.reserve({ agent: 'TUTOR', estimatedTokens: 200 });
  assert.equal(budget.settle(reservation.reservation_id, 550).over_budget, true);
  assert.equal(budget.snapshot().settled_tokens, 550);
  assert.equal(budget.settle(reservation.reservation_id, 10).status, 'reservation_not_found');
});

test('release frees reserved tokens but does not refund request quota', () => {
  const budget = createUsageBudget({ dailyRequestLimit: 1, dailyTokenLimit: 500 });
  const reservation = budget.reserve({ agent: 'PLANNER', estimatedTokens: 200 });
  assert.equal(budget.release(reservation.reservation_id).request_quota_consumed, true);
  assert.equal(budget.snapshot().remaining_tokens, 500);
  assert.equal(budget.reserve({ agent: 'ANALYST', estimatedTokens: 10 }).status, 'daily_request_limit');
});

test('resets counters and stale reservations at UTC day boundary', () => {
  let now = Date.parse('2026-12-12T23:59:00.000Z');
  const budget = createUsageBudget({ now: () => now, dailyTokenLimit: 500 });
  const reservation = budget.reserve({ agent: 'ARCHIVIST', estimatedTokens: 200 });
  now += 120000;
  assert.equal(budget.settle(reservation.reservation_id, 10).status, 'reservation_not_found');
  assert.equal(budget.snapshot().requests, 0);
  assert.equal(budget.snapshot().day, '2026-12-13');
});

test('validates configuration, agents, estimates, and reservation bounds', () => {
  assert.throws(() => createUsageBudget({ dailyRequestLimit: 0 }), /out of range/);
  const budget = createUsageBudget({ maxReservations: 1 });
  assert.equal(budget.reserve({ agent: 'UNKNOWN', estimatedTokens: 10 }).status, 'unknown_agent');
  assert.equal(budget.reserve({ agent: 'ANALYST', estimatedTokens: 0 }).status, 'invalid_token_estimate');
  assert.equal(budget.reserve({ agent: 'ANALYST', estimatedTokens: 10 }).ok, true);
  assert.equal(budget.reserve({ agent: 'TUTOR', estimatedTokens: 10 }).status, 'reservation_capacity_reached');
});
