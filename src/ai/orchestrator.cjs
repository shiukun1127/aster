'use strict';

const { validateRequest } = require('./contract.cjs');
const { runAgent } = require('./runner.cjs');

function cloneAndFreeze(value) {
  const cloned = JSON.parse(JSON.stringify(value));
  const freeze = item => {
    if (item && typeof item === 'object' && !Object.isFrozen(item)) {
      Object.values(item).forEach(freeze);
      Object.freeze(item);
    }
    return item;
  };
  return freeze(cloned);
}

function validBaseRequestId(value) {
  return typeof value === 'string' &&
    /^[A-Za-z0-9_-]{1,60}$/.test(value);
}

/**
 * Runs the bounded ANALYST -> PLANNER workflow.
 * The ANALYST output is advisory context only; the PLANNER can create a
 * proposal, but this workflow never applies it to ASTER data.
 */
async function runStudyToPlanWorkflow(input, adapters) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, stage: 'workflow_input', errors: ['workflow input must be an object'] };
  }
  if (!validBaseRequestId(input.request_id)) {
    return { ok: false, stage: 'workflow_input', errors: ['invalid workflow request_id'] };
  }

  let analysisContext;
  let planningContext;
  try {
    analysisContext = cloneAndFreeze(input.analysis_context);
    planningContext = cloneAndFreeze(input.planning_context);
  } catch {
    return { ok: false, stage: 'workflow_input', errors: ['workflow contexts must be JSON values'] };
  }

  const analysisRequest = cloneAndFreeze({
    schema_version: 1,
    request_id: input.request_id + '_analysis',
    agent: 'ANALYST',
    task: 'study.analyze',
    context: analysisContext,
    constraints: { read_only: true, workflow: 'study_to_plan' },
    created_at: input.created_at
  });
  const analysisCheck = validateRequest(analysisRequest);
  if (!analysisCheck.valid) {
    return { ok: false, stage: 'analysis_request_validation', errors: analysisCheck.errors };
  }

  const analysis = await runAgent(analysisRequest, adapters);
  if (!analysis.ok) {
    return { ok: false, stage: 'analysis', errors: analysis.errors, agent_stage: analysis.stage };
  }

  const plannerRequest = cloneAndFreeze({
    schema_version: 1,
    request_id: input.request_id + '_plan',
    agent: 'PLANNER',
    task: 'plan.draft',
    context: {
      ...planningContext,
      analysis_reference: {
        request_id: analysis.response.request_id,
        summary: analysis.response.summary,
        findings: analysis.response.findings,
        uncertainties: analysis.response.uncertainties
      }
    },
    constraints: {
      proposal_only: true,
      user_confirmation_required: true,
      analysis_is_advisory: true,
      workflow: 'study_to_plan'
    },
    created_at: input.created_at
  });
  const plannerCheck = validateRequest(plannerRequest);
  if (!plannerCheck.valid) {
    return { ok: false, stage: 'planning_request_validation', errors: plannerCheck.errors };
  }

  const planning = await runAgent(plannerRequest, adapters);
  if (!planning.ok) {
    return { ok: false, stage: 'planning', errors: planning.errors, agent_stage: planning.stage };
  }

  return {
    ok: true,
    workflow: 'study_to_plan',
    steps: [
      { agent: 'ANALYST', request_id: analysis.response.request_id, response: analysis.response },
      { agent: 'PLANNER', request_id: planning.response.request_id, response: planning.response }
    ],
    requires_user_review: true,
    applied_changes: 0
  };
}

module.exports = { runStudyToPlanWorkflow };
