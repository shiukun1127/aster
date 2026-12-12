'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildReadOnlySnapshot } = require('../src/ai/aster-read-model.cjs');
const { AGENT_CONTEXTS, selectAgentContext } = require('../src/ai/agent-context.cjs');

function snapshotFixture() {
  return buildReadOnlySnapshot({
    records: [
      { id: 'r1', date: '2026-12-12', subject: '英語', content: 'private record', memo: 'private memo', minutes: 90 },
      { id: 'r2', date: '2026-12-11', subject: '日本史', content: 'private record', minutes: 60 }
    ],
    reports: [{ date: '2026-12-12', review: 'private report' }],
    bosses: [{ id: 'b1', name: 'private mock name', date: '2026-12-10', score: 738, full: 1000, memo: 'private mock memo' }],
    studyTasks: [{ id: 't1', date: '2026-12-13', subject: '数学', title: 'private task', minutes: 45, done: false }],
    reviews: [{ id: 'v1', subject: '英語', title: 'private review', dueDate: '2026-12-13', completed: false }],
    mistakes: [{ id: 'm1', subject: '数学', title: 'private mistake', error: 'private error', dueDate: '2026-12-13', completed: false }],
    curricula: [{ id: 'c1', subject: '日本史', name: 'private curriculum', units: [{ id: 'u1', name: 'private unit', done: true }] }],
    claimed: { '2026-12-12:first': { exp: 20, coins: 5 } }
  }, { today: '2026-12-12' });
}

test('exports a context projection for each supported agent', () => {
  const snapshot = snapshotFixture();
  assert.deepEqual(AGENT_CONTEXTS, ['ANALYST', 'PLANNER', 'TUTOR', 'GAME_MASTER', 'ARCHIVIST']);
  for (const agent of AGENT_CONTEXTS) {
    const context = selectAgentContext(snapshot, agent);
    assert.equal(context.schema_version, 1);
    assert.equal(context.generated_for_date, '2026-12-12');
    assert.equal(Object.isFrozen(context), true);
  }
});

test('ANALYST receives learning trends and mock aggregates, but no planning or game state', () => {
  const context = selectAgentContext(snapshotFixture(), 'ANALYST');
  assert.equal(context.learning.current_7_days.total_minutes, 150);
  assert.equal(context.latest_mock_exam.percentage, 73.8);
  assert.equal('planning' in context, false);
  assert.equal('game' in context, false);
});

test('PLANNER receives upcoming workload and curriculum progress, but no mock or game state', () => {
  const context = selectAgentContext(snapshotFixture(), 'PLANNER');
  assert.equal(context.planning.upcoming_7_day_task_count, 1);
  assert.equal(context.planning.upcoming_7_day_reviews_due, 1);
  assert.equal(context.learning.current_7_days.subject_minutes.英語, 90);
  assert.equal('latest_mock_exam' in context, false);
  assert.equal('game' in context, false);
});

test('TUTOR receives only subject aggregates and curriculum completion', () => {
  const context = selectAgentContext(snapshotFixture(), 'TUTOR');
  assert.deepEqual(context.curriculum_progress, [{ subject: '日本史', completed_units: 1, total_units: 1 }]);
  assert.deepEqual(context.learning.current_7_days.subject_minutes, {
    国語: 0, 数学: 0, 英語: 90, 日本史: 60, 倫理: 0, 理科基礎: 0, 情報: 0
  });
  assert.equal('planning' in context, false);
  assert.equal('game' in context, false);
  assert.equal('latest_mock_exam' in context, false);
});

test('GAME_MASTER receives game progress and current study aggregates, but no mock details', () => {
  const context = selectAgentContext(snapshotFixture(), 'GAME_MASTER');
  assert.equal(context.game.total_experience > 0, true);
  assert.equal(context.learning.current_7_days.total_minutes, 150);
  assert.equal('latest_mock_exam' in context, false);
  assert.equal('planning' in context, false);
});

test('ARCHIVIST receives only coarse learning evidence, not tasks, notes, mock or game details', () => {
  const context = selectAgentContext(snapshotFixture(), 'ARCHIVIST');
  assert.equal(context.learning.current_7_days.active_days, 2);
  assert.equal(context.learning.current_7_days.subject_minutes.日本史, 60);
  assert.equal('planning' in context, false);
  assert.equal('game' in context, false);
  assert.equal('latest_mock_exam' in context, false);
  assert.equal('total_minutes' in context.learning, false);
});

test('rejects unknown agents and malformed snapshots', () => {
  const snapshot = snapshotFixture();
  assert.throws(() => selectAgentContext(snapshot, 'ROOT'));
  assert.throws(() => selectAgentContext(null, 'ANALYST'));
  assert.throws(() => selectAgentContext({ schema_version: 1 }, 'ANALYST'));
});

test('projections do not mutate the source snapshot and contain no raw private text', () => {
  const snapshot = snapshotFixture();
  const before = JSON.stringify(snapshot);
  const all = AGENT_CONTEXTS.map(agent => JSON.stringify(selectAgentContext(snapshot, agent))).join('\n');
  for (const privateText of ['private record', 'private memo', 'private report', 'private task', 'private review', 'private mistake', 'private error', 'private curriculum', 'private unit', 'private mock name', 'private mock memo']) {
    assert.equal(all.includes(privateText), false, 'Agent contexts must not expose ' + privateText);
  }
  assert.equal(JSON.stringify(snapshot), before);
});
