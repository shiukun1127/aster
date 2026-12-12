'use strict';

const AGENTS = new Set(['ANALYST', 'PLANNER', 'TUTOR', 'GAME_MASTER', 'ARCHIVIST']);

function createUsageBudget(options = {}) {
  const dailyRequestLimit = options.dailyRequestLimit === undefined ? 100 : options.dailyRequestLimit;
  const dailyTokenLimit = options.dailyTokenLimit === undefined ? 100000 : options.dailyTokenLimit;
  const perAgentRequestLimit = options.perAgentRequestLimit === undefined ? 40 : options.perAgentRequestLimit;
  const maxReservations = options.maxReservations === undefined ? 1000 : options.maxReservations;
  const now = typeof options.now === 'function' ? options.now : () => Date.now();

  for (const [name, value, min, max] of [
    ['dailyRequestLimit', dailyRequestLimit, 1, 100000],
    ['dailyTokenLimit', dailyTokenLimit, 1, 10000000],
    ['perAgentRequestLimit', perAgentRequestLimit, 1, 100000],
    ['maxReservations', maxReservations, 1, 10000]
  ]) {
    if (!Number.isInteger(value) || value < min || value > max) throw new TypeError(name + ' is out of range');
  }

  let day = null;
  let sequence = 0;
  let requests = 0;
  let settledTokens = 0;
  let reservedTokens = 0;
  const perAgent = new Map();
  const reservations = new Map();

  function today() {
    const timestamp = now();
    if (!Number.isFinite(timestamp)) throw new TypeError('clock must return a finite timestamp');
    return new Date(timestamp).toISOString().slice(0, 10);
  }

  function rollDay(currentDay) {
    if (day === currentDay) return;
    day = currentDay;
    requests = 0;
    settledTokens = 0;
    reservedTokens = 0;
    perAgent.clear();
    reservations.clear();
  }

  function reserve({ agent, estimatedTokens }) {
    const currentDay = today();
    rollDay(currentDay);
    if (!AGENTS.has(agent)) return { ok: false, status: 'unknown_agent' };
    if (!Number.isInteger(estimatedTokens) || estimatedTokens < 1 || estimatedTokens > 100000) {
      return { ok: false, status: 'invalid_token_estimate' };
    }
    if (reservations.size >= maxReservations) return { ok: false, status: 'reservation_capacity_reached' };
    if (requests >= dailyRequestLimit) return { ok: false, status: 'daily_request_limit' };
    const agentRequests = perAgent.get(agent) || 0;
    if (agentRequests >= perAgentRequestLimit) return { ok: false, status: 'agent_request_limit' };
    if (settledTokens + reservedTokens + estimatedTokens > dailyTokenLimit) return { ok: false, status: 'daily_token_limit' };

    const id = 'usage_' + (++sequence);
    requests += 1;
    perAgent.set(agent, agentRequests + 1);
    reservedTokens += estimatedTokens;
    reservations.set(id, { agent, estimatedTokens });
    return { ok: true, reservation_id: id };
  }

  function settle(reservationId, actualTokens) {
    rollDay(today());
    const reservation = reservations.get(reservationId);
    if (!reservation) return { ok: false, status: 'reservation_not_found' };
    if (!Number.isInteger(actualTokens) || actualTokens < 0 || actualTokens > 200000) {
      return { ok: false, status: 'invalid_actual_tokens' };
    }
    reservedTokens -= reservation.estimatedTokens;
    settledTokens += actualTokens;
    reservations.delete(reservationId);
    return {
      ok: true,
      over_budget: settledTokens > dailyTokenLimit,
      remaining_tokens: Math.max(0, dailyTokenLimit - settledTokens - reservedTokens)
    };
  }

  function release(reservationId) {
    rollDay(today());
    const reservation = reservations.get(reservationId);
    if (!reservation) return { ok: false, status: 'reservation_not_found' };
    reservedTokens -= reservation.estimatedTokens;
    reservations.delete(reservationId);
    return { ok: true, request_quota_consumed: true };
  }

  function snapshot() {
    rollDay(today());
    return Object.freeze({
      day,
      requests,
      daily_request_limit: dailyRequestLimit,
      settled_tokens: settledTokens,
      reserved_tokens: reservedTokens,
      daily_token_limit: dailyTokenLimit,
      remaining_tokens: Math.max(0, dailyTokenLimit - settledTokens - reservedTokens),
      per_agent_requests: Object.freeze(Object.fromEntries(perAgent)),
      active_reservations: reservations.size
    });
  }

  return Object.freeze({ reserve, settle, release, snapshot });
}

module.exports = { createUsageBudget };
