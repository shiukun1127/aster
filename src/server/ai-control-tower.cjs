'use strict';

const { validateRequest } = require('../ai/contract.cjs');
const { runAgent } = require('../ai/runner.cjs');
const { createAiTelemetry } = require('../ai/telemetry.cjs');

const DEFAULT_MAX_CONCURRENT_RUNS = 4;
const DEFAULT_DAILY_LIMIT_PER_AGENT = 200;

function createAiControlTower(options = {}) {
  const maxConcurrentRuns = options.maxConcurrentRuns ?? DEFAULT_MAX_CONCURRENT_RUNS;
  const dailyLimitPerAgent = options.dailyLimitPerAgent ?? DEFAULT_DAILY_LIMIT_PER_AGENT;
  const now = options.now || Date.now;
  const telemetry = options.telemetry || createAiTelemetry({ now });
  if (!Number.isInteger(maxConcurrentRuns) || maxConcurrentRuns < 1 || maxConcurrentRuns > 100) {
    throw new TypeError('maxConcurrentRuns must be an integer from 1 to 100');
  }
  if (!Number.isInteger(dailyLimitPerAgent) || dailyLimitPerAgent < 1 || dailyLimitPerAgent > 100_000) {
    throw new TypeError('dailyLimitPerAgent must be an integer from 1 to 100000');
  }
  if (!telemetry || typeof telemetry.record !== 'function' || typeof telemetry.snapshot !== 'function') {
    throw new TypeError('telemetry must provide record and snapshot functions');
  }

  let activeRuns = 0;
  let quotaDay = new Date(now()).toISOString().slice(0, 10);
  const dailyCounts = new Map();

  function refreshDay() {
    const today = new Date(now()).toISOString().slice(0, 10);
    if (today !== quotaDay) {
      quotaDay = today;
      dailyCounts.clear();
    }
  }

  async function execute(request, adapters) {
    const validation = validateRequest(request);
    if (!validation.valid) {
      return { ok: false, stage: 'request_validation', errors: validation.errors };
    }
    refreshDay();
    if (activeRuns >= maxConcurrentRuns) {
      return { ok: false, stage: 'capacity', errors: ['AI capacity is temporarily full'] };
    }
    const count = dailyCounts.get(request.agent) || 0;
    if (count >= dailyLimitPerAgent) {
      return { ok: false, stage: 'quota', errors: ['daily agent request limit reached'] };
    }

    activeRuns += 1;
    dailyCounts.set(request.agent, count + 1);
    const startedAt = now();
    try {
      const result = await runAgent(request, adapters);
      telemetry.record({
        agent: request.agent,
        outcome: result.ok ? 'success' : 'failure',
        stage: result.ok ? 'completed' : result.stage,
        duration_ms: now() - startedAt
      });
      return result;
    } catch (error) {
      telemetry.record({
        agent: request.agent,
        outcome: 'failure',
        stage: 'other',
        duration_ms: now() - startedAt
      });
      throw error;
    } finally {
      activeRuns -= 1;
    }
  }

  function snapshot() {
    refreshDay();
    return Object.freeze({
      day: quotaDay,
      active_runs: activeRuns,
      daily_limit_per_agent: dailyLimitPerAgent,
      max_concurrent_runs: maxConcurrentRuns,
      requests_by_agent: Object.freeze(Object.fromEntries(dailyCounts)),
      telemetry: telemetry.snapshot()
    });
  }

  return Object.freeze({ execute, snapshot });
}

module.exports = {
  createAiControlTower,
  DEFAULT_MAX_CONCURRENT_RUNS,
  DEFAULT_DAILY_LIMIT_PER_AGENT
};
