'use strict';

const { ACTIONS } = require('./contract.cjs');

const POLICY = Object.freeze({
  'plan.draft': 'proposal_only',
  'plan.update': 'user_confirmation',
  'quest.create': 'user_confirmation',
  'quest.update': 'user_confirmation',
  'game.reward.propose': 'user_confirmation',
  'memory.candidate': 'user_confirmation',
  'tutor.content': 'proposal_only'
});

function evaluateProposal(proposal, approval = {}) {
  if (!proposal || typeof proposal !== 'object' || Array.isArray(proposal)) {
    return { allowed: false, reason: 'invalid_proposal' };
  }
  const action = proposal.action_type;
  if (!ACTIONS.includes(action) || !POLICY[action]) return { allowed: false, reason: 'unknown_action' };
  if (proposal.requires_confirmation !== true) return { allowed: false, reason: 'confirmation_flag_required' };
  const mode = POLICY[action];
  if (mode === 'user_confirmation') {
    const matches = approval.approved === true &&
      approval.proposal_id === proposal.proposal_id &&
      approval.action_type === action;
    if (!matches) return { allowed: false, requires_confirmation: true, reason: 'user_approval_required' };
  }
  return { allowed: true, mode };
}

function getPolicy() {
  return { ...POLICY };
}

module.exports = { evaluateProposal, getPolicy };
