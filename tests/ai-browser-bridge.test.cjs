'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createLocalAgentRequest } = require('../src/ai/browser-bridge.cjs');
const { validateRequest } = require('../src/ai/contract.cjs');

function databaseFixture() {
  return {
    records: [
      { id: 'r1', date: '2026-12-12', subject: '英語', minutes: 60, content: 'private text', memo: 'private memo' },
      { id: 'r2', date: '2026-12-11', subject: '日本史', minutes: 45, content: 'private text' }
    ],
    studyTasks: [{ id: 't1', date: '2026-12-13', subject: '数学', title: 'private task', minutes: 30, done: false }],
    reviews: [{ id: 'v1', subject: '英語', title: 'private review', dueDate: '2026-12-13', completed: false }],
    mistakes: [{ id: 'm1', subject: '数学', title: 'private mistake', dueDate: '2026-12-13', completed: false }],
    curricula: [{ id: 'c1', subject: '日本史', name: 'private curriculum', units: [{ id: 'u1', name: 'private unit', done: false }] }],
    bosses: [],
    claimed: {}
  };
}

function request(agent, task, overrides = {}) {
  return createLocalAgentRequest({
    database: databaseFixture(),
    today: '2026-12-12',
    agent,
    task,
    requestId: 'req_001',
    dataLoadError: false,
    createdAt: '2026-12-12T08:00:00.000Z',
    ...overrides
  });
}

test('builds a validated, frozen ANALYST request from explicit local data', () => {
  const result = request('ANALYST', 'study.analyze');
  assert.equal(validateRequest(result).valid, true);
  assert.equal(result.context.learning.current_7_days.total_minutes, 105);
  assert.equal(result.context.generated_for_date, '2026-12-12');
  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.isFrozen(result.context.learning), true);
});

test('builds distinct least-privilege requests for all five agents', () => {
  const analyst = request('ANALYST', 'study.analyze');
  const planner = request('PLANNER', 'plan.draft');
  const tutor = request('TUTOR', 'tutor.explain');
  const game = request('GAME_MASTER', 'game.progress_review');
  const archivist = request('ARCHIVIST', 'memory.review_candidates');
  assert.equal('latest_mock_exam' in analyst.context, true);
  assert.equal('planning' in planner.context, true);
  assert.equal('latest_mock_exam' in planner.context, false);
  assert.equal('curriculum_progress' in tutor.context, true);
  assert.equal('game' in game.context, true);
  assert.equal('latest_mock_exam' in archivist.context, false);
  assert.equal('planning' in archivist.context, false);
  const serialized = JSON.stringify([analyst, planner, tutor, game, archivist]);
  for (const secret of ['private text', 'private memo', 'private task', 'private review', 'private mistake', 'private curriculum', 'private unit']) {
    assert.equal(serialized.includes(secret), false);
  }
});

test('refuses AI request creation while the application data recovery guard is active', () => {
  assert.throws(() => request('ANALYST', 'study.analyze', { dataLoadError: true }), /recovery mode/);
  assert.throws(() => request('ANALYST', 'study.analyze', { dataLoadError: undefined }), /must be provided explicitly/);
});

test('rejects unregistered tasks and malformed request metadata', () => {
  assert.throws(() => request('ANALYST', 'plan.draft'), /not registered/);
  assert.throws(() => request('ANALYST', 'study.analyze', { requestId: 'bad id' }), /safe non-empty identifier/);
  assert.throws(() => request('ANALYST', 'study.analyze', { today: '2026-02-30' }), /valid YYYY-MM-DD/);
});

test('does not mutate the database or expose mutable references', () => {
  const database = databaseFixture();
  const before = JSON.stringify(database);
  const constraints = { timezone: 'Asia/Tokyo' };
  const result = createLocalAgentRequest({
    database, today: '2026-12-12', agent: 'PLANNER', task: 'plan.review', dataLoadError: false,
    requestId: 'req_002', createdAt: '2026-12-12T08:00:00.000Z', constraints
  });
  assert.equal(JSON.stringify(database), before);
  assert.equal(Object.isFrozen(result.constraints), true);
  assert.equal(Object.isFrozen(constraints), false);
  assert.deepEqual(constraints, { timezone: 'Asia/Tokyo' });
  assert.throws(() => { result.context.planning.upcoming_7_day_task_count = 999; }, TypeError);
});

test('rejects invalid or oversized context through the shared request contract', () => {
  assert.throws(() => request('PLANNER', 'plan.draft', { constraints: 'not-an-object' }), /constraints must be a bounded JSON object/);
});

test('browser scripts expose the same read-only request bridge as Node', () => {
  const sandbox = vm.createContext({ fixtureJson: JSON.stringify(databaseFixture()) });
  const readModelSource = fs.readFileSync(path.join(__dirname, '../src/ai/aster-read-model.js'), 'utf8');
  const bridgeSource = fs.readFileSync(path.join(__dirname, '../src/ai/browser-bridge.js'), 'utf8');
  vm.runInContext(readModelSource, sandbox, { filename: 'aster-read-model.js' });
  vm.runInContext(bridgeSource, sandbox, { filename: 'browser-bridge.js' });
  const browserResult = vm.runInContext(
    "ASTERLocalAiBridge.createLocalAgentRequest({ database: JSON.parse(fixtureJson), today: '2026-12-12', agent: 'ANALYST', task: 'study.analyze', requestId: 'req_001', dataLoadError: false, createdAt: '2026-12-12T08:00:00.000Z' })",
    sandbox
  );
  const nodeResult = request('ANALYST', 'study.analyze');
  assert.equal(browserResult.agent, nodeResult.agent);
  assert.equal(browserResult.context.learning.current_7_days.total_minutes, nodeResult.context.learning.current_7_days.total_minutes);
  assert.equal(JSON.stringify(browserResult), JSON.stringify(nodeResult));
  assert.equal(vm.runInContext('Object.isFrozen(ASTERLocalAiBridge)', sandbox), true);
});
