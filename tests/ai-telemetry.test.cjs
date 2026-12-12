'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAiTelemetry } = require('../src/ai/telemetry.cjs');

test('telemetry stores bounded metadata and never retains arbitrary input fields', () => {
  let time = Date.parse('2026-12-12T08:00:00.000Z');
  const telemetry = createAiTelemetry({ maxEvents: 2, now: () => time++ });
  telemetry.record({
    agent: 'ANALYST', outcome: 'success', stage: 'completed', duration_ms: 123,
    request_id: 'private-id', prompt: 'private prompt', context: { secret: 'never store' }
  });
  telemetry.record({ agent: 'PLANNER', outcome: 'failure', stage: 'provider', duration_ms: 456 });
  telemetry.record({ agent: 'TUTOR', outcome: 'success', stage: 'completed', duration_ms: 789 });

  const snapshot = telemetry.snapshot();
  assert.equal(snapshot.retained_events, 2);
  assert.equal(snapshot.recent_events[0].agent, 'PLANNER');
  assert.equal(snapshot.recent_events[1].agent, 'TUTOR');
  assert.equal(JSON.stringify(snapshot).includes('private prompt'), false);
  assert.equal(JSON.stringify(snapshot).includes('never store'), false);
  assert.equal(JSON.stringify(snapshot).includes('private-id'), false);
  assert.equal(Object.isFrozen(snapshot.recent_events[0]), true);
});

test('telemetry computes per-agent outcomes and latency percentiles', () => {
  const telemetry = createAiTelemetry({ now: () => Date.parse('2026-12-12T08:00:00.000Z') });
  telemetry.record({ agent: 'ANALYST', outcome: 'success', stage: 'completed', duration_ms: 100 });
  telemetry.record({ agent: 'ANALYST', outcome: 'failure', stage: 'provider', duration_ms: 300 });
  const stats = telemetry.snapshot().by_agent.ANALYST;
  assert.equal(stats.requests, 2);
  assert.equal(stats.successes, 1);
  assert.equal(stats.failures, 1);
  assert.equal(stats.average_duration_ms, 200);
  assert.equal(stats.p95_duration_ms, 300);
});

test('telemetry normalizes unknown values and bounds duration', () => {
  const telemetry = createAiTelemetry();
  telemetry.record({ agent: 'untrusted', outcome: 'maybe', stage: 'secret-stage', duration_ms: 999999 });
  const event = telemetry.snapshot().recent_events[0];
  assert.equal(event.agent, 'UNKNOWN');
  assert.equal(event.outcome, 'failure');
  assert.equal(event.stage, 'other');
  assert.equal(event.duration_ms, 120000);
});

test('telemetry rejects unreasonable retention limits', () => {
  assert.throws(() => createAiTelemetry({ maxEvents: 0 }), /maxEvents/);
});
