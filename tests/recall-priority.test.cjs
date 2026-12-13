const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const insightSource = fs.readFileSync(path.join(root, 'js/learning-insights.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const start = html.indexOf('function buildLearningPriorities(');
const end = html.indexOf('function createDailyPlanFromIntelligence(', start);
const unitStart = html.indexOf('function buildUnitLearningTrends(');
const unitEnd = html.indexOf('function renderGrowthCharts(', unitStart);
assert.ok(start >= 0 && end > start && unitStart >= 0 && unitEnd > unitStart, 'learning-priority helpers should be present');
const context = { iso(date) { return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-'); } };
vm.runInNewContext(insightSource + '\n' + html.slice(unitStart, unitEnd) + '\n' + html.slice(start, end) + '\nglobalThis.priorityApi={buildLearningPriorities};', context);
const build = context.priorityApi.buildLearningPriorities;
const today = '2026-12-13';
const subjects = ['英語', '数学'];
const empty = { reviews: [], mistakes: [], bosses: [], mockTargets: {}, records: [], curricula: [] };

test('recent not-yet-recalled outcomes create an explainable subject priority', () => {
  const data = {
    ...empty,
    reviews: [{ subject: '英語', completed: false, dueDate: '2026-12-30', history: [
      { date: '2026-12-12', outcome: 'not_recalled' }
    ] }]
  };
  const rows = build(data, today, subjects);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].subject, '英語');
  assert.equal(rows[0].score, 10);
  assert.match(rows[0].reasons.join(' '), /再学習 1回/);
});

test('hint-assisted recall is a smaller signal than not-yet-recalled', () => {
  const partial = build({ ...empty, reviews: [{ subject: '英語', history: [
    { date: '2026-12-12', outcome: 'partial' }
  ] }] }, today, subjects);
  const notRecalled = build({ ...empty, reviews: [{ subject: '英語', history: [
    { date: '2026-12-12', outcome: 'not_recalled' }
  ] }] }, today, subjects);
  assert.equal(partial[0].score, 4);
  assert.equal(notRecalled[0].score, 10);
});

test('old, future, unknown, and successful outcomes do not create weakness signals', () => {
  const data = {
    ...empty,
    reviews: [{ subject: '英語', history: [
      { date: '2026-11-28', outcome: 'not_recalled' },
      { date: '2026-12-14', outcome: 'not_recalled' },
      { date: '2026-12-12', outcome: 'unknown' },
      { date: '2026-12-12', outcome: 'recalled' }
    ] }]
  };
  assert.deepEqual(JSON.parse(JSON.stringify(build(data, today, subjects))), []);
});

test('repeated difficulty signals are capped and never create unbounded priority scores', () => {
  const history = Array.from({ length: 20 }, (_, i) => ({
    date: '2026-12-12', outcome: 'not_recalled'
  }));
  const rows = build({ ...empty, reviews: [{ subject: '英語', history }] }, today, subjects);
  assert.equal(rows[0].score, 24);
});

test('recommendation UI states that recall outcomes are self-reported', () => {
  assert.match(html, /復習自己評価は本人の申告として扱うよ/);
});
