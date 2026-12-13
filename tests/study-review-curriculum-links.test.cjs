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

const normalizeCurriculumRefs = vm.runInNewContext(
  extractFunction('normalizeCurriculumRefs', 'resolveCurriculumRef') + '; normalizeCurriculumRefs'
);
const buildReviewHistoryEvent = vm.runInNewContext(
  extractFunction('buildReviewHistoryEvent', 'reviewOutcomeLabel') + '; buildReviewHistoryEvent', { normalizeCurriculumRefs }
);
const reviewOutcomeLabel = vm.runInNewContext(
  extractFunction('reviewOutcomeLabel', 'curriculumUnitReviewMarkup') + '; reviewOutcomeLabel'
);

function completeHarness({ step = 0, outcome = 'recalled', failSave = false, refs = [] } = {}) {
  const item = {
    id: 'review-1', subject: '英語', title: '関係代名詞',
    dueDate: '2026-12-13', step, completed: false,
    curriculumRefs: refs, history: []
  };
  const db = {
    reviews: [item],
    curricula: [{ id: 'book-a', name: '英語長文', units: [{ id: 'unit-1', name: '関係詞' }] }]
  };
  const context = {
    db,
    ensureReviews() { if (!Array.isArray(db.reviews)) db.reviews = []; },
    REVIEW_INTERVALS: [1, 3, 7, 14, 30],
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : ['2026-12-13T12:00:00'])); }
      static now() { return new Date('2026-12-13T12:00:00').getTime(); }
    },
    iso() { return '2026-12-13'; },
    addLocalDays(date, days) {
      const d = new Date(date + 'T12:00:00');
      d.setDate(d.getDate() + days);
      return d.toISOString().slice(0, 10);
    },
    buildReviewHistoryEvent,
    save() { return !failSave; },
    renderReviews() {},
    renderCurricula() {},
    toast() {}
  };
  const fn = extractFunction('completeReview', 'snoozeReview');
  vm.runInNewContext(fn + '\nglobalThis.completeReview=completeReview;', context);
  context.completeReview(item.id, outcome);
  return { item, db };
}

