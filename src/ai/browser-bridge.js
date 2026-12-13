'use strict';

(function exposeAsterLocalAiBridge(root, factory) {
  const isCommonJs = typeof module !== 'undefined' && module.exports;
  const readModel = isCommonJs ? require('./aster-read-model.js') : root && root.ASTERReadModel;
  const agentRegistry = isCommonJs ? require('./agents.cjs') : root && root.ASTERAgentRegistry;
  const api = factory(readModel, agentRegistry);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) Object.defineProperty(root, 'ASTERLocalAiBridge', {
    value: api, configurable: true
  });
})(typeof globalThis !== 'undefined' ? globalThis : null, function createBridge(readModel, agentRegistry) {
  if (!agentRegistry || typeof agentRegistry.getAgent !== 'function' ||
      typeof agentRegistry.listAgents !== 'function') {
    throw new Error('ASTER agent registry is not loaded');
  }
  const AGENT_TASKS = Object.freeze(Object.fromEntries(
    agentRegistry.listAgents().map(agent => [agent.id, Object.freeze([...agent.tasks])])
  ));
  const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

  function isPlainObject(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const prototype = Object.getPrototypeOf(value);
    if (prototype === null) return true;
    return Object.getPrototypeOf(prototype) === null &&
      Object.prototype.hasOwnProperty.call(prototype, 'constructor') &&
      prototype.constructor && prototype.constructor.name === 'Object';
  }

  function isBoundedJson(value, state = { nodes: 0 }, depth = 0) {
    state.nodes += 1;
    if (state.nodes > 500 || depth > 6) return false;
    if (value === null || typeof value === 'boolean') return true;
    if (typeof value === 'number') return Number.isFinite(value);
    if (typeof value === 'string') return value.length <= 2000;
    if (Array.isArray(value)) return value.length <= 50 &&
      value.every(item => isBoundedJson(item, state, depth + 1));
    if (!isPlainObject(value)) return false;
    const keys = Object.keys(value);
    return keys.length <= 50 && keys.every(key =>
      key.length <= 80 && !DANGEROUS_KEYS.has(key) &&
      isBoundedJson(value[key], state, depth + 1)
    );
  }

  function freezeDeep(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      for (const child of Object.values(value)) freezeDeep(child);
      Object.freeze(value);
    }
    return value;
  }

  function createLocalAgentRequest(options = {}) {
    if (!isPlainObject(options)) throw new TypeError('options must be a plain object');
    if (typeof options.dataLoadError !== 'boolean') {
      throw new TypeError('dataLoadError state must be provided explicitly');
    }
    if (options.dataLoadError) {
      throw new Error('ASTER data is in recovery mode; AI access is disabled');
    }
    if (!readModel || typeof readModel.buildReadOnlySnapshot !== 'function' ||
        typeof readModel.selectAgentContext !== 'function') {
      throw new Error('ASTER AI read model is not loaded');
    }
    const { database, today, agent, task, requestId, createdAt } = options;
    if (!readModel.isValidDate(today)) throw new TypeError('today must be a valid YYYY-MM-DD date');
    if (typeof requestId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(requestId)) {
      throw new TypeError('requestId must be a safe non-empty identifier');
    }
    if (typeof createdAt !== 'string' || createdAt.length > 40 ||
        !Number.isFinite(Date.parse(createdAt))) {
      throw new TypeError('createdAt must be a valid timestamp');
    }
    const registeredAgent = agentRegistry.getAgent(agent);
    if (!registeredAgent || !registeredAgent.tasks.includes(task)) {
      throw new TypeError('task is not registered for this agent');
    }
    const suppliedConstraints = options.constraints === undefined ? {} : options.constraints;
    if (!isPlainObject(suppliedConstraints) || !isBoundedJson(suppliedConstraints)) {
      throw new TypeError('constraints must be a bounded JSON object');
    }
    const constraints = JSON.parse(JSON.stringify(suppliedConstraints));
    const snapshot = readModel.buildReadOnlySnapshot(database, { today });
    const context = readModel.selectAgentContext(snapshot, agent);
    const request = {
      schema_version: 1,
      request_id: requestId,
      agent,
      task,
      context,
      constraints,
      created_at: createdAt
    };
    if (!isBoundedJson(context) || !isBoundedJson(request)) {
      throw new TypeError('AI request exceeds the shared JSON contract limits');
    }
    return freezeDeep(request);
  }

  return Object.freeze({ AGENT_TASKS, createLocalAgentRequest });
});
