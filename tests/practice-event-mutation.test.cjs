'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  LearningMutationValidationError,
  createPracticeEventAppendTransform
} = require('../src/learning/practice-event-mutation');
const { MAX_PRACTICE_EVENTS } = require('../src/learning/practice-evidence');

const event = {
  id: 'practice-event-1',
  date: '2026-12-13',
  occurredAt: '2026-12-13T09:15:30.000Z',
  subject: '数学',
  questionCount: 10,
  correctCount: 7,
  retryCount: 2,
  hintCount: 1,
  curriculumRefs: [{
    curriculumId: 'math-book',
    unitId: 'functions',
    curriculumName: '数学',
    unitName: '関数'
  }],
  unitBreakdown: [{
    curriculumId: 'math-book',
    unitId: 'functions',
    questionCount: 10,
    correctCount: 7
  }]
};

test('creates a pure candidate from a legacy state without practiceEvents', () => {
  const state = {
    records: [{ id: 'record-1', minutes: 30, nested: { preserved: true } }],
    curricula: [{ id: 'math-book', subject: '数学', units: [{ id: 'functions' }] }]
  };
  const before = JSON.stringify(state);
  const built = createPracticeEventAppendTransform(event);

  assert.equal(built.valid, true);
  assert.equal(built.eventId, event.id);
  const candidate = built.transform(state);

  assert.equal(JSON.stringify(state), before);
  assert.equal(Object.hasOwn(state, 'practiceEvents'), false);
  assert.equal(candidate.practiceEvents.length, 1);
  assert.equal(candidate.practiceEvents[0].occurredAt, event.occurredAt);
  assert.deepEqual(candidate.practiceEvents[0].unitBreakdown, event.unitBreakdown);
  assert.notEqual(candidate, state);
  assert.notEqual(candidate.records, state.records);
  assert.notEqual(candidate.records[0], state.records[0]);
  assert.notEqual(candidate.records[0].nested, state.records[0].nested);
  assert.equal(Object.isFrozen(candidate), true);
  assert.equal(Object.isFrozen(candidate.records[0].nested), true);
  assert.equal(Object.isFrozen(candidate.practiceEvents[0].unitBreakdown[0]), true);
});

test('preserves existing validated events and appends exactly one new event', () => {
  const existing = { ...event, id: 'practice-event-old', date: '2026-12-12', occurredAt: '2026-12-12T09:15:30.000Z' };
  const state = {
    practiceEvents: [existing],
    records: [],
    curricula: [{ id: 'math-book', subject: '数学', units: [{ id: 'functions' }] }]
  };
  const built = createPracticeEventAppendTransform(event);
  const candidate = built.transform(state);

  assert.deepEqual(candidate.practiceEvents.map(row => row.id), [
    'practice-event-old',
    'practice-event-1'
  ]);
  assert.equal(state.practiceEvents.length, 1);
  assert.notEqual(candidate.practiceEvents, state.practiceEvents);
});

test('rejects duplicate event IDs without changing the source state', () => {
  const state = { practiceEvents: [{ ...event }], records: [] };
  const before = JSON.stringify(state);
  const built = createPracticeEventAppendTransform(event);

  assert.throws(
    () => built.transform(state),
    error => error instanceof LearningMutationValidationError &&
      error.code === 'duplicate-practice-event-id'
  );
  assert.equal(JSON.stringify(state), before);
});

test('fails closed on malformed existing event collections', () => {
  const malformed = { practiceEvents: [{ ...event, questionCount: 0 }] };
  const built = createPracticeEventAppendTransform({ ...event, id: 'new-event' });

  assert.throws(
    () => built.transform(malformed),
    error => error instanceof LearningMutationValidationError &&
      error.code === 'invalid-existing-practice-events'
  );
  assert.equal(malformed.practiceEvents[0].questionCount, 0);
});

test('rejects an event linked to a curriculum owned by another subject', () => {
  const state = {
    curricula: [{ id: 'math-book', subject: '英語', units: [{ id: 'functions' }] }],
    practiceEvents: []
  };
  const built = createPracticeEventAppendTransform(event);

  assert.throws(
    () => built.transform(state),
    error => error instanceof LearningMutationValidationError &&
      error.code === 'curriculum-subject-mismatch'
  );
  assert.deepEqual(state.practiceEvents, []);
});

test('rejects malformed event input before returning a transform', () => {
  const result = createPracticeEventAppendTransform({ ...event, occurredAt: 'not-a-time' });
  assert.equal(result.valid, false);
  assert.match(result.reason, /occurredAt/);
});

test('rejects non-JSON persisted state instead of silently dropping values', () => {
  const state = {
    records: [undefined],
    practiceEvents: [],
    curricula: [{ id: 'math-book', subject: '数学', units: [{ id: 'functions' }] }]
  };
  const built = createPracticeEventAppendTransform({ ...event, id: 'new-event' });

  assert.throws(
    () => built.transform(state),
    error => error instanceof LearningMutationValidationError &&
      error.code === 'non-json-value'
  );
  assert.equal(state.records.length, 1);
});

