'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { buildReadOnlySnapshot } = require('../src/ai/aster-read-model.cjs');

function baseDatabase(overrides = {}) {
  return {
    records: [],
    reports: [],
    bosses: [],
    studyTasks: [],
    claimed: {},
    ...overrides
  };
}

test('builds a compact read-only learning and game snapshot without raw personal text', () => {
  const db = baseDatabase({
    records: [
      { id: 'r1', date: '2026-12-12', subject: '英語', content: 'Private essay title', memo: 'private note', minutes: 60, difficulty: 'hard' },
      { id: 'r2', date: '2026-12-11', subject: '日本史', content: 'Private history note', minutes: 45, difficulty: 'normal' },
      { id: 'r3', date: '2026-12-05', subject: '数学', content: 'Older record', minutes: 30, difficulty: 'easy' }
    ],
    reports: [{ date: '2026-12-12', review: 'private daily report', tomorrow: 'private plan', sleep: '7.5' }],
    claimed: { 'daily:first': { exp: 20, coins: 5 } },
    studyTasks: [{ id: 't1', date: '2026-12-13', subject: '数学', title: 'Private task title', minutes: 30, done: false }],
    reviews: [{ id: 'v1', subject: '英語', title: 'Private review title', dueDate: '2026-12-12', step: 1, completed: false }],
    mistakes: [{ id: 'm1', subject: '数学', title: 'Private mistake title', error: 'private error', solution: 'private solution', dueDate: '2026-12-13', completed: false }],
    curricula: [{ id: 'c1', subject: '日本史', name: 'Private book title', units: [{ id: 'u1', name: 'Private unit', done: true }, { id: 'u2', name: 'Private unit 2', done: false }] }],
    bosses: [{ id: 'b1', name: 'Private mock title', date: '2026-12-10', score: 738, full: 1000, memo: 'private memo', subjectScores: { 英語: 80, 数学: 65 } }]
  });

  const snapshot = buildReadOnlySnapshot(db, { today: '2026-12-12' });
  assert.equal(snapshot.learning.total_minutes, 135);
  assert.equal(snapshot.learning.current_7_days.total_minutes, 105);
  assert.equal(snapshot.learning.current_7_days.subject_minutes.英語, 60);
  assert.equal(snapshot.learning.current_7_days.subject_minutes.日本史, 45);
  assert.equal(snapshot.learning.previous_7_days.total_minutes, 30);
  assert.equal(snapshot.game.total_experience, 182);
  assert.equal(snapshot.game.level.level, 2);
  assert.equal(snapshot.game.daily_quests.find(item => item.id === 'first').completed, true);
  assert.equal(snapshot.planning.upcoming_7_day_task_minutes, 30);
  assert.equal(snapshot.planning.upcoming_7_day_reviews_due, 1);
  assert.equal(snapshot.planning.active_mistakes_due, 1);
  assert.deepEqual(snapshot.planning.curriculum_progress, [{ subject: '日本史', completed_units: 1, total_units: 2 }]);
  assert.equal(snapshot.latest_mock_exam.percentage, 73.8);

  const serialized = JSON.stringify(snapshot);
  for (const privateText of ['Private essay title', 'private note', 'private daily report', 'Private task title', 'Private review title', 'private error', 'Private book title', 'Private mock title', 'private memo']) {
    assert.equal(serialized.includes(privateText), false, 'Snapshot must not expose ' + privateText);
  }
  assert.equal(Object.isFrozen(snapshot), true);
  assert.equal(Object.isFrozen(snapshot.learning.current_7_days.daily_minutes), true);
  assert.equal(db.records[0].content, 'Private essay title');
});

test('computes current and best streaks using the supplied local calendar date', () => {
  const db = baseDatabase({
    records: [
      { id: 'a', date: '2026-12-09', subject: '英語', content: 'a', minutes: 20 },
      { id: 'b', date: '2026-12-10', subject: '英語', content: 'b', minutes: 20 },
      { id: 'c', date: '2026-12-12', subject: '英語', content: 'c', minutes: 20 }
    ]
  });
  const snapshot = buildReadOnlySnapshot(db, { today: '2026-12-12' });
  assert.deepEqual(snapshot.learning.streak, { current: 1, best: 2 });
});

test('rejects invalid dates, subjects, duplicate identifiers, dangerous keys, and unbounded arrays', () => {
  assert.throws(() => buildReadOnlySnapshot(baseDatabase({
    records: [{ id: 'r1', date: '2026-02-30', subject: '英語', content: 'x', minutes: 20 }]
  }), { today: '2026-12-12' }));
  assert.throws(() => buildReadOnlySnapshot(baseDatabase({
    records: [{ id: 'r1', date: '2026-12-12', subject: '物理', content: 'x', minutes: 20 }]
  }), { today: '2026-12-12' }));
  assert.throws(() => buildReadOnlySnapshot(baseDatabase({
    records: [
      { id: 'same', date: '2026-12-12', subject: '英語', content: 'x', minutes: 20 },
      { id: 'same', date: '2026-12-12', subject: '英語', content: 'y', minutes: 20 }
    ]
  }), { today: '2026-12-12' }));
  const poisoned = JSON.parse('{"records":[],"reports":[],"bosses":[],"__proto__":{"polluted":true}}');
  assert.throws(() => buildReadOnlySnapshot(poisoned, { today: '2026-12-12' }));
  assert.throws(() => buildReadOnlySnapshot(baseDatabase({ records: new Array(20001).fill(null) }), { today: '2026-12-12' }));
});