test('new and edited review forms share the curriculum picker and stable reference field', () => {
  assert.match(html, /id="reviewCurriculumPicker"/);
  assert.match(html, /function reviewCurriculumRefsFromPicker\(\)/);
  assert.match(html, /curriculumRefs:refs/);
  assert.match(html, /function editReview\(id\)/);
  assert.match(html, /function cancelReviewEdit\(\)/);
  assert.match(html, /function reviewCurriculumUnit\(courseId,unitId\)[\s\S]*?curriculumRefs:\[\{curriculumId:c\.id,unitId:u\.id/);
});

test('history event freezes the unit reference and display labels at completion time', () => {
  const refs = [{ curriculumId: 'book-a', unitId: 'unit-1', curriculumName: '英語長文', unitName: '関係詞' }];
  const event = buildReviewHistoryEvent(
    { dueDate: '2026-12-13', subject: '英語', title: '関係代名詞', curriculumRefs: refs },
    'recalled',
    '2026-12-13',
    [{ id: 'book-a', name: '英語長文', units: [{ id: 'unit-1', name: '関係詞' }] }]
  );
  assert.equal(event.outcome, 'recalled');
  assert.equal(event.title, '関係代名詞');
  assert.equal(event.subject, '英語');
  assert.equal(event.curriculumRefs[0].curriculumId, 'book-a');
  assert.equal(event.curriculumRefs[0].unitId, 'unit-1');
  assert.equal(event.curriculumRefs[0].unitName, '関係詞');
  const afterDelete = normalizeCurriculumRefs(event.curriculumRefs, []);
  assert.equal(afterDelete[0].unitName, '関係詞');
});

test('unlinked legacy reviews stay unlinked; free-text titles are not used to infer units', () => {
  const event = buildReviewHistoryEvent(
    { title: '英語長文 関係詞', dueDate: '2026-12-13' },
    'partial',
    '2026-12-13',
    [{ id: 'book-a', name: '英語長文', units: [{ id: 'unit-1', name: '関係詞' }] }]
  );
  assert.equal(event.curriculumRefs.length, 0);
});

test('recall outcomes use the same explicit labels and conservative progression contract', () => {
  assert.equal(reviewOutcomeLabel('recalled'), '自力で想起');
  assert.equal(reviewOutcomeLabel('partial'), 'ヒントあり');
  assert.equal(reviewOutcomeLabel('not_recalled'), '未想起');

  const recalled = completeHarness({ step: 1, outcome: 'recalled' }).item;
  assert.equal(recalled.step, 2);
  assert.equal(recalled.dueDate, '2026-12-20');
  assert.equal(recalled.history[0].outcome, 'recalled');

  const partial = completeHarness({ step: 2, outcome: 'partial' }).item;
  assert.equal(partial.step, 2);
  assert.equal(partial.dueDate, '2026-12-14');

  const notRecalled = completeHarness({ step: 4, outcome: 'not_recalled' }).item;
  assert.equal(notRecalled.step, 0);
  assert.equal(notRecalled.dueDate, '2026-12-14');
});

test('successful final recall completes the review cycle but keeps its event', () => {
  const item = completeHarness({ step: 4, outcome: 'recalled' }).item;
  assert.equal(item.completed, true);
  assert.equal(item.history.length, 1);
  assert.equal(item.history[0].outcome, 'recalled');
});

test('failed save rolls back review status, interval and history', () => {
  const item = completeHarness({ step: 3, outcome: 'not_recalled', failSave: true }).item;
  assert.equal(item.step, 3);
  assert.equal(item.dueDate, '2026-12-13');
  assert.equal(item.completed, false);
  assert.equal(item.history.length, 0);
});

test('unit detail separates active review plans from historical recall events', () => {
  assert.match(html, /function curriculumUnitReviewMarkup\(courseId,unitId\)/);
  assert.match(html, /復習予定 '\+active\.length\+'件 · 復習履歴 '\+events\.length\+'件/);
  assert.match(html, /function curriculumUnitRecordMarkup\(courseId,unitId(?:,snapshot)?\)[\s\S]*?curriculumUnitReviewMarkup\(courseId,unitId\)/);
  assert.match(html, /function openCurriculumUnit\(courseId,unitId\)\{go\('record'\)/);
});

test('review backup validation accepts optional references and legacy history but rejects invalid outcomes', () => {
  assert.match(html, /v\.curriculumRefs!==undefined&&!isValidCurriculumRefs\(v\.curriculumRefs\)/);
  assert.match(html, /h\.outcome!==undefined&&!\['recalled','partial','not_recalled'\]\.includes\(h\.outcome\)/);
  assert.match(html, /h\.curriculumRefs!==undefined&&!isValidCurriculumRefs\(h\.curriculumRefs\)/);
  assert.match(html, /invalid review history curriculum refs/);
});

test('unit evidence panel counts scheduled items separately from completed history events', () => {
  const db = {
    curricula: [],
    reviews: [{
      id: 'review-1', title: '関係詞', completed: false, dueDate: '2026-12-14',
      curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1', curriculumName: '英語', unitName: '関係詞' }],
      history: [{
        date: '2026-12-13', outcome: 'partial',
        curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1', curriculumName: '英語', unitName: '関係詞' }]
      }]
    }]
  };
  const fn = vm.runInNewContext(
    extractFunction('curriculumUnitReviewMarkup', 'openCurriculumUnit') + '; curriculumUnitReviewMarkup',
    { db, normalizeCurriculumRefs, esc: value => String(value), reviewOutcomeLabel }
  );
  const markup = fn('book-a', 'unit-1');
  assert.match(markup, /復習予定 1件 · 復習履歴 1件/);
  assert.match(markup, /ヒントあり/);
});

test('editing a review updates its current references without rewriting historical snapshots', () => {
  assert.match(html, /let before=\{subject:item\.subject,title:item\.title,dueDate:item\.dueDate,curriculumRefs:/);
  assert.match(html, /item\.curriculumRefs=refs/);
  assert.match(html, /history:Array\.isArray\(item\.history\)\?item\.history\.slice\(\):\[\]/);
});

test('review history snapshots include the previous due date and unit reference at the moment of completion', () => {
  assert.match(html, /function buildReviewHistoryEvent\(item,outcome,today,curricula\)\{return \{date:today,dueDate:item\.dueDate,subject:item\.subject,title:item\.title,outcome,curriculumRefs:/);
  assert.match(html, /item\.history\.push\(buildReviewHistoryEvent\(item,outcome,today,db\.curricula\)\)/);
});

test('home review shortcut opens the planner instead of silently recording successful recall', () => {
  assert.match(html, /function openReviewPlanner\(\)\{go\('record'\)/);
  assert.match(html, /onclick="openReviewPlanner\(\)">結果を記録/);
  assert.doesNotMatch(html, /onclick="completeReview\(this\.dataset\.id\);renderHomeCommandCenter\(\)">完了/);
});
