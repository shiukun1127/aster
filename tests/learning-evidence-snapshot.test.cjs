'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildLearningEvidenceSnapshot } = require('../src/learning/learning-evidence-snapshot');

const curricula = [{
  id: 'book-a', name: '英語長文', subject: '英語',
  units: [
    { id: 'unit-1', name: '関係詞', done: false },
    { id: 'unit-2', name: '仮定法', done: true }
  ]
}];

function snapshot({ records = [], reviews = [], bosses = [], today = '2026-12-13', books = curricula } = {}) {
  return buildLearningEvidenceSnapshot(records, reviews, books, bosses, today);
}

test('a checked unit without linked evidence remains data insufficient', () => {
  const result = snapshot();
  const unit = result.units.find(row => row.unitId === 'unit-2');
  assert.equal(unit.unitChecked, true);
  assert.equal(unit.status, 'data_insufficient');
  assert.equal(unit.recordCount, 0);
  assert.equal(unit.reviewCount, 0);
});

test('study time is reported separately and never upgrades a unit to mastery', () => {
  const result = snapshot({
    records: [{
      id: 'record-1', date: '2026-12-12', subject: '英語',
      minutes: 180, curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }]
    }]
  });
  const unit = result.units.find(row => row.unitId === 'unit-1');
  assert.equal(unit.status, 'learning');
  assert.equal(unit.studyMinutes, 180);
  assert.equal(unit.recordCount, 1);
  assert.equal(unit.reviewCount, 0);
});

test('only same-subject completed review events contribute to unit evidence', () => {
  const reviews = [{
    id: 'review-1',
    history: [
      { date: '2026-12-01', subject: '英語', outcome: 'recalled', curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }] },
      { date: '2026-12-10', subject: '英語', outcome: 'recalled', curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }] }
    ]
  }];
  const unit = snapshot({ reviews }).units.find(row => row.unitId === 'unit-1');
  assert.equal(unit.status, 'recall_pattern');
  assert.equal(unit.reviewCount, 2);
  assert.equal(unit.outcomeCounts.recalled, 2);
  assert.equal(unit.recalledDays30, 2);
});

test('a recent hint-assisted or not-recalled outcome makes the unit need review', () => {
  for (const outcome of ['partial', 'not_recalled']) {
    const result = snapshot({
      reviews: [{
        id: 'review-1',
        history: [{
          date: '2026-12-12', subject: '英語', outcome,
          curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }]
        }]
      }]
    });
    assert.equal(result.units.find(row => row.unitId === 'unit-1').status, 'needs_review');
  }
});

test('evidence older than 30 days is marked stale without deleting its history', () => {
  const result = snapshot({
    records: [{
      id: 'old-record', date: '2026-11-01', subject: '英語', minutes: 60,
      curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }]
    }]
  });
  const unit = result.units.find(row => row.unitId === 'unit-1');
  assert.equal(unit.status, 'stale');
  assert.equal(unit.recordCount, 1);
  assert.equal(unit.studyMinutes, 60);
  assert.equal(unit.latestEvidenceDate, '2026-11-01');
});

test('a mismatched record subject is excluded and reported without mutating history', () => {
  const record = {
    id: 'record-mismatch', date: '2026-12-12', subject: '日本史', minutes: 90,
    curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }]
  };
  const before = JSON.stringify(record);
  const result = snapshot({ records: [record] });
  const unit = result.units.find(row => row.unitId === 'unit-1');
  assert.equal(unit.recordCount, 0);
  assert.equal(unit.studyMinutes, 0);
  assert.equal(unit.status, 'data_insufficient');
  assert.equal(result.integrityWarningCount, 1);
  assert.equal(result.integrityWarnings[0].type, 'record');
  assert.equal(result.integrityWarnings[0].sourceSubject, '日本史');
  assert.equal(JSON.stringify(record), before);
});

test('a mismatched review-event subject is excluded and reported', () => {
  const result = snapshot({
    reviews: [{
      id: 'review-mismatch',
      history: [{
        date: '2026-12-12', subject: '日本史', outcome: 'recalled',
        curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }]
      }]
    }]
  });
  const unit = result.units.find(row => row.unitId === 'unit-1');
  assert.equal(unit.reviewCount, 0);
  assert.equal(unit.status, 'data_insufficient');
  assert.equal(result.integrityWarningCount, 1);
  assert.equal(result.integrityWarnings[0].type, 'review-event');
});

