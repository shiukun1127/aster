'use strict';

const { validateRequest } = require('../ai/contract.cjs');
const { runAgent } = require('../ai/runner.cjs');

const DEFAULT_MAX_CONCURRENT_RUNS = 4;
const DEFAULT_DAILY_LIMIT_PER_AGENT = 200;

function createAiControlTower(options = {}) {
  const maxConcurrentRuns = options.maxConcurrentRuns ?? DEFAULT_MAX_CONCURRENT_RUNS;
  const dailyLimitPerAgent = options.dailyLimitPerAgent ?? DEFAULT_DAILY_LIMIT_PER_AGENT;
  const now = options.now || Date.now;
  if (!Number.isInteger(maxConcurrentRuns) || maxConcurrentRuns < 1 || maxConcurrentRuns > 100) {
    throw new TypeError('maxConcurrentRuns must be an integer from 1 to 100');
  }
  if (!Number.isInteger(dailyLimitPerAgent) || dailyLimitPerAgent < 1 || dailyLimitPerAgent > 100_000) {
    throw new TypeError('dailyLimitPerAgent must be an integer from 1 to 100000');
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
    try {
      return await runAgent(request, adapters);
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
      requests_by_agent: Object.freeze(Object.fromEntries(dailyCounts))
    });
  }

  return Object.freeze({ execute, snapshot });
}

module.exports = {
  createAiControlTower,
  DEFAULT_MAX_CONCURRENT_RUNS,
  DEFAULT_DAILY_LIMIT_PER_AGENT
};
