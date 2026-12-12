'use strict';

const { buildReadOnlySnapshot, isValidDate } = require('./aster-read-model.cjs');
const { selectAgentContext } = require('./agent-context.cjs');
const { getAgent } = require('./agents.cjs');
const { validateRequest } = require('./contract.cjs');

function freezeDeep(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeDeep(child);
    Object.freeze(value);
  }
  return value;
}

function createLocalAgentRequest(options = {}) {
  if (options.dataLoadError === true) {
    throw new Error('ASTER data is in recovery mode; AI access is disabled');
  }
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('options must be an object');
  }
  const { database, today, agent, task, requestId, createdAt } = options;
  if (!isValidDate(today)) throw new TypeError('today must be a valid YYYY-MM-DD date');
  if (typeof requestId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(requestId)) {
    throw new TypeError('requestId must be a safe non-empty identifier');
  }
  if (typeof createdAt !== 'string' || createdAt.length > 40 || !Number.isFinite(Date.parse(createdAt))) {
    throw new TypeError('createdAt must be a valid timestamp');
  }
  const agentDefinition = getAgent(agent);
  if (!agentDefinition || !agentDefinition.tasks.includes(task)) {
    throw new TypeError('task is not registered for this agent');
  }
  const constraints = options.constraints === undefined ? {} : options.constraints;
  if (!constraints || typeof constraints !== 'object' || Array.isArray(constraints)) {
    throw new TypeError('constraints must be a plain object');
  }

  // Read-only: the bridge receives an explicit in-memory snapshot and never reads storage or performs I/O.
  const snapshot = buildReadOnlySnapshot(database, { today });
  const context = selectAgentContext(snapshot, agent);
  const request = {
    schema_version: 1,
    request_id: requestId,
    agent,
    task,
    context,
    constraints,
    created_at: createdAt
  };
  const validation = validateRequest(request);
  if (!validation.valid) {
    throw new TypeError('AI request rejected: ' + validation.errors.join('; '));
  }
  return freezeDeep(request);
}

module.exports = { createLocalAgentRequest };