test('a multi-subject record allocates evidence only to refs matching its own subject', () => {
  const books = [
    { id: 'english-book', name: '英語', subject: '英語', units: [{ id: 'english-unit', name: '長文' }] },
    { id: 'history-book', name: '日本史', subject: '日本史', units: [{ id: 'history-unit', name: '近世' }] }
  ];
  const result = buildLearningEvidenceSnapshot([{
    id: 'cross-subject-record', date: '2026-12-12', subject: '英語', minutes: 75,
    curriculumRefs: [
      { curriculumId: 'english-book', unitId: 'english-unit' },
      { curriculumId: 'history-book', unitId: 'history-unit' }
    ]
  }], [], books, [], '2026-12-13');

  const english = result.subjects.find(row => row.subject === '英語');
  const history = result.subjects.find(row => row.subject === '日本史');
  assert.equal(result.units.find(row => row.unitId === 'english-unit').studyMinutes, 75);
  assert.equal(result.units.find(row => row.unitId === 'history-unit').studyMinutes, 0);
  assert.equal(english.studyMinutes, 75);
  assert.equal(english.recordCount, 1);
  assert.equal(history.studyMinutes, 0);
  assert.equal(history.recordCount, 0);
  assert.equal(result.integrityWarningCount, 1);
});

test('one same-subject record linked to multiple units is counted once in the subject total', () => {
  const result = snapshot({
    records: [{
      id: 'shared-record', date: '2026-12-12', subject: '英語', minutes: 45,
      curriculumRefs: [
        { curriculumId: 'book-a', unitId: 'unit-1' },
        { curriculumId: 'book-a', unitId: 'unit-2' }
      ]
    }]
  });
  const english = result.subjects.find(row => row.subject === '英語');
  assert.equal(english.recordCount, 1);
  assert.equal(english.studyMinutes, 45);
  assert.equal(result.units.find(row => row.unitId === 'unit-1').studyMinutes, 45);
  assert.equal(result.units.find(row => row.unitId === 'unit-2').studyMinutes, 45);
});

test('tuple identities remain collision-safe for separator-bearing IDs', () => {
  const books = [
    { id: 'a::b', subject: '英語', units: [{ id: 'c', name: 'A' }] },
    { id: 'a', subject: '日本史', units: [{ id: 'b::c', name: 'B' }] }
  ];
  const result = buildLearningEvidenceSnapshot([{
    id: 'tuple-record', date: '2026-12-12', subject: '英語', minutes: 30,
    curriculumRefs: [
      { curriculumId: 'a::b', unitId: 'c' },
      { curriculumId: 'a', unitId: 'b::c' }
    ]
  }], [], books, [], '2026-12-13');
  assert.equal(result.units.find(row => row.curriculumId === 'a::b').studyMinutes, 30);
  assert.equal(result.units.find(row => row.curriculumId === 'a').studyMinutes, 0);
  assert.equal(result.integrityWarningCount, 1);
});

test('duplicate history entries count once and a valid multi-unit event appears on each linked unit', () => {
  const refs = [
    { curriculumId: 'book-a', unitId: 'unit-1' },
    { curriculumId: 'book-a', unitId: 'unit-2' }
  ];
  const event = { date: '2026-12-12', subject: '英語', dueDate: '2026-12-12', outcome: 'recalled', curriculumRefs: refs };
  const result = snapshot({ reviews: [{ id: 'review-1', history: [event, { ...event }] }] });
  assert.equal(result.units.find(row => row.unitId === 'unit-1').reviewCount, 1);
  assert.equal(result.units.find(row => row.unitId === 'unit-2').reviewCount, 1);
  assert.equal(result.subjects.find(row => row.subject === '英語').reviewCount, 1);
});

test('mock scores remain subject-level evidence and are not copied onto units', () => {
  const result = snapshot({
    bosses: [{ id: 'mock-1', name: '12月模試', date: '2026-12-08', subjectScores: { 英語: 76 } }]
  });
  assert.equal(result.units.find(row => row.unitId === 'unit-1').status, 'data_insufficient');
  assert.deepEqual(
    JSON.parse(JSON.stringify(result.subjects.find(row => row.subject === '英語').latestMock)),
    { date: '2026-12-08', name: '12月模試', score: 76 }
  );
});

