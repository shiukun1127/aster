const test = require('node:test');
const assert = require('node:assert/strict');
const { buildAsterDailyPlanPreview } = require('../src/learning/daily-plan-integration');

const today = '2026-12-13';

function fakePlanBuilder(candidates, existingTasks, availableMinutes, date) {
  const planned = new Set(existingTasks.filter(task => task && !task.done && task.date === date)
    .map(task => task.subject + '|' + task.title.toLowerCase()));
  let remaining = availableMinutes - existingTasks
    .filter(task => task && !task.done && task.date === date)
    .reduce((sum, task) => sum + (Number(task.minutes) || 0), 0);
  const tasks = [];
  for (const candidate of candidates) {
    const key = candidate.subject + '|' + candidate.title.toLowerCase();
    if (planned.has(key) || tasks.length >= 3 || remaining < 15) continue;
    const minutes = Math.min(25, remaining);
    tasks.push({ subject: candidate.subject, title: candidate.title, minutes });
    planned.add(key);
    remaining -= minutes;
  }
  return { tasks, plannedMinutes: tasks.reduce((sum, task) => sum + task.minutes, 0), remainingMinutes: remaining };
}

function practiceEvent() {
  const ref = { curriculumId: 'eng-book', unitId: 'relative', curriculumName: '英語長文', unitName: '関係詞' };
  return {
    id: 'practice-1', date: today, occurredAt: today + 'T09:15:30.000Z', subject: '英語',
    questionCount: 10, correctCount: 4, retryCount: 2, hintCount: 1,
    curriculumRefs: [ref],
    unitBreakdown: [{ curriculumId: ref.curriculumId, unitId: ref.unitId, questionCount: 10, correctCount: 4 }]
  };
}

test('adapts ASTER database collections and returns a preview without mutating data', () => {
  const db = {
    practiceEvents: [practiceEvent()],
    reviews: [{ id: 'review-1', subject: '日本史', title: '江戸幕府', dueDate: today, completed: false }],
    studyTasks: [],
    mockTargets: {},
    bosses: [],
    records: [{ date: today, minutes: 30, content: '英語長文', subject: '英語' }]
  };
  const before = JSON.stringify(db);
  const result = buildAsterDailyPlanPreview({
    db, today, availableMinutes: 50, planBuilder: fakePlanBuilder
  });

  assert.equal(result.valid, true);
  assert.equal(result.previewOnly, true);
  assert.equal(result.tasks.length, 2);
  assert.equal(result.tasks[0].recommendationSource, 'due-review');
  assert.equal(result.tasks[1].recommendationSource, 'practice');
  assert.equal(result.tasks[1].evidence.questionCount, 10);
  assert.equal(result.diagnostics.dataAvailability.practiceEvents, true);
  assert.equal(result.diagnostics.workload.actualMinutes, 30);
  assert.equal(JSON.stringify(db), before);
});

test('does not infer practice outcomes from free-text study records or curriculum links', () => {
  const db = {
    records: [{
      id: 'record-1', date: today, subject: '数学', content: '数学Ⅱ 微分 10問中4問正解',
      minutes: 40, curriculumRefs: [{ curriculumId: 'math', unitId: 'diff', unitName: '微分' }]
    }],
    reviews: [], studyTasks: [], bosses: [], mockTargets: {}
  };
  const result = buildAsterDailyPlanPreview({
    db, today, availableMinutes: 60, planBuilder: fakePlanBuilder
  });
  assert.equal(result.valid, true);
  assert.deepEqual(result.tasks, []);
  assert.equal(result.diagnostics.practice.recentSessionCount, 0);
  assert.equal(result.diagnostics.dataAvailability.practiceEvents, false);
});

test('keeps rest-day budget at zero and never adds a task', () => {
  const db = {
    practiceEvents: [practiceEvent()],
    reviews: [{ id: 'review-1', subject: '日本史', title: '江戸幕府', dueDate: today, completed: false }],
    studyTasks: [], mockTargets: {}, bosses: [], records: []
  };
  const result = buildAsterDailyPlanPreview({
    db, today, availableMinutes: 0,
    planBuilder: (candidates, existing, budget) => ({
      tasks: [], plannedMinutes: 0, remainingMinutes: budget
    })
  });
  assert.equal(result.valid, true);
  assert.deepEqual(result.tasks, []);
  assert.equal(result.previewOnly, true);
});

test('fails closed when practiceEvents is present but malformed', () => {
  for (const malformed of [{ invalid: true }, null, 'not-an-array']) {
    const db = {
      practiceEvents: malformed,
      reviews: [], studyTasks: [], mockTargets: {}, bosses: [], records: []
    };
    const before = JSON.stringify(db);
    const result = buildAsterDailyPlanPreview({
      db, today, availableMinutes: 60, planBuilder: fakePlanBuilder
    });

    assert.equal(result.valid, false);
    assert.equal(result.previewOnly, true);
    assert.equal(result.source, 'practice');
    assert.match(result.reason, /dense array/);
    assert.equal(JSON.stringify(db), before, 'invalid evidence must not be mutated or hidden');
  }
});

test('rejects missing planner and malformed database input without mutation', () => {
  assert.equal(buildAsterDailyPlanPreview({ db: [], today }).valid, false);
  const result = buildAsterDailyPlanPreview({ db: {}, today, availableMinutes: 60 });
  assert.equal(result.valid, false);
  assert.equal(result.previewOnly, true);
});
