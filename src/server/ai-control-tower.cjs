'use strict';

const { validateRequest } = require('../ai/contract.cjs');
const { runAgent } = require('../ai/runner.cjs');
const { createAiTelemetry } = require('../ai/telemetry.cjs');
const { createUsageBudget } = require('../ai/usage-budget.cjs');

const DEFAULT_MAX_CONCURRENT_RUNS = 4;
const DEFAULT_DAILY_LIMIT_PER_AGENT = 200;

function createAiControlTower(options = {}) {
  const maxConcurrentRuns = options.maxConcurrentRuns ?? DEFAULT_MAX_CONCURRENT_RUNS;
  const dailyLimitPerAgent = options.dailyLimitPerAgent ?? DEFAULT_DAILY_LIMIT_PER_AGENT;
  const now = options.now || Date.now;
  const telemetry = options.telemetry || createAiTelemetry({ now });
  const usageBudget = options.usageBudget || createUsageBudget({ ...(options.usageBudgetOptions || {}), now });
  const estimateTokens = typeof options.estimateTokens === 'function'
    ? options.estimateTokens
    : request => Math.max(1, Math.ceil(JSON.stringify(request).length / 4) + 2400);
  if (!Number.isInteger(maxConcurrentRuns) || maxConcurrentRuns < 1 || maxConcurrentRuns > 100) {
    throw new TypeError('maxConcurrentRuns must be an integer from 1 to 100');
  }
  if (!Number.isInteger(dailyLimitPerAgent) || dailyLimitPerAgent < 1 || dailyLimitPerAgent > 100_000) {
    throw new TypeError('dailyLimitPerAgent must be an integer from 1 to 100000');
  }
  if (!usageBudget || typeof usageBudget.reserve !== 'function' || typeof usageBudget.settle !== 'function' || typeof usageBudget.release !== 'function' || typeof usageBudget.snapshot !== 'function') {
    throw new TypeError('usageBudget must provide reserve, settle, release, and snapshot functions');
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

    let estimatedTokens;
    try { estimatedTokens = estimateTokens(request); } catch { return { ok: false, stage: 'budget', errors: ['token estimate unavailable'] }; }
    const reservation = usageBudget.reserve({ agent: request.agent, estimatedTokens });
    if (!reservation.ok) {
      telemetry.record({ agent: request.agent, outcome: 'failure', stage: 'budget', duration_ms: 0 });
      return { ok: false, stage: 'budget', errors: ['AI usage budget reached: ' + reservation.status] };
    }

    activeRuns += 1;
    dailyCounts.set(request.agent, count + 1);
    const startedAt = now();
    try {
      const result = await runAgent(request, adapters);
      if (result.ok) {
        const actualTokens = Math.max(0, Math.ceil((JSON.stringify(request).length + JSON.stringify(result.response).length) / 4));
        usageBudget.settle(reservation.reservation_id, actualTokens);
      } else if (result.stage === 'provider' || result.stage === 'response_validation') {
        // The provider may have processed the request even when its output is unusable.
        usageBudget.settle(reservation.reservation_id, estimatedTokens);
      } else {
        usageBudget.release(reservation.reservation_id);
      }
      telemetry.record({
        agent: request.agent,
        outcome: result.ok ? 'success' : 'failure',
        stage: result.ok ? 'completed' : result.stage,
        duration_ms: now() - startedAt
      });
      return result;
    } catch (error) {
      usageBudget.release(reservation.reservation_id);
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
      telemetry: telemetry.snapshot(),
      usage_budget: usageBudget.snapshot()
    });
  }

  return Object.freeze({ execute, snapshot });
}

module.exports = {
  createAiControlTower,
  DEFAULT_MAX_CONCURRENT_RUNS,
  DEFAULT_DAILY_LIMIT_PER_AGENT
};
