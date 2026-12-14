'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('browser-loaded learning modules append evidence and expose a read-only recommendation preview', () => {
  const context = vm.createContext({});
  context.globalThis = context;

  for (const file of [
    'practice-evidence.js',
    'practice-event-store.js',
    'daily-recommendations.js',
    'daily-plan-integration.js'
  ]) {
    const source = fs.readFileSync(
      path.join(__dirname, '..', 'src', 'learning', file),
      'utf8'
    );
    vm.runInContext(source, context, { filename: file });
  }

  const learning = context.ASTER.learning;
  assert.equal(typeof learning.practiceEventStore.appendPracticeEvent, 'function');
  assert.equal(typeof learning.dailyPlanIntegration.buildAsterDailyPlanPreview, 'function');

  const event = {
    id: 'browser-runtime-practice-1',
    date: '2026-12-14',
    occurredAt: '2026-12-14T09:15:30+09:00',
    subject: '数学',
    questionCount: 10,
    correctCount: 4,
    retryCount: 2,
    hintCount: 1,
    curriculumRefs: [{ curriculumId: 'math-core', unitId: 'derivatives', curriculumName: '数学Ⅱ', unitName: '微分法' }],
    unitBreakdown: [{ curriculumId: 'math-core', unitId: 'derivatives', questionCount: 10, correctCount: 4 }]
  };
  const db = {
    records: [{ id: 'record-1', date: '2026-12-14', subject: '数学', minutes: 30, content: '微分' }],
    studyTasks: [],
    reviews: [],
    practiceEvents: [],
    mockTargets: {},
    bosses: []
  };

  const appended = learning.practiceEventStore.appendPracticeEvent(db, event, () => true);
  assert.equal(appended.saved, true);
  assert.equal(db.practiceEvents.length, 1);

  const beforePreview = JSON.stringify(db);
  const preview = learning.dailyPlanIntegration.buildAsterDailyPlanPreview({
    db,
    today: '2026-12-14',
    availableMinutes: 60,
    planBuilder: (candidates, existingTasks, availableMinutes) => {
      const tasks = candidates.slice(0, 2).map(candidate => ({
        subject: candidate.subject,
        title: candidate.title,
        minutes: Math.min(25, availableMinutes)
      }));
      const plannedMinutes = tasks.reduce((sum, task) => sum + task.minutes, 0);
      return { tasks, plannedMinutes, remainingMinutes: Math.max(0, availableMinutes - plannedMinutes) };
    }
  });

  assert.equal(preview.valid, true);
  assert.equal(preview.previewOnly, true);
  assert.equal(preview.diagnostics.dataAvailability.practiceEvents, true);
  assert.ok(preview.tasks.some(task => task.recommendationSource === 'practice'), 'unit-linked practice evidence should reach the preview');
  assert.equal(JSON.stringify(db), beforePreview, 'preview must not create or overwrite tasks');
});
