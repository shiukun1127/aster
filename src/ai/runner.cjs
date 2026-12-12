'use strict';

const { validateRequest, validateResponse } = require('./contract.cjs');
const { getAgent } = require('./agents.cjs');

async function runAgent(request, adapters) {
  const requestCheck = validateRequest(request);
  if (!requestCheck.valid) {
    return { ok: false, stage: 'request_validation', errors: requestCheck.errors };
  }

  const agent = getAgent(request.agent);
  if (!agent || !agent.tasks.includes(request.task)) {
    return { ok: false, stage: 'task_authorization', errors: ['task is not registered for this agent'] };
  }

  if (!adapters || typeof adapters[request.agent] !== 'function') {
    return { ok: false, stage: 'adapter_resolution', errors: ['no provider adapter configured'] };
  }

  let response;
  try {
    response = await adapters[request.agent](Object.freeze({
      schema_version: request.schema_version,
      request_id: request.request_id,
      agent: request.agent,
      task: request.task,
      context: request.context,
      constraints: request.constraints,
      created_at: request.created_at
    }));
  } catch (_error) {
    return { ok: false, stage: 'provider', errors: ['provider request failed'] };
  }

  const responseCheck = validateResponse(response, request.request_id);
  if (!responseCheck.valid) {
    return { ok: false, stage: 'response_validation', errors: responseCheck.errors };
  }

  return { ok: true, response };
}

module.exports = { runAgent };
