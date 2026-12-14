'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { MAX_PRACTICE_EVENTS } = require('../src/learning/practice-evidence');
const {
  readPracticeEvents,
  appendPracticeEvent
} = require('../src/learning/practice-event-store');

const ref = { curriculumId: 'math-book', unitId: 'functions', curriculumName: '数学', unitName: '関数' };
const event = {
  id: 'practice-event-1',
  date: '2026-12-13',
  occurredAt: '2026-12-13T09:15:30.000Z',
  subject: '数学',
  questionCount: 10,
  correctCount: 7,
  retryCount: 2,
  hintCount: 1,
  curriculumRefs: [ref]
};

test('legacy database without practiceEvents reads as an empty collection without mutation', () => {
  const db = { records: [] };
  assert.deepEqual(readPracticeEvents(db), { valid: true, value: [] });
  assert.equal(Object.hasOwn(db, 'practiceEvents'), false);
});

test('successful append commits one normalized event and preserves explicit evidence', () => {
  const db = { records: [] };
  let saves = 0;
  const result = appendPracticeEvent(db, event, () => { saves++; return true; });
  assert.equal(result.saved, true);
  assert.equal(saves, 1);
  assert.equal(db.practiceEvents.length, 1);
  assert.equal(db.practiceEvents[0].occurredAt, event.occurredAt);
  assert.equal(db.practiceEvents[0].retryCount, 2);
  assert.equal(db.practiceEvents[0].hintCount, 1);
  assert.equal(result.eventId, event.id);
  assert.deepEqual(db.practiceEvents[0].curriculumRefs, [ref]);
  assert.equal(Object.isFrozen(db.practiceEvents), true);
  assert.equal(Object.isFrozen(db.practiceEvents[0]), true);
  assert.equal(Object.isFrozen(db.practiceEvents[0].curriculumRefs[0]), true);
  assert.notEqual(db.practiceEvents[0], event);
  assert.notEqual(db.practiceEvents[0].curriculumRefs[0], ref);
});

test('failed save restores the exact previous collection reference', () => {
  const previous = [{ ...event, id: 'older-event' }];
  const db = { practiceEvents: previous };
  const result = appendPracticeEvent(db, event, () => false);
  assert.deepEqual(result, { saved: false, reason: 'save-failed' });
  assert.equal(db.practiceEvents, previous);
  assert.equal(db.practiceEvents.length, 1);
});

test('failed first save removes the newly introduced collection property', () => {
  const db = { records: [] };
  const result = appendPracticeEvent(db, event, () => false);
  assert.equal(result.saved, false);
  assert.equal(Object.hasOwn(db, 'practiceEvents'), false);
});

test('thrown save restores prior state and reports failure', () => {
  const previous = [];
  const db = { practiceEvents: previous };
  const result = appendPracticeEvent(db, event, () => { throw new Error('quota exceeded'); });
  assert.equal(result.saved, false);
  assert.equal(result.reason, 'save-threw');
  assert.equal(db.practiceEvents, previous);
});

test('duplicate IDs are rejected before save and do not inflate the collection', () => {
  const existing = [{ ...event }];
  const db = { practiceEvents: existing };
  let saves = 0;
  const result = appendPracticeEvent(db, event, () => { saves++; return true; });
  assert.equal(result.saved, false);
  assert.equal(result.reason, 'duplicate-event-id');
  assert.equal(saves, 0);
  assert.equal(db.practiceEvents, existing);
});

test('malformed existing collections fail closed instead of being overwritten', () => {
  const malformed = [{ ...event, questionCount: 0 }];
  const db = { practiceEvents: malformed };
  let saves = 0;
  const result = appendPracticeEvent(db, event, () => { saves++; return true; });
  assert.equal(result.saved, false);
  assert.equal(result.reason, 'existing-practice-events-invalid');
  assert.equal(saves, 0);
  assert.equal(db.practiceEvents, malformed);
});

test('invalid event and missing save callback are rejected without mutation', () => {
  const db = { records: [] };
  assert.equal(appendPracticeEvent(db, { ...event, correctCount: 11 }, () => true).saved, false);
  assert.equal(appendPracticeEvent(db, event, null).saved, false);
  assert.equal(Object.hasOwn(db, 'practiceEvents'), false);
});

test('invalid timestamps are rejected and valid timezone offsets are preserved', () => {
  const db = { records: [] };
  const invalid = appendPracticeEvent(db, { ...event, occurredAt: '2026-02-30T12:00:00Z' }, () => true);
  assert.equal(invalid.saved, false);
  const offset = appendPracticeEvent(db, {
    ...event, id: 'practice-event-offset', occurredAt: '2026-12-13T18:15:30+09:00'
  }, () => true);
  assert.equal(offset.saved, true);
  assert.equal(db.practiceEvents[0].occurredAt, '2026-12-13T18:15:30+09:00');
});

test('event objects supplied by the caller are not retained by reference', () => {
  const db = { records: [] };
  const input = JSON.parse(JSON.stringify(event));
  appendPracticeEvent(db, input, () => true);
  input.curriculumRefs[0].unitName = 'changed';
  assert.equal(db.practiceEvents[0].curriculumRefs[0].unitName, '関数');
  assert.throws(() => { db.practiceEvents[0].questionCount = 99; }, TypeError);
  assert.throws(() => { db.practiceEvents.push({ ...event, id: 'forged' }); }, TypeError);
});

test('multiple appends remain immutable and survive JSON backup round-trip', () => {
  const db = { records: [] };
  let saves = 0;
  const first = appendPracticeEvent(db, event, () => { saves++; return true; });
  const second = appendPracticeEvent(db, {
    ...event,
    id: 'practice-event-2',
    date: '2026-12-14',
    occurredAt: '2026-12-14T09:15:30.000Z',
    questionCount: 4,
    correctCount: 3
  }, () => { saves++; return true; });

  assert.equal(first.saved, true);
  assert.equal(second.saved, true);
  assert.equal(saves, 2);
  assert.equal(db.practiceEvents.length, 2);
  assert.equal(Object.isFrozen(db.practiceEvents), true);

  const restored = JSON.parse(JSON.stringify({ practiceEvents: db.practiceEvents }));
  const validated = readPracticeEvents(restored);
  assert.equal(validated.valid, true);
  assert.equal(validated.value.length, 2);
  assert.deepEqual(validated.value.map(row => row.id), ['practice-event-1', 'practice-event-2']);
  assert.equal(validated.value[1].occurredAt, '2026-12-14T09:15:30.000Z');
});


test('append rejects at the shared event cap before saving and preserves existing history', () => {
  const existing = Array.from({ length: MAX_PRACTICE_EVENTS }, (_, index) => ({
    ...event,
    id: 'practice-event-cap-' + index
  }));
  const db = { practiceEvents: existing };
  let saves = 0;

  const result = appendPracticeEvent(db, {
    ...event,
    id: 'practice-event-over-cap'
  }, () => { saves++; return true; });

  assert.deepEqual(result, {
    saved: false,
    reason: 'practice-event-limit-reached'
  });
  assert.equal(saves, 0);
  assert.equal(db.practiceEvents, existing);
  assert.equal(db.practiceEvents.length, MAX_PRACTICE_EVENTS);
  assert.equal(db.practiceEvents[0].id, 'practice-event-cap-0');
  assert.equal(db.practiceEvents[MAX_PRACTICE_EVENTS - 1].id,
    'practice-event-cap-' + (MAX_PRACTICE_EVENTS - 1));
});
