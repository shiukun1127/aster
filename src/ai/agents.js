'use strict';

(function exposeAsterAgentRegistry(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) Object.defineProperty(root, 'ASTERAgentRegistry', {
    value: api, configurable: true
  });
})(typeof globalThis !== 'undefined' ? globalThis : null, function createAgentRegistry() {
  const AGENTS = Object.freeze({
    ANALYST: Object.freeze({
      description: 'Find learning trends and bottlenecks from minimized, read-only study aggregates.',
      tasks: Object.freeze(['study.analyze', 'study.compare_periods']),
      access: 'read_only'
    }),
    PLANNER: Object.freeze({
      description: 'Draft realistic study plans from goals, availability, and recent progress.',
      tasks: Object.freeze(['plan.draft', 'plan.review']),
      access: 'proposal_only'
    }),
    TUTOR: Object.freeze({
      description: 'Explain concepts and create practice material for a specified learning objective.',
      tasks: Object.freeze(['tutor.explain', 'tutor.practice']),
      access: 'proposal_only'
    }),
    GAME_MASTER: Object.freeze({
      description: 'Suggest quests and progression changes based on verified study activity.',
      tasks: Object.freeze(['game.quest_suggest', 'game.progress_review']),
      access: 'proposal_only'
    }),
    ARCHIVIST: Object.freeze({
      description: 'Prepare reviewable memory candidates supported by evidence.',
      tasks: Object.freeze(['memory.summarize', 'memory.review_candidates']),
      access: 'proposal_only'
    })
  });

  function getAgent(name) {
    return Object.prototype.hasOwnProperty.call(AGENTS, name) ? AGENTS[name] : null;
  }

  function listAgents() {
    return Object.entries(AGENTS).map(([id, config]) => ({
      id, description: config.description, tasks: [...config.tasks], access: config.access
    }));
  }

  return Object.freeze({ AGENTS, getAgent, listAgents });
});
