'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadBrowserLearningRuntime() {
  const root = path.resolve(__dirname, '..');
  const context = vm.createContext({ console, Date, Set, Map, Object, Array, Number, String, Math, JSON, RegExp, Error, TypeError, Reflect });
  for (const file of [
    'src/learning/practice-evidence.js',
    'src/learning/practice-event-store.js',
    'src/learning/daily-recommendations.js',
    'src/learning/daily-plan-integration.js'
  ]) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  }
  return context;
}

test('browser runtime appends canonical practice evidence and previews without mutating the database', () => {
  const context = loadBrowserLearningRuntime();
  const learning = context.ASTER.learning;
  assert.equal(typeof learning.practiceEventStore.appendPracticeEvent, 'function');
  assert.equal(typeof learning.dailyPlanIntegration.buildAsterDailyPlanPreview, 'function');

  const today = '2026-12-14';
  const db = {
    records: [{ id: 'record-1', date: today, subject: '数学', minutes: 30, content: '数学Ⅱ' }],
    curricula: [{ id: 'math-core', subject: '数学', name: '数学Ⅱ', units: [{ id: 'derivatives', name: '微分法', done: false }] }],
    studyTasks: [],
    reviews: [{ id: 'review-1', subject: '日本史', title: '江戸幕府', dueDate: today, completed: false }],
    bosses: [],
    mockTargets: {}
  };
  const event = {
    id: 'practice-1',
    date: today,
    occurredAt: today + 'T12:00:00+09:00',
    subject: '数学',
    questionCount: 10,
    correctCount: 6,
    retryCount: 2,
    hintCount: 1,
    curriculumRefs: [{ curriculumId: 'math-core', unitId: 'derivatives', curriculumName: '数学Ⅱ', unitName: '微分法' }],
    unitBreakdown: [{ curriculumId: 'math-core', unitId: 'derivatives', questionCount: 10, correctCount: 6 }]
  };
  const appended = learning.practiceEventStore.appendPracticeEvent(db, event, () => true);
  assert.equal(appended.saved, true);
  assert.equal(db.practiceEvents.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(db.practiceEvents[0].curriculumRefs)), event.curriculumRefs);
  assert.deepEqual(JSON.parse(JSON.stringify(db.practiceEvents[0].unitBreakdown)), event.unitBreakdown);
  assert.equal(Object.isFrozen(db.practiceEvents), true, 'the append-only collection must be immutable');
  assert.equal(Object.isFrozen(db.practiceEvents[0].unitBreakdown[0]), true, 'nested unit evidence must be immutable');

  const beforePreview = JSON.stringify(db);
  const result = learning.dailyPlanIntegration.buildAsterDailyPlanPreview({
    db,
    today,
    availableMinutes: 60,
    planBuilder: (candidates, existingTasks, availableMinutes) => ({
      tasks: candidates.slice(0, 2).map(candidate => ({
        subject: candidate.subject,
        title: candidate.title,
        minutes: Math.min(25, availableMinutes)
      })),
      plannedMinutes: 25,
      remainingMinutes: Math.max(0, availableMinutes - 25)
    })
  });

  assert.equal(result.valid, true);
  assert.equal(result.previewOnly, true);
  assert.equal(result.diagnostics.dataAvailability.practiceEvents, true);
  assert.equal(result.diagnostics.practice.recentSessionCount, 1);
  assert.equal(result.diagnostics.practice.unitCount, 1);
  assert.equal(JSON.stringify(db), beforePreview, 'preview must not create or overwrite tasks');
});

test('browser runtime restores the previous event collection when persistence fails', () => {
  const context = loadBrowserLearningRuntime();
  const store = context.ASTER.learning.practiceEventStore;
  const db = {};
  const event = {
    id: 'practice-fail',
    date: '2026-12-14',
    occurredAt: '2026-12-14T12:00:00+09:00',
    subject: '英語',
    questionCount: 5,
    correctCount: 3,
    retryCount: 0,
    hintCount: 0,
    curriculumRefs: []
  };
  const result = store.appendPracticeEvent(db, event, () => false);
  assert.equal(result.saved, false);
  assert.equal(Object.prototype.hasOwnProperty.call(db, 'practiceEvents'), false);
});
