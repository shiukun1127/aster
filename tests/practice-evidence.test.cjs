const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const evidence = require('../src/learning/practice-evidence.js');

function event(overrides = {}) {
  return {
    id: 'practice-1',
    date: '2026-12-14',
    occurredAt: '2026-12-14T10:00:00.000Z',
    subject: '英語',
    questionCount: 3,
    correctCount: 2,
    retryCount: 1,
    hintCount: 0,
    curriculumRefs: [],
    ...overrides,
  };
}

test('accepts a canonical event and returns a detached normalized snapshot', () => {
  const input = event({ curriculumRefs: [{ curriculumId: 'english', unitId: 'unit-1', unitName: '長文' }] });
  const result = evidence.validatePracticeEvent(input);
  assert.equal(result.valid, true);
  assert.deepEqual(result.value, input);
  assert.notEqual(result.value, input);
  assert.notEqual(result.value.curriculumRefs, input.curriculumRefs);
  result.value.curriculumRefs[0].unitName = 'changed';
  assert.equal(input.curriculumRefs[0].unitName, '長文');
});

test('accepts ordinary objects created in another JavaScript realm', () => {
  const crossRealm = vm.runInNewContext('({ ...' + JSON.stringify(event()) + ' })');
  assert.equal(evidence.validatePracticeEvent(crossRealm).valid, true);
});

test('rejects unknown keys, arrays, and non-record event values', () => {
  for (const value of [null, [], 'event', event({ unexpected: true })]) {
    assert.equal(evidence.validatePracticeEvent(value).valid, false);
  }
});

test('requires a real calendar date and a matching timezone-qualified timestamp', () => {
  for (const value of [
    event({ date: '2026-02-30' }),
    event({ occurredAt: '2026-12-14T10:00:00' }),
    event({ occurredAt: '2026-12-15T10:00:00Z' }),
    event({ occurredAt: '2026-12-14T10:00:00+14:01' }),
  ]) assert.equal(evidence.validatePracticeEvent(value).valid, false);
  assert.equal(evidence.validatePracticeEvent(event({ occurredAt: '2026-12-14T10:00:00+14:00' })).valid, true);
});

test('enforces canonical subjects and safe integer question counters', () => {
  for (const value of [
    event({ subject: ' 英語' }),
    event({ subject: '物理' }),
    event({ questionCount: 0 }),
    event({ questionCount: 1.5 }),
    event({ questionCount: Number.MAX_SAFE_INTEGER + 1 }),
    event({ correctCount: 4 }),
    event({ retryCount: -1 }),
    event({ hintCount: 1.2 }),
  ]) assert.equal(evidence.validatePracticeEvent(value).valid, false);
});

test('rejects malformed and duplicate curriculum/unit references', () => {
  const ref = { curriculumId: 'english', unitId: 'unit-1' };
  assert.equal(evidence.validatePracticeEvent(event({ curriculumRefs: [ref, ref] })).valid, false);
  assert.equal(evidence.validatePracticeEvent(event({ curriculumRefs: [{ curriculumId: '', unitId: 'unit-1' }] })).valid, false);
  assert.equal(evidence.validatePracticeEvent(event({ curriculumRefs: [{ ...ref, unknown: true }] })).valid, false);
  assert.equal(evidence.validatePracticeEvent(event({ curriculumRefs: Array(101).fill(ref) })).valid, false);
});

test('rejects sparse reference arrays and arrays with extra properties', () => {
  const sparse = [];
  sparse.length = 1;
  const extra = [];
  extra.push({ curriculumId: 'english', unitId: 'unit-1' });
  extra.note = 'not allowed';
  assert.equal(evidence.validatePracticeEvent(event({ curriculumRefs: sparse })).valid, false);
  assert.equal(evidence.validatePracticeEvent(event({ curriculumRefs: extra })).valid, false);
});

test('requires unit breakdown rows to cover linked units and reconcile totals', () => {
  const refs = [
    { curriculumId: 'english', unitId: 'unit-1' },
    { curriculumId: 'english', unitId: 'unit-2' },
  ];
  const breakdown = [
    { curriculumId: 'english', unitId: 'unit-1', questionCount: 2, correctCount: 1 },
    { curriculumId: 'english', unitId: 'unit-2', questionCount: 1, correctCount: 1 },
  ];
  assert.equal(evidence.validatePracticeEvent(event({ curriculumRefs: refs, unitBreakdown: breakdown })).valid, true);
  assert.equal(evidence.validatePracticeEvent(event({ curriculumRefs: refs, unitBreakdown: [breakdown[0]] })).valid, false);
  assert.equal(evidence.validatePracticeEvent(event({ curriculumRefs: refs, unitBreakdown: [breakdown[0], { ...breakdown[1], correctCount: 0 }] })).valid, false);
  assert.equal(evidence.validatePracticeEvent(event({ curriculumRefs: refs, unitBreakdown: [breakdown[0], { ...breakdown[1], unitId: 'other' }] })).valid, false);
});

test('validates event collections atomically and rejects duplicate event IDs', () => {
  assert.equal(evidence.validatePracticeEvents([event(), event({ id: 'practice-2' })]).valid, true);
  assert.equal(evidence.validatePracticeEvents([event(), event()]).valid, false);
  assert.equal(evidence.validatePracticeEvents([event(), { id: 'broken' }]).valid, false);
});

test('rejects sparse event collections and collections with extra properties', () => {
  const sparse = [];
  sparse.length = 1;
  const extra = [event()];
  extra.metadata = true;
  assert.equal(evidence.validatePracticeEvents(sparse).valid, false);
  assert.equal(evidence.validatePracticeEvents(extra).valid, false);
});

test('enforces the event cap without silently dropping history', () => {
  const atCap = Array.from({ length: evidence.MAX_PRACTICE_EVENTS }, (_, index) => event({ id: 'event-' + index }));
  const overCap = [...atCap, event({ id: 'event-over-cap' })];
  assert.equal(evidence.validatePracticeEvents(atCap).valid, true);
  const rejected = evidence.validatePracticeEvents(overCap);
  assert.equal(rejected.valid, false);
  assert.match(rejected.reason, /10000/);
});

test('summarizes session totals and only explicit per-unit accuracy', () => {
  const linked = event({
    curriculumRefs: [{ curriculumId: 'english', unitId: 'unit-1' }],
    unitBreakdown: [{ curriculumId: 'english', unitId: 'unit-1', questionCount: 3, correctCount: 2 }],
  });
  const unscored = event({ id: 'practice-2', questionCount: 2, correctCount: 1 });
  const summary = evidence.summarizePracticeEvidence([linked, unscored]);
  assert.equal(summary.valid, true);
  assert.deepEqual(summary.sessionSummary, { sessionCount: 2, questionCount: 5, correctCount: 3, retryCount: 2, hintCount: 0 });
  assert.equal(summary.units.length, 1);
  assert.equal(summary.units[0].accuracy, 2 / 3);
  assert.equal(evidence.summarizePracticeEvidence([event(), event()]).valid, false);
});
