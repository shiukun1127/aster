'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validatePracticeEvent,
  validatePracticeEvents,
  summarizePracticeEvidence
} = require('../src/learning/practice-evidence');

const refA = { curriculumId: 'book-a', unitId: 'unit-1', curriculumName: 'Book A', unitName: 'Unit 1' };
const refB = { curriculumId: 'book-a', unitId: 'unit-2', curriculumName: 'Book A', unitName: 'Unit 2' };
const base = {
  id: 'practice-1',
  date: '2026-12-13',
  occurredAt: '2026-12-13T09:15:30.000Z',
  subject: '数学',
  questionCount: 10,
  correctCount: 7,
  retryCount: 2,
  hintCount: 1,
  curriculumRefs: [refA]
};

test('accepts a valid linked session while preserving retries and hint counts', () => {
  const result = validatePracticeEvent(base);
  assert.equal(result.valid, true);
  assert.equal(result.value.retryCount, 2);
  assert.equal(result.value.hintCount, 1);
  assert.deepEqual(result.value.curriculumRefs, [refA]);
});

test('rejects zero questions, fractional counts, negative values and impossible correctness', () => {
  for (const patch of [
    { questionCount: 0 },
    { questionCount: 2.5 },
    { correctCount: 11 },
    { correctCount: -1 },
    { retryCount: -1 },
    { hintCount: 1.2 }
  ]) {
    assert.equal(validatePracticeEvent({ ...base, ...patch }).valid, false);
  }
});

test('rejects invalid dates, missing identity, malformed references and duplicate refs', () => {
  assert.equal(validatePracticeEvent({ ...base, date: '2026-02-30' }).valid, false);
  assert.equal(validatePracticeEvent({ ...base, id: '' }).valid, false);
  assert.equal(validatePracticeEvent({ ...base, curriculumRefs: [{ curriculumId: 'book-a' }] }).valid, false);
  assert.equal(validatePracticeEvent({ ...base, curriculumRefs: [refA, refA] }).valid, false);
});

test('an unlinked practice session remains valid and does not fabricate unit attribution', () => {
  const result = summarizePracticeEvidence([{ ...base, curriculumRefs: [] }]);
  assert.equal(result.valid, true);
  assert.equal(result.units.length, 0);
  assert.equal(result.sessionSummary.sessionCount, 1);
  assert.equal(result.sessionSummary.questionCount, 10);
});

test('a multi-unit session without explicit breakdown is valid but contributes no unit accuracy', () => {
  const result = summarizePracticeEvidence([{ ...base, curriculumRefs: [refA, refB] }]);
  assert.equal(result.valid, true);
  assert.equal(result.units.length, 0);
});

test('explicit per-unit breakdown must cover linked units and exactly reconcile session totals', () => {
  const valid = validatePracticeEvent({
    ...base,
    curriculumRefs: [refA, refB],
    unitBreakdown: [
      { curriculumId: 'book-a', unitId: 'unit-1', questionCount: 6, correctCount: 4 },
      { curriculumId: 'book-a', unitId: 'unit-2', questionCount: 4, correctCount: 3 }
    ]
  });
  assert.equal(valid.valid, true);
  assert.equal(validatePracticeEvent({
    ...base,
    curriculumRefs: [refA, refB],
    unitBreakdown: [{ curriculumId: 'book-a', unitId: 'unit-1', questionCount: 10, correctCount: 7 }]
  }).valid, false);
  assert.equal(validatePracticeEvent({
    ...base,
    curriculumRefs: [refA, refB],
    unitBreakdown: [
      { curriculumId: 'book-a', unitId: 'unit-1', questionCount: 6, correctCount: 4 },
      { curriculumId: 'book-a', unitId: 'unit-2', questionCount: 4, correctCount: 2 }
    ]
  }).valid, false);
});

test('unit summaries aggregate only explicit breakdowns with sample size and latest date', () => {
  const result = summarizePracticeEvidence([
    {
      ...base,
      unitBreakdown: [{ curriculumId: 'book-a', unitId: 'unit-1', questionCount: 10, correctCount: 7 }]
    },
    {
      ...base,
      id: 'practice-2',
      date: '2026-12-14',
      occurredAt: '2026-12-14T09:15:30.000Z',
      questionCount: 5,
      correctCount: 4,
      retryCount: 1,
      hintCount: 0,
      unitBreakdown: [{ curriculumId: 'book-a', unitId: 'unit-1', questionCount: 5, correctCount: 4 }]
    }
  ]);
  assert.equal(result.valid, true);
  assert.equal(result.units.length, 1);
  assert.equal(result.units[0].questionCount, 15);
  assert.equal(result.units[0].correctCount, 11);
  assert.equal(result.units[0].sessionCount, 2);
  assert.equal(result.units[0].accuracy, 11 / 15);
  assert.equal(result.units[0].retryCount, undefined);
  assert.equal(result.units[0].hintCount, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(result.sessionSummary)), {
    sessionCount: 2, questionCount: 15, correctCount: 11, retryCount: 3, hintCount: 1
  });
  assert.equal(result.units[0].latestDate, '2026-12-14');
});

test('stable unit-pair identity cannot collide when IDs contain separators', () => {
  const left = { curriculumId: 'book::part', unitId: 'chapter' };
  const right = { curriculumId: 'book', unitId: 'part::chapter' };
  const result = validatePracticeEvent({
    ...base,
    curriculumRefs: [left, right]
  });
  assert.equal(result.valid, true);
  const summary = summarizePracticeEvidence([{
    ...base,
    curriculumRefs: [left, right],
    unitBreakdown: [
      { ...left, questionCount: 4, correctCount: 3 },
      { ...right, questionCount: 6, correctCount: 4 }
    ]
  }]);
  assert.equal(summary.valid, true);
  assert.equal(summary.units.length, 2);
});

test('rejects duplicate event IDs on import instead of inflating analysis', () => {
  const result = validatePracticeEvents([base, { ...base }]);
  assert.equal(result.valid, false);
  assert.match(result.reason, /duplicate/);
});

test('legacy missing practice data remains an empty valid collection', () => {
  assert.deepEqual(validatePracticeEvents([]), { valid: true, value: [] });
});

test('validator does not mutate caller-owned event data', () => {
  const event = JSON.parse(JSON.stringify(base));
  const before = JSON.stringify(event);
  validatePracticeEvent(event);
  assert.equal(JSON.stringify(event), before);
});

test('requires a valid timezone-qualified occurrence timestamp matching the event date', () => {
  assert.equal(validatePracticeEvent({ ...base, occurredAt: undefined }).valid, false);
  assert.equal(validatePracticeEvent({ ...base, occurredAt: '2026-02-30T12:00:00Z' }).valid, false);
  assert.equal(validatePracticeEvent({ ...base, date: '2026-12-14' }).valid, false);
  assert.equal(validatePracticeEvent({ ...base, occurredAt: '2026-12-13T09:15:30' }).valid, false);
});

test('rejects whitespace-only event, subject and curriculum identifiers', () => {
  assert.equal(validatePracticeEvent({ ...base, id: '   ' }).valid, false);
  assert.equal(validatePracticeEvent({ ...base, subject: '   ' }).valid, false);
  assert.equal(validatePracticeEvent({
    ...base, curriculumRefs: [{ curriculumId: 'book-a', unitId: '   ' }]
  }).valid, false);
  assert.equal(validatePracticeEvent({
    ...base, curriculumRefs: [{ curriculumId: '   ', unitId: 'unit-1' }]
  }).valid, false);
});
