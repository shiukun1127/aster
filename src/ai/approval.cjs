'use strict';

const { ACTIONS } = require('./contract.cjs');
const { evaluateProposal, getPolicy } = require('./policy.cjs');

const MAX_RESULT_BYTES = 16 * 1024;

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

function validateProposalForApply(proposal) {
  if (!proposal || typeof proposal !== 'object' || Array.isArray(proposal)) {
    return { valid: false, reason: 'invalid_proposal' };
  }
  const allowed = ['proposal_id', 'action_type', 'description', 'payload', 'requires_confirmation'];
  if (Object.keys(proposal).some(key => !allowed.includes(key))) {
    return { valid: false, reason: 'unknown_proposal_field' };
  }
  if (typeof proposal.proposal_id !== 'string' ||
      !/^[A-Za-z0-9_-]{1,80}$/.test(proposal.proposal_id)) {
    return { valid: false, reason: 'invalid_proposal_id' };
  }
  if (!ACTIONS.includes(proposal.action_type)) {
    return { valid: false, reason: 'unknown_action' };
  }
  if (typeof proposal.description !== 'string' || proposal.description.length < 1 || proposal.description.length > 1000) {
    return { valid: false, reason: 'invalid_description' };
  }
  if (proposal.payload !== undefined) {
    if (!proposal.payload || typeof proposal.payload !== 'object' || Array.isArray(proposal.payload)) {
      return { valid: false, reason: 'invalid_payload' };
    }
    let serialized;
    try { serialized = JSON.stringify(proposal.payload); } catch { return { valid: false, reason: 'invalid_payload' }; }
    if (serialized.length > MAX_RESULT_BYTES || /"(__proto__|prototype|constructor)"\s*:/.test(serialized)) {
      return { valid: false, reason: 'invalid_payload' };
    }
  }
  if (proposal.requires_confirmation !== true) {
    return { valid: false, reason: 'confirmation_flag_required' };
  }
  return { valid: true };
}

function createApprovalExecutor(options = {}) {
  const handlers = options.handlers || {};
  const records = new Map();

  async function apply(proposal, approval) {
    const validation = validateProposalForApply(proposal);
    if (!validation.valid) return { ok: false, status: validation.reason };

    const policy = evaluateProposal(proposal, approval);
    if (!policy.allowed) {
      return { ok: false, status: policy.reason, requires_confirmation: policy.requires_confirmation === true };
    }
    if (policy.mode !== 'user_confirmation') {
      return { ok: false, status: 'proposal_only_action' };
    }

    const handler = handlers[proposal.action_type];
    if (typeof handler !== 'function') return { ok: false, status: 'action_handler_unavailable' };

    const key = proposal.action_type + ':' + proposal.proposal_id;
    const prior = records.get(key);
    if (prior?.status === 'applied') {
      return { ok: true, status: 'already_applied', idempotency_key: key };
    }
    if (prior?.status === 'pending') {
      return { ok: false, status: 'application_in_progress', idempotency_key: key };
    }

    records.set(key, { status: 'pending' });
    try {
      const safeProposal = deepFreeze(cloneJson(proposal));
      const result = await handler(safeProposal, Object.freeze({ idempotency_key: key }));
      const safeResult = result ?? null;
      let encoded;
      try { encoded = JSON.stringify(safeResult); } catch { throw new Error('invalid_action_result'); }
      if (typeof encoded !== 'string' || encoded.length > MAX_RESULT_BYTES) throw new Error('action_result_too_large');
      records.set(key, { status: 'applied' });
      return { ok: true, status: 'applied', idempotency_key: key, result: safeResult };
    } catch {
      records.set(key, { status: 'failed' });
      return { ok: false, status: 'action_failed', idempotency_key: key };
    }
  }

  function snapshot() {
    const counts = { pending: 0, applied: 0, failed: 0 };
    for (const record of records.values()) counts[record.status] += 1;
    return Object.freeze(counts);
  }

  return Object.freeze({ apply, snapshot });
}

module.exports = { createApprovalExecutor, validateProposalForApply };
