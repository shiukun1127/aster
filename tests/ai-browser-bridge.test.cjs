'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const bridge = require('../src/ai/browser-bridge.cjs');
const { AGENTS } = require('../src/ai/agents.cjs');

function database() {
  return {
    records: [
      { id: 'r1', date: '2026-12-13', subject: '英語', minutes: 60, memo: 'private memo' },
      { id: 'r2', date: '2026-12-12', subject: '日本史', minutes: 45 }
    ],
    studyTasks: [], bosses: [], claimed: {}, reviews: [], mistakes: [], curricula: []
  };
}
function options(overrides = {}) {
  return {
    database: database(),
    today: '2026-12-13',
    agent: 'ANALYST',
    task: 'study.analyze',
    requestId: 'req_local_01',
    createdAt: '2026-12-13T05:00:00.000Z',
    dataLoadError: false,
    constraints: { locale: 'ja-JP' },
    ...overrides
  };
}

test('bridge task allowlists stay aligned with the shared five-agent registry', () => {
  assert.deepEqual(Object.keys(bridge.AGENT_TASKS).sort(), Object.keys(AGENTS).sort());
  for (const [id, tasks] of Object.entries(bridge.AGENT_TASKS)) {
    assert.deepEqual([...tasks], [...AGENTS[id].tasks]);
  }
});

test('creates a frozen, bounded request from minimized read-only learning context', () => {
  const db = database();
  const before = JSON.stringify(db);
  const request = bridge.createLocalAgentRequest(options({ database: db }));
  assert.equal(request.schema_version, 1);
  assert.equal(request.agent, 'ANALYST');
  assert.equal(request.context.learning.current_7_days.total_minutes, 105);
  assert.equal(JSON.stringify(request).includes('private memo'), false);
  assert.equal(Object.isFrozen(request), true);
  assert.equal(Object.isFrozen(request.context), true);
  assert.equal(JSON.stringify(db), before);
});

test('rejects recovery mode and missing explicit recovery state', () => {
  assert.throws(() => bridge.createLocalAgentRequest(options({ dataLoadError: true })), /recovery mode/);
  assert.throws(() => bridge.createLocalAgentRequest(options({ dataLoadError: undefined })), /provided explicitly/);
});

test('rejects cross-agent task confusion and malformed identifiers/dates', () => {
  assert.throws(() => bridge.createLocalAgentRequest(options({ agent: 'TUTOR', task: 'study.analyze' })), /not registered/);
  assert.throws(() => bridge.createLocalAgentRequest(options({ requestId: '../unsafe' })), /requestId/);
  assert.throws(() => bridge.createLocalAgentRequest(options({ today: '2026-02-30' })), /today/);
});

test('rejects oversized, dangerous, and non-plain constraints', () => {
  assert.throws(() => bridge.createLocalAgentRequest(options({ constraints: { note: 'x'.repeat(2001) } })), /bounded JSON/);
  assert.throws(() => bridge.createLocalAgentRequest(options({ constraints: JSON.parse('{"constructor":{"prototype":{}}}') })), /bounded JSON/);
  assert.throws(() => bridge.createLocalAgentRequest(options({ constraints: new Date() })), /bounded JSON/);
});

test('accepts cross-realm plain options and constraints but rejects custom prototypes', () => {
  const foreign = vm.runInNewContext('({ locale: "ja-JP" })');
  const opts = options({ constraints: foreign });
  const request = bridge.createLocalAgentRequest(opts);
  assert.equal(request.constraints.locale, 'ja-JP');
  const custom = Object.create({ inherited: true });
  custom.locale = 'ja-JP';
  assert.throws(() => bridge.createLocalAgentRequest(options({ constraints: custom })), /bounded JSON/);
});
