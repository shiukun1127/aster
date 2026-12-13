'use strict';

const { validateResponse } = require('./contract.cjs');
const { getPolicy } = require('./policy.cjs');

const REVIEW_SCHEMA_VERSION = 1;
const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;
const MAX_DATE_LENGTH = 40;

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === null || (
    Object.getPrototypeOf(prototype) === null &&
    Object.prototype.hasOwnProperty.call(prototype, 'constructor') &&
    prototype.constructor && prototype.constructor.name === 'Object'
  );
}

function freezeDeep(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeDeep);
    Object.freeze(value);
  }
  return value;
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function createProposalReview(response, expectedRequestId, proposalId) {
  const validation = validateResponse(response, expectedRequestId);
  if (!validation.valid) {
    throw new TypeError('AI response is invalid: ' + validation.errors.join('; '));
  }
  if (typeof proposalId !== 'string' || !SAFE_ID.test(proposalId)) {
    throw new TypeError('proposalId must be a safe identifier');
  }
  const proposal = response.proposals.find(item => item.proposal_id === proposalId);
  if (!proposal) throw new TypeError('proposal was not found in the validated response');

  const policy = getPolicy();
  const mode = policy[proposal.action_type];
  if (!mode) throw new TypeError('proposal action is not allowed');

  return freezeDeep({
    schema_version: REVIEW_SCHEMA_VERSION,
    request_id: expectedRequestId,
    proposal_id: proposal.proposal_id,
    action_type: proposal.action_type,
    description: proposal.description,
    payload: proposal.payload === undefined ? null : cloneJson(proposal.payload),
    policy_mode: mode,
    status: 'pending_confirmation',
    created_at: new Date().toISOString()
  });
}

function recordProposalDecision(review, decision) {
  if (!isPlainObject(review) || review.schema_version !== REVIEW_SCHEMA_VERSION ||
      review.status !== 'pending_confirmation' ||
      typeof review.request_id !== 'string' || !SAFE_ID.test(review.request_id) ||
      typeof review.proposal_id !== 'string' || !SAFE_ID.test(review.proposal_id) ||
      typeof review.action_type !== 'string' || !getPolicy()[review.action_type]) {
    throw new TypeError('a valid pending proposal review is required');
  }
  if (!isPlainObject(decision) ||
      Object.keys(decision).some(key => !['approved', 'proposal_id', 'action_type', 'decided_at'].includes(key)) ||
      typeof decision.approved !== 'boolean' ||
      decision.proposal_id !== review.proposal_id ||
      decision.action_type !== review.action_type ||
      typeof decision.decided_at !== 'string' ||
      decision.decided_at.length > MAX_DATE_LENGTH ||
      !Number.isFinite(Date.parse(decision.decided_at))) {
    throw new TypeError('decision must explicitly match this proposal and include a valid timestamp');
  }

  return freezeDeep({
    schema_version: REVIEW_SCHEMA_VERSION,
    request_id: review.request_id,
    proposal_id: review.proposal_id,
    action_type: review.action_type,
    status: decision.approved ? 'approved' : 'rejected',
    decided_at: decision.decided_at,
    application_performed: false
  });
}

module.exports = { createProposalReview, recordProposalDecision };
