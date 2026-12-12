'use strict';

const { AGENTS } = require('./agents.cjs');

const DEFAULT_MAX_EVENTS = 500;
const OUTCOMES = new Set(['success', 'failure']);
const STAGES = new Set([
  'completed', 'provider', 'response_validation', 'adapter_resolution', 'task_authorization',
  'request_validation', 'task_authorization', 'quota', 'capacity', 'other'
]);

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
  return value;
}

/**
 * In-memory, content-free operational telemetry.
 * Never accepts request bodies, prompts, outputs, user identifiers, or request IDs.
 */
function createAiTelemetry(options = {}) {
  const maxEvents = options.maxEvents ?? DEFAULT_MAX_EVENTS;
  const now = options.now || Date.now;
  if (!Number.isInteger(maxEvents) || maxEvents < 1 || maxEvents > 10_000) {
    throw new RangeError('maxEvents must be an integer from 1 to 10000');
  }
  const events = [];

  function record(input = {}) {
    const agent = Object.prototype.hasOwnProperty.call(AGENTS, input.agent)
      ? input.agent : 'UNKNOWN';
    const outcome = OUTCOMES.has(input.outcome) ? input.outcome : 'failure';
    const stage = STAGES.has(input.stage) ? input.stage : 'other';
    const duration = Number.isFinite(input.duration_ms)
      ? Math.max(0, Math.min(120_000, Math.round(input.duration_ms))) : 0;
    const event = Object.freeze({
      timestamp: new Date(now()).toISOString(),
      agent,
      outcome,
      stage,
      duration_ms: duration
    });
    events.push(event);
    if (events.length > maxEvents) events.splice(0, events.length - maxEvents);
    return event;
  }

  function snapshot() {
    const byAgent = {};
    for (const agent of Object.keys(AGENTS)) {
      const matching = events.filter(event => event.agent === agent);
      if (!matching.length) continue;
      const durations = matching.map(event => event.duration_ms).sort((a, b) => a - b);
      byAgent[agent] = {
        requests: matching.length,
        successes: matching.filter(event => event.outcome === 'success').length,
        failures: matching.filter(event => event.outcome === 'failure').length,
        average_duration_ms: Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length),
        p95_duration_ms: durations[Math.min(durations.length - 1, Math.ceil(durations.length * 0.95) - 1)]
      };
    }
    return deepFreeze({
      retained_events: events.length,
      max_events: maxEvents,
      by_agent: byAgent,
      recent_events: events.slice()
    });
  }

  return Object.freeze({ record, snapshot });
}

module.exports = { createAiTelemetry, DEFAULT_MAX_EVENTS };
