'use strict';

const { validateProposalForApply } = require('./approval.cjs');

const STATES = Object.freeze([
  'proposed', 'accepted', 'partially_adopted', 'rejected', 'expired', 'completed'
]);
const TERMINAL = new Set(['rejected', 'expired', 'completed']);
const TRANSITIONS = Object.freeze({
  proposed: new Set(['accepted', 'partially_adopted', 'rejected']),
  accepted: new Set(['partially_adopted', 'completed', 'rejected']),
  partially_adopted: new Set(['accepted', 'completed', 'rejected']),
  rejected: new Set(),
  expired: new Set(),
  completed: new Set()
});
const DEFAULT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_TTL_MS = 90 * 24 * 60 * 60 * 1000;

function validTimestamp(value) {
  return typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value;
}

function createProposalLifecycle(options = {}) {
  const maxRecords = options.maxRecords === undefined ? 500 : options.maxRecords;
  if (!Number.isInteger(maxRecords) || maxRecords < 1 || maxRecords > 10000) {
    throw new TypeError('maxRecords must be an integer from 1 to 10000');
  }
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const records = new Map();

  function currentTime() {
    const value = now();
    if (!Number.isFinite(value)) throw new TypeError('clock must return a finite timestamp');
    return value;
  }

  function expireDue(at) {
    for (const [id, record] of records) {
      if (!TERMINAL.has(record.status) && Date.parse(record.expires_at) <= at) {
        records.set(id, Object.freeze({ ...record, status: 'expired', updated_at: new Date(at).toISOString() }));
      }
    }
  }

  function makeRoom() {
    if (records.size < maxRecords) return true;
    for (const [id, record] of records) {
      if (TERMINAL.has(record.status)) {
        records.delete(id);
        return true;
      }
    }
    return false;
  }

  function register(proposal, expiresAt) {
    const validation = validateProposalForApply(proposal);
    if (!validation.valid) return { ok: false, status: validation.reason };
    const at = currentTime();
    expireDue(at);
    if (records.has(proposal.proposal_id)) return { ok: false, status: 'duplicate_proposal' };

    const expiry = expiresAt === undefined ? at + DEFAULT_TTL_MS : Date.parse(expiresAt);
    if (!Number.isFinite(expiry) || expiry <= at || expiry - at > MAX_TTL_MS ||
        (expiresAt !== undefined && !validTimestamp(expiresAt))) {
      return { ok: false, status: 'invalid_expiry' };
    }
    if (!makeRoom()) return { ok: false, status: 'capacity_reached' };

    const timestamp = new Date(at).toISOString();
    const record = Object.freeze({
      proposal_id: proposal.proposal_id,
      action_type: proposal.action_type,
      status: 'proposed',
      created_at: timestamp,
      updated_at: timestamp,
      expires_at: new Date(expiry).toISOString()
    });
    records.set(record.proposal_id, record);
    return { ok: true, record };
  }

  function transition(proposalId, nextStatus) {
    const at = currentTime();
    expireDue(at);
    if (typeof proposalId !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(proposalId)) {
      return { ok: false, status: 'invalid_proposal_id' };
    }
    if (!STATES.includes(nextStatus) || nextStatus === 'proposed' || nextStatus === 'expired') {
      return { ok: false, status: 'invalid_transition' };
    }
    const prior = records.get(proposalId);
    if (!prior) return { ok: false, status: 'proposal_not_found' };
    if (prior.status === 'expired') return { ok: false, status: 'proposal_expired' };
    if (!TRANSITIONS[prior.status].has(nextStatus)) {
      return { ok: false, status: 'invalid_transition' };
    }
    const record = Object.freeze({ ...prior, status: nextStatus, updated_at: new Date(at).toISOString() });
    records.set(proposalId, record);
    return { ok: true, record };
  }

  function get(proposalId) {
    expireDue(currentTime());
    return records.get(proposalId) || null;
  }

  function snapshot() {
    expireDue(currentTime());
    const counts = Object.fromEntries(STATES.map(state => [state, 0]));
    for (const record of records.values()) counts[record.status] += 1;
    return Object.freeze({ total: records.size, counts: Object.freeze(counts) });
  }

  return Object.freeze({ register, transition, get, snapshot });
}

module.exports = { STATES, createProposalLifecycle };
