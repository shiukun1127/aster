const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function extractFunction(name, nextName) {
  const start = html.indexOf('function ' + name + '(');
  const end = html.indexOf('\nfunction ' + nextName + '(', start);
  assert.ok(start >= 0 && end > start, 'expected helper ' + name);
  return html.slice(start, end);
}

const buildLearningEvidenceSnapshot = vm.runInNewContext(
  extractFunction('buildLearningEvidenceSnapshot', 'learningEvidenceStatusLabel') +
    '; buildLearningEvidenceSnapshot'
);
const learningEvidenceStatusLabel = vm.runInNewContext(
  extractFunction('learningEvidenceStatusLabel', 'curriculumUnitEvidenceMarkup') +
    '; learningEvidenceStatusLabel'
);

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

test('a checked curriculum unit without linked evidence remains data insufficient', () => {
  const result = snapshot();
  const unit = result.units.find(x => x.unitId === 'unit-2');
  assert.equal(unit.unitChecked, true);
  assert.equal(unit.status, 'data_insufficient');
  assert.equal(unit.recordCount, 0);
  assert.equal(unit.reviewCount, 0);
  assert.equal(learningEvidenceStatusLabel(unit.status), 'データ不足');
});

test('study time is reported separately and never upgrades a unit to mastery', () => {
  const result = snapshot({
    records: [{
      id: 'record-1', date: '2026-12-12', subject: '英語',
      minutes: 180, curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }]
    }]
  });
  const unit = result.units.find(x => x.unitId === 'unit-1');
  assert.equal(unit.status, 'learning');
  assert.equal(unit.studyMinutes, 180);
  assert.equal(unit.recordCount, 1);
  assert.equal(unit.reviewCount, 0);
});

test('only completed linked recall events contribute, with conservative self-report labels', () => {
  const reviews = [{
    id: 'review-1', title: '関係詞', dueDate: '2026-12-13',
    curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }],
    history: [
      { date: '2026-12-01', dueDate: '2026-12-01', outcome: 'recalled', curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }] },
      { date: '2026-12-10', dueDate: '2026-12-10', outcome: 'recalled', curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }] }
    ]
  }, {
    id: 'review-planned-only', title: '仮定法', completed: false,
    dueDate: '2026-12-14',
    curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-2' }],
    history: []
  }];
  const unit = snapshot({ reviews }).units.find(x => x.unitId === 'unit-1');
  assert.equal(unit.status, 'recall_pattern');
  assert.equal(unit.reviewCount, 2);
  assert.equal(unit.outcomeCounts.recalled, 2);
  assert.equal(unit.recalledDays30, 2);
  assert.equal(snapshot({ reviews }).units.find(x => x.unitId === 'unit-2').reviewCount, 0);
});

test('a recent hint-assisted or not-recalled outcome makes the unit need review', () => {
  for (const outcome of ['partial', 'not_recalled']) {
    const result = snapshot({
      reviews: [{
        id: 'review-1', history: [{
          date: '2026-12-12', outcome,
          curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }]
        }]
      }]
    });
    assert.equal(result.units.find(x => x.unitId === 'unit-1').status, 'needs_review');
  }
});

test('evidence older than 30 days is marked stale without deleting its history', () => {
  const result = snapshot({
    records: [{
      id: 'old-record', date: '2026-11-01', minutes: 60,
      curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }]
    }]
  });
  const unit = result.units.find(x => x.unitId === 'unit-1');
  assert.equal(unit.status, 'stale');
  assert.equal(unit.recordCount, 1);
  assert.equal(unit.studyMinutes, 60);
  assert.equal(unit.latestEvidenceDate, '2026-11-01');
});

test('duplicate history events are counted once, while a multi-unit event is visible on each linked unit', () => {
  const refs = [
    { curriculumId: 'book-a', unitId: 'unit-1' },
    { curriculumId: 'book-a', unitId: 'unit-2' }
  ];
  const event = { date: '2026-12-12', dueDate: '2026-12-12', outcome: 'recalled', curriculumRefs: refs };
  const result = snapshot({
    reviews: [{ id: 'review-1', title: '横断復習', history: [event, { ...event }] }]
  });
  assert.equal(result.units.find(x => x.unitId === 'unit-1').reviewCount, 1);
  assert.equal(result.units.find(x => x.unitId === 'unit-2').reviewCount, 1);
  const english = result.subjects.find(x => x.subject === '英語');
  assert.equal(english.reviewCount, 1);
});

test('subject summary deduplicates one study record linked to multiple units', () => {
  const result = snapshot({
    records: [{
      id: 'shared-record', date: '2026-12-12', minutes: 45,
      curriculumRefs: [
        { curriculumId: 'book-a', unitId: 'unit-1' },
        { curriculumId: 'book-a', unitId: 'unit-2' }
      ]
    }]
  });
  const english = result.subjects.find(x => x.subject === '英語');
  assert.equal(english.recordCount, 1);
  assert.equal(english.studyMinutes, 90);
});

test('mock scores remain subject-level evidence and are not copied onto units', () => {
  const result = snapshot({
    bosses: [{
      id: 'mock-1', name: '12月模試', date: '2026-12-08',
      subjectScores: { 英語: 76 }
    }]
  });
  assert.equal(result.units.find(x => x.unitId === 'unit-1').status, 'data_insufficient');
  assert.deepEqual(
    JSON.parse(JSON.stringify(result.subjects.find(x => x.subject === '英語').latestMock)),
    { date: '2026-12-08', name: '12月模試', score: 76 }
  );
});

test('unlinked legacy records and review titles are never guessed into a unit', () => {
  const result = snapshot({
    records: [{ id: 'legacy', date: '2026-12-12', subject: '英語', content: '英語長文 関係詞', minutes: 90 }],
    reviews: [{ id: 'legacy-review', title: '英語長文 関係詞', history: [{ date: '2026-12-12', outcome: 'recalled' }] }]
  });
  assert.equal(result.units.find(x => x.unitId === 'unit-1').status, 'data_insufficient');
  assert.equal(result.subjects.find(x => x.subject === '英語').recordCount, 0);
});