test('rejects malformed planning, review, mistake, curriculum, reward, and mock exam rows', () => {
  const today = '2026-12-12';
  assert.throws(() => buildReadOnlySnapshot(baseDatabase({
    studyTasks: [{ date: today, subject: '英語', minutes: 0, done: false }]
  }), { today }));
  assert.throws(() => buildReadOnlySnapshot(baseDatabase({
    reviews: [{ dueDate: '2026-02-30', completed: false }]
  }), { today }));
  assert.throws(() => buildReadOnlySnapshot(baseDatabase({
    mistakes: [{ dueDate: today, completed: 'false' }]
  }), { today }));
  assert.throws(() => buildReadOnlySnapshot(baseDatabase({
    curricula: [{ subject: '英語', units: [{ done: 'yes' }] }]
  }), { today }));
  assert.throws(() => buildReadOnlySnapshot(baseDatabase({
    claimed: { 'daily:first': { exp: -1, coins: 2 } }
  }), { today }));
  assert.throws(() => buildReadOnlySnapshot(baseDatabase({
    claimed: { 'daily:first': { exp: 100001, coins: 2 } }
  }), { today }));
  assert.throws(() => buildReadOnlySnapshot(baseDatabase({ bosses: null }), { today }));
  assert.throws(() => buildReadOnlySnapshot(baseDatabase({
    bosses: [{ date: today, score: 101, full: 100 }]
  }), { today }));
});

test('returns empty but structurally complete aggregates for a new account', () => {
  const snapshot = buildReadOnlySnapshot(baseDatabase(), { today: '2026-12-12' });
  assert.equal(snapshot.learning.current_7_days.total_minutes, 0);
  assert.equal(snapshot.learning.streak.current, 0);
  assert.equal(snapshot.game.level.level, 1);
  assert.equal(snapshot.latest_mock_exam, null);
  assert.equal(snapshot.planning.upcoming_7_day_task_count, 0);
});


test('exposes the real ASTER daily and weekly quest/event progress with claim states', () => {
  const today = '2026-12-12';
  const db = baseDatabase({
    records: [
      { id: 'q1', date: '2026-12-08', subject: '国語', content: 'private', minutes: 60 },
      { id: 'q2', date: '2026-12-09', subject: '数学', content: 'private', minutes: 60 },
      { id: 'q3', date: '2026-12-10', subject: '英語', content: 'private', minutes: 60 },
      { id: 'q4', date: '2026-12-11', subject: '日本史', content: 'private', minutes: 60 },
      { id: 'q5', date: '2026-12-11', subject: '倫理', content: 'private', minutes: 60 },
      { id: 'q6', date: today, subject: '英語', content: 'private', minutes: 60, difficulty: 'hard' },
      { id: 'q7', date: today, subject: '日本史', content: 'private', minutes: 60 },
      { id: 'q8', date: today, subject: '数学', content: 'private', minutes: 60 },
      { id: 'q9', date: today, subject: '理科基礎', content: 'private', minutes: 60 },
      { id: 'q10', date: today, subject: '情報', content: 'private', minutes: 60 }
    ],
    claimed: {
      [today + ':first']: { exp: 20, coins: 5 },
      ['2026-12-07:weekly2']: { exp: 100, coins: 40 },
      ['2026-12-07:weekly-event']: { exp: 100, coins: 40 },
      [today + ':daily-event']: { exp: 25, coins: 8 }
    }
  });
  const snapshot = buildReadOnlySnapshot(db, { today });
  assert.equal(snapshot.game.daily_quests.find(item => item.id === 'first').claimed, true);
  assert.equal(snapshot.game.daily_quests.find(item => item.id === 'study120').completed, true);
  assert.equal(snapshot.game.weekly_quests.find(item => item.id === 'weekly2').completed, true);
  assert.equal(snapshot.game.weekly_quests.find(item => item.id === 'weekly2').claimed, true);
  assert.equal(snapshot.game.weekly_event.completed, true);
  assert.equal(snapshot.game.weekly_event.claimed, true);
  assert.equal(snapshot.game.daily_event.completed, true);
  assert.equal(snapshot.game.daily_event.claimed, true);
  assert.equal(snapshot.game.weekly_quests.find(item => item.id === 'weekly0').current, 600);
});


test('browser build exposes the same read-only API and deterministic snapshot as Node', () => {
  const browserSource = fs.readFileSync(require.resolve('../src/ai/aster-read-model.js'), 'utf8');
  const browserContext = {};
  vm.runInNewContext(browserSource, browserContext, { timeout: 1000 });
  assert.equal(typeof browserContext.ASTERReadModel.buildReadOnlySnapshot, 'function');
  assert.equal(typeof browserContext.ASTERReadModel.selectAgentContext, 'function');
  const database = baseDatabase({
    records: [
      { id: 'browser1', date: '2026-12-12', subject: '英語', content: 'private', minutes: 60 },
      { id: 'browser2', date: '2026-12-11', subject: '日本史', content: 'private', minutes: 30 }
    ]
  });
  const nodeSnapshot = buildReadOnlySnapshot(database, { today: '2026-12-12' });
  const browserSnapshot = browserContext.ASTERReadModel.buildReadOnlySnapshot(database, { today: '2026-12-12' });
  assert.equal(JSON.stringify(browserSnapshot), JSON.stringify(nodeSnapshot));
  assert.equal(Object.isFrozen(browserSnapshot), true);
});
