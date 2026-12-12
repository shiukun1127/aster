'use strict';

const AGENTS = Object.freeze(['ANALYST', 'PLANNER', 'TUTOR', 'GAME_MASTER', 'ARCHIVIST']);
const STATUSES = Object.freeze(['ok', 'needs_input', 'error']);
const ACTIONS = Object.freeze([
  'plan.draft', 'plan.update', 'quest.create', 'quest.update',
  'game.reward.propose', 'memory.candidate', 'tutor.content'
]);

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isBoundedString(value, max, min = 0) {
  return typeof value === 'string' && value.length >= min && value.length <= max;
}

function validateRequest(request) {
  const errors = [];
  if (!isPlainObject(request)) return { valid: false, errors: ['request must be an object'] };
  const allowed = ['schema_version', 'request_id', 'agent', 'task', 'context', 'constraints', 'created_at'];
  for (const key of Object.keys(request)) if (!allowed.includes(key)) errors.push('unknown request field: ' + key);
  if (request.schema_version !== 1) errors.push('schema_version must be 1');
  if (!isBoundedString(request.request_id, 100, 1) || !/^[A-Za-z0-9_-]+$/.test(request.request_id || '')) errors.push('invalid request_id');
  if (!AGENTS.includes(request.agent)) errors.push('unknown agent');
  if (!isBoundedString(request.task, 100, 1) || !/^[a-z][a-z0-9_.-]*$/.test(request.task || '')) errors.push('invalid task');
  if (!isPlainObject(request.context)) errors.push('context must be an object');
  if (!isPlainObject(request.constraints)) errors.push('constraints must be an object');
  if (!isBoundedString(request.created_at, 40, 1) || Number.isNaN(Date.parse(request.created_at))) errors.push('invalid created_at');
  return { valid: errors.length === 0, errors };
}

function validateResponse(response, expectedRequestId) {
  const errors = [];
  if (!isPlainObject(response)) return { valid: false, errors: ['response must be an object'] };
  const allowed = ['schema_version', 'request_id', 'status', 'summary', 'findings', 'proposals', 'uncertainties'];
  for (const key of Object.keys(response)) if (!allowed.includes(key)) errors.push('unknown response field: ' + key);
  if (response.schema_version !== 1) errors.push('schema_version must be 1');
  if (!isBoundedString(response.request_id, 100, 1) || !/^[A-Za-z0-9_-]+$/.test(response.request_id || '')) errors.push('invalid request_id');
  if (expectedRequestId && response.request_id !== expectedRequestId) errors.push('request_id mismatch');
  if (!STATUSES.includes(response.status)) errors.push('invalid status');
  if (!isBoundedString(response.summary, 1200)) errors.push('invalid summary');
  if (!Array.isArray(response.findings) || response.findings.length > 30) errors.push('findings must be an array of at most 30 items');
  else response.findings.forEach((finding, index) => {
    if (!isPlainObject(finding)) { errors.push('finding ' + index + ' must be an object'); return; }
    const keys = Object.keys(finding);
    if (keys.some(key => !['claim', 'evidence', 'confidence'].includes(key))) errors.push('finding ' + index + ' has unknown fields');
    if (!isBoundedString(finding.claim, 500, 1)) errors.push('finding ' + index + ' has invalid claim');
    if (!Array.isArray(finding.evidence) || finding.evidence.length > 20 || finding.evidence.some(item => !isBoundedString(item, 160, 1))) errors.push('finding ' + index + ' has invalid evidence');
    if (typeof finding.confidence !== 'number' || !Number.isFinite(finding.confidence) || finding.confidence < 0 || finding.confidence > 1) errors.push('finding ' + index + ' has invalid confidence');
  });
  if (!Array.isArray(response.proposals) || response.proposals.length > 20) errors.push('proposals must be an array of at most 20 items');
  else response.proposals.forEach((proposal, index) => {
    if (!isPlainObject(proposal)) { errors.push('proposal ' + index + ' must be an object'); return; }
    if (Object.keys(proposal).some(key => !['proposal_id', 'action_type', 'description', 'payload', 'requires_confirmation'].includes(key))) errors.push('proposal ' + index + ' has unknown fields');
    if (!isBoundedString(proposal.proposal_id, 80, 1) || !/^[A-Za-z0-9_-]+$/.test(proposal.proposal_id || '')) errors.push('proposal ' + index + ' has invalid id');
    if (!ACTIONS.includes(proposal.action_type)) errors.push('proposal ' + index + ' has unknown action');
    if (!isBoundedString(proposal.description, 1000, 1)) errors.push('proposal ' + index + ' has invalid description');
    if (proposal.payload !== undefined && !isPlainObject(proposal.payload)) errors.push('proposal ' + index + ' payload must be an object');
    if (proposal.requires_confirmation !== true) errors.push('proposal ' + index + ' must require confirmation');
  });
  if (!Array.isArray(response.uncertainties) || response.uncertainties.length > 20 || response.uncertainties.some(item => !isBoundedString(item, 300))) errors.push('invalid uncertainties');
  return { valid: errors.length === 0, errors };
}

module.exports = { AGENTS, ACTIONS, validateRequest, validateResponse };