test('transform is deterministic and leaves mutation ID ownership to the caller', () => {
  const built = createPracticeEventAppendTransform(event);
  const state = { records: [], curricula: [{ id: 'math-book', subject: '数学', units: [{ id: 'functions' }] }] };
  const first = built.transform(state);
  const second = built.transform(state);

  assert.deepEqual(first, second);
  assert.equal(Object.hasOwn(built, 'mutationId'), false);
  assert.equal(built.eventId, 'practice-event-1');
});

test('rejects linked events when the referenced curriculum or unit is missing', () => {
  const built = createPracticeEventAppendTransform(event);
  assert.throws(
    () => built.transform({ curricula: [], practiceEvents: [] }),
    error => error instanceof LearningMutationValidationError && error.code === 'missing-curriculum'
  );
  assert.throws(
    () => built.transform({
      curricula: [{ id: 'math-book', subject: '数学', units: [] }],
      practiceEvents: []
    }),
    error => error instanceof LearningMutationValidationError && error.code === 'missing-curriculum-unit'
  );
  assert.throws(
    () => built.transform({ practiceEvents: [] }),
    error => error instanceof LearningMutationValidationError && error.code === 'missing-curricula'
  );
});

test('rejects non-enumerable properties and accessor properties instead of silently dropping them', () => {
  const nonEnumerable = { records: [], curricula: [{ id: 'math-book', subject: '数学', units: [{ id: 'functions' }] }] };
  Object.defineProperty(nonEnumerable, 'hidden', { value: 'not-json', enumerable: false });
  const built = createPracticeEventAppendTransform(event);
  assert.throws(
    () => built.transform(nonEnumerable),
    error => error instanceof LearningMutationValidationError && error.code === 'non-json-property'
  );

  const accessor = { records: [], curricula: [{ id: 'math-book', subject: '数学', units: [{ id: 'functions' }] }] };
  Object.defineProperty(accessor, 'secret', { enumerable: true, get() { return 'not-json'; } });
  assert.throws(
    () => built.transform(accessor),
    error => error instanceof LearningMutationValidationError && error.code === 'non-json-property'
  );
});

test('rejects extra named properties on arrays before JSON cloning', () => {
  const records = [];
  records.note = 'would be omitted by JSON.stringify';
  const state = {
    records,
    curricula: [{ id: 'math-book', subject: '数学', units: [{ id: 'functions' }] }]
  };
  const built = createPracticeEventAppendTransform(event);
  assert.throws(
    () => built.transform(state),
    error => error instanceof LearningMutationValidationError && error.code === 'array-extra-property'
  );
});

test('accepts ordinary arrays with multiple indexed elements and rejects sparse arrays', () => {
  const state = {
    records: [{ id: 'record-1' }, { id: 'record-2' }],
    curricula: [{
      id: 'math-book',
      subject: '数学',
      units: [{ id: 'functions' }, { id: 'statistics' }]
    }]
  };
  const built = createPracticeEventAppendTransform(event);
  const candidate = built.transform(state);
  assert.equal(candidate.records.length, 2);
  assert.equal(candidate.curricula[0].units.length, 2);

  const sparseRecords = [];
  sparseRecords.length = 2;
  sparseRecords[1] = { id: 'record-2' };
  assert.throws(
    () => built.transform({
      records: sparseRecords,
      curricula: state.curricula
    }),
    error => error instanceof LearningMutationValidationError && error.code === 'sparse-array'
  );
});


test('rejects async append at the canonical event cap before candidate creation', () => {
  const events = Array.from({ length: MAX_PRACTICE_EVENTS }, (_, index) => ({
    ...event,
    id: 'existing-event-' + index
  }));
  const state = {
    practiceEvents: events,
    records: [],
    curricula: [{ id: 'math-book', subject: '数学', units: [{ id: 'functions' }] }]
  };
  const originalCollection = state.practiceEvents;
  const originalLastId = originalCollection[originalCollection.length - 1].id;
  const before = JSON.stringify(state);
  const built = createPracticeEventAppendTransform({ ...event, id: 'event-at-cap' });

  assert.throws(
    () => built.transform(state),
    error => error instanceof LearningMutationValidationError &&
      error.code === 'practice-event-limit-reached'
  );
  assert.equal(state.practiceEvents, originalCollection);
  assert.equal(state.practiceEvents.length, MAX_PRACTICE_EVENTS);
  assert.equal(state.practiceEvents.at(-1).id, originalLastId);
  assert.equal(JSON.stringify(state), before);
});

test('allows async append below cap and reaches but does not exceed the canonical maximum', () => {
  const events = Array.from({ length: MAX_PRACTICE_EVENTS - 1 }, (_, index) => ({
    ...event,
    id: 'existing-event-' + index
  }));
  const state = {
    practiceEvents: events,
    records: [],
    curricula: [{ id: 'math-book', subject: '数学', units: [{ id: 'functions' }] }]
  };
  const built = createPracticeEventAppendTransform({ ...event, id: 'last-allowed-event' });
  const candidate = built.transform(state);

  assert.equal(candidate.practiceEvents.length, MAX_PRACTICE_EVENTS);
  assert.equal(candidate.practiceEvents.at(-1).id, 'last-allowed-event');
  assert.equal(state.practiceEvents.length, MAX_PRACTICE_EVENTS - 1);
});