test('unlinked legacy records and review titles are never guessed into a unit', () => {
  const result = snapshot({
    records: [{ id: 'legacy', date: '2026-12-12', subject: '英語', content: '英語長文 関係詞', minutes: 90 }],
    reviews: [{ id: 'legacy-review', title: '英語長文 関係詞', history: [{ date: '2026-12-12', outcome: 'recalled' }] }]
  });
  assert.equal(result.units.find(row => row.unitId === 'unit-1').status, 'data_insufficient');
  assert.equal(result.subjects.find(row => row.subject === '英語').recordCount, 0);
});

test('invalid dates do not become evidence or age anchors', () => {
  const result = snapshot({
    records: [{
      id: 'invalid-date', date: '2026-02-30', subject: '英語', minutes: 10,
      curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }]
    }]
  });
  const unit = result.units.find(row => row.unitId === 'unit-1');
  assert.equal(unit.latestStudyDate, null);
  assert.equal(unit.latestEvidenceDate, null);
  assert.equal(unit.status, 'learning');
});

test('missing subject on legacy review events fails closed with an integrity warning', () => {
  const result = snapshot({
    reviews: [{
      id: 'legacy-review',
      history: [{
        date: '2026-12-12', outcome: 'recalled',
        curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }]
      }]
    }]
  });
  assert.equal(result.units.find(row => row.unitId === 'unit-1').reviewCount, 0);
  assert.equal(result.integrityWarningCount, 1);
});

test('missing subject on a legacy record fails closed with an integrity warning', () => {
  const result = snapshot({
    records: [{
      id: 'legacy-record',
      date: '2026-12-12',
      minutes: 30,
      curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }]
    }]
  });
  const unit = result.units.find(row => row.unitId === 'unit-1');
  assert.equal(unit.recordCount, 0);
  assert.equal(unit.studyMinutes, 0);
  assert.equal(result.integrityWarningCount, 1);
});

test('duplicate record IDs cannot inflate unit or subject totals', () => {
  const result = snapshot({
    records: [
      { id: 'same-record', date: '2026-12-12', subject: '英語', minutes: 30, curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }] },
      { id: 'same-record', date: '2026-12-12', subject: '英語', minutes: 30, curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }] }
    ]
  });
  const unit = result.units.find(row => row.unitId === 'unit-1');
  const english = result.subjects.find(row => row.subject === '英語');
  assert.equal(unit.recordCount, 1);
  assert.equal(unit.studyMinutes, 30);
  assert.equal(english.recordCount, 1);
  assert.equal(english.studyMinutes, 30);
});


test('future-dated mock results are excluded from the latest snapshot', () => {
  const result = snapshot({
    bosses: [
      { id: 'past-mock', name: '過去模試', date: '2026-12-08', subjectScores: { 英語: 76 } },
      { id: 'future-mock', name: '未来模試', date: '2026-12-14', subjectScores: { 英語: 99 } }
    ],
    today: '2026-12-13'
  });
  assert.deepEqual(
    JSON.parse(JSON.stringify(result.subjects.find(row => row.subject === '英語').latestMock)),
    { date: '2026-12-08', name: '過去模試', score: 76 }
  );
});

test('missing, null, and empty mock scores are not interpreted as zero', () => {
  for (const score of [null, undefined, '']) {
    const result = snapshot({
      bosses: [{ id: 'invalid-score', date: '2026-12-12', subjectScores: { 英語: score } }]
    });
    assert.equal(result.subjects.find(row => row.subject === '英語').latestMock, null);
  }
});

test('invalid report day is rejected instead of falling back to the machine clock', () => {
  assert.throws(
    () => snapshot({ today: '2026-02-30' }),
    { name: 'TypeError', message: 'today must be a valid ISO date' }
  );
});


test('whitespace-only mock scores are rejected while numeric strings remain compatible', () => {
  const invalid = snapshot({
    bosses: [{ id: 'blank-score', date: '2026-12-12', subjectScores: { 英語: '   ' } }]
  });
  assert.equal(invalid.subjects.find(row => row.subject === '英語').latestMock, null);

  const valid = snapshot({
    bosses: [{ id: 'numeric-string', date: '2026-12-12', subjectScores: { 英語: '76' } }]
  });
  assert.deepEqual(
    JSON.parse(JSON.stringify(valid.subjects.find(row => row.subject === '英語').latestMock)),
    { date: '2026-12-12', name: '', score: 76 }
  );
});
