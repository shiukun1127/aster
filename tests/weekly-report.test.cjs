'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildWeeklyLearningReport } = require('../src/learning/weekly-report');

const range = { from: '2026-12-07', to: '2026-12-13' };

test('counts review actions by history event date, not terminal completed state or current dueDate', () => {
  const result = buildWeeklyLearningReport({
    ...range,
    reviews: [
      { id: 'multi', completed: true, dueDate: '2026-12-30', history: [
        { date: '2026-12-08', dueDate: '2026-12-08', outcome: 'recalled' },
        { date: '2026-12-12', dueDate: '2026-12-11', outcome: 'partial' }
      ] },
      { id: 'active', completed: false, dueDate: '2026-12-13', history: [] },
      { id: 'empty-history-completed', completed: true, dueDate: '2026-12-09', history: [] }
    ]
  });
  assert.equal(result.completedReviewActionCount, 2);
  assert.equal(result.completedReviewItemCount, 1);
  assert.equal(result.dueReviewOccurrenceCount, 3);
});

test('deduplicates only history events that share an explicit event ID', () => {
  const event = { id: 'event-1', date: '2026-12-10', dueDate: '2026-12-10', outcome: 'recalled' };
  const result = buildWeeklyLearningReport({
    ...range,
    reviews: [{ id: 'r1', completed: false, dueDate: '2026-12-20', history: [event, { ...event },
      { date: '2026-12-11', dueDate: '2026-12-11', outcome: 'partial' }] }]
  });
  assert.equal(result.completedReviewActionCount, 2);
  assert.equal(result.completedReviewItemCount, 1);
  assert.equal(result.dueReviewOccurrenceCount, 2);
});

test('preserves separate same-day legacy completion entries without event IDs', () => {
  const event = { date: '2026-12-10', dueDate: '2026-12-10', outcome: 'recalled' };
  const result = buildWeeklyLearningReport({
    ...range,
    reviews: [{ id: 'r-same-day', history: [{ ...event }, { ...event }] }]
  });
  assert.equal(result.completedReviewActionCount, 2);
  assert.equal(result.completedReviewItemCount, 1);
  assert.equal(result.dueReviewOccurrenceCount, 1);
});

test('review identity namespaces cannot collide between explicit IDs and legacy array positions', () => {
  const result = buildWeeklyLearningReport({
    ...range,
    reviews: [
      { id: 'legacy-review-1', history: [{ id: 'same-event', date: '2026-12-10', dueDate: '2026-12-10' }] },
      { history: [{ id: 'same-event', date: '2026-12-10', dueDate: '2026-12-10' }] }
    ]
  });
  assert.equal(result.completedReviewActionCount, 2);
  assert.equal(result.completedReviewItemCount, 1);
  assert.equal(result.dueReviewOccurrenceCount, 2);
});

test('explicit event IDs cannot collide with legacy history array positions', () => {
  const result = buildWeeklyLearningReport({
    ...range,
    reviews: [{
      id: 'r-event-identity',
      history: [
        { id: 'other', date: '2026-12-09', dueDate: '2026-12-09' },
        { id: 'legacy-event-1', date: '2026-12-10', dueDate: '2026-12-10' },
        { date: '2026-12-10', dueDate: '2026-12-10' }
      ]
    }]
  });
  assert.equal(result.completedReviewActionCount, 3);
  assert.equal(result.completedReviewItemCount, 1);
  assert.equal(result.dueReviewOccurrenceCount, 2);
});

test('excludes events outside the inclusive period and preserves legacy events without dueDate', () => {
  const result = buildWeeklyLearningReport({
    ...range,
    reviews: [{ id: 'legacy', history: [
      { date: '2026-12-06' },
      { date: '2026-12-07' },
      { date: '2026-12-13' },
      { date: '2026-12-14', dueDate: '2026-12-13' }
    ] }]
  });
  assert.equal(result.completedReviewActionCount, 2);
  assert.equal(result.reviewEventsMissingDueDate, 2);
  assert.equal(result.dueReviewOccurrenceCount, 0);
});

test('counts due occurrences from historical snapshots and active current due dates', () => {
  const result = buildWeeklyLearningReport({
    ...range,
    reviews: [
      { id: 'done', completed: true, dueDate: '2026-12-30', history: [
        { date: '2026-12-12', dueDate: '2026-12-09' },
        { date: '2026-12-12', dueDate: '2026-12-09' },
        { date: '2026-12-13', dueDate: '2026-12-13' }
      ] },
      { id: 'pending', completed: false, dueDate: '2026-12-13', history: [] },
      { id: 'overdue-now', completed: false, dueDate: '2026-12-06', history: [] }
    ]
  });
  assert.equal(result.dueReviewOccurrenceCount, 3);
});

test('weekly record and task metrics stay separate and ignore invalid minutes', () => {
  const result = buildWeeklyLearningReport({
    ...range,
    records: [
      { date: '2026-12-07', subject: '英語', minutes: 45 },
      { date: '2026-12-13', subject: '数学', minutes: 30 },
      { date: '2026-12-14', subject: '英語', minutes: 90 },
      { date: '2026-12-12', subject: '英語', minutes: -5 }
    ],
    studyTasks: [
      { date: '2026-12-07', done: true },
      { date: '2026-12-13', done: false },
      { date: '2026-12-14', done: true }
    ]
  });
  assert.equal(result.studyMinutes, 75);
  assert.equal(result.studyRecordCount, 3);
  assert.equal(result.studiedDayCount, 2);
  assert.equal(result.plannedTaskCount, 2);
  assert.equal(result.completedTaskCount, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(result.subjectMinutes)), { '英語': 45, '数学': 30 });
});

test('empty data returns zeroed metrics and invalid date ranges are rejected', () => {
  const result = buildWeeklyLearningReport({ ...range });
  assert.equal(result.completedReviewActionCount, 0);
  assert.equal(result.dueReviewOccurrenceCount, 0);
  assert.equal(result.studyMinutes, 0);
  assert.throws(() => buildWeeklyLearningReport({ from: '2026-12-14', to: '2026-12-13' }), TypeError);
});
