const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'learning-insights.js'), 'utf8');
const context = {};
vm.runInNewContext(source + '\nglobalThis.planApi = { buildDailyPlanDraft };', context);
const build = context.planApi.buildDailyPlanDraft;
const today = '2026-12-13';

test('daily plan rejects invalid budgets and preserves an explicit rest day', () => {
  assert.equal(build([], [], -1, today).reason, 'invalid-budget');
  assert.equal(build([], [], 601, today).reason, 'invalid-budget');
  assert.equal(build([], [], 30.5, today).reason, 'invalid-budget');
  const rest = build([{ subject: '英語', title: '単語' }], [], 0, today);
  assert.equal(rest.reason, 'rest');
  assert.equal(rest.tasks.length, 0);
});

test('daily plan ranks the highest priority first and keeps focused blocks bounded', () => {
  const result = build([
    { subject: '国語', title: '古文', score: 10, reasons: ['基礎の確認'] },
    { subject: '数学', title: '数列', score: 90, reasons: ['模試の弱点', '復習期限'] },
    { subject: '英語', title: '長文', score: 45, reasons: ['正答率の低下'] },
    { subject: '日本史', title: '近世', score: 30 }
  ], [], 120, today);
  assert.deepEqual(JSON.parse(JSON.stringify(result.tasks.map(x => x.subject))), ['数学', '英語', '日本史']);
  assert.deepEqual(JSON.parse(JSON.stringify(result.tasks.map(x => x.minutes))), [25, 25, 25]);
  assert.equal(result.plannedMinutes, 75);
  assert.equal(result.remainingMinutes, 45);
  assert.equal(result.recommendedBreakMinutes, 10);
  assert.equal(result.tasks[0].reason, '模試の弱点 ／ 復習期限');
});

test('pending tasks consume the available budget but completed tasks do not', () => {
  const existing = [
    { date: today, subject: '数学', title: '数列', minutes: 30, done: false },
    { date: today, subject: '英語', title: '単語', minutes: 20, done: true },
    { date: '2026-12-12', subject: '国語', title: '古文', minutes: 40, done: false }
  ];
  const result = build([{ subject: '理科', title: '化学基礎', score: 50 }], existing, 60, today);
  assert.equal(result.alreadyPlanned, 30);
  assert.equal(result.tasks[0].minutes, 25);
  assert.equal(result.remainingMinutes, 5);
});

test('daily plan deduplicates by subject and title while allowing the same title in another subject', () => {
  const result = build([
    { subject: '英語', title: '基礎演習', score: 80 },
    { subject: '英語', title: '基礎演習', score: 70 },
    { subject: '数学', title: '基礎演習', score: 60 }
  ], [{ date: today, subject: '英語', title: '基礎演習', minutes: 25, done: false }], 90, today);
  assert.deepEqual(JSON.parse(JSON.stringify(result.tasks.map(x => x.subject))), ['数学']);
});

test('daily plan ignores malformed candidates and never creates more than three recommendations', () => {
  const result = build([
    null,
    { subject: '', title: '空' },
    { subject: '英語', title: '' },
    ...Array.from({ length: 5 }, (_, i) => ({ subject: '科目' + i, title: '課題' + i, score: i }))
  ], [], 180, today);
  assert.equal(result.tasks.length, 3);
  assert.equal(result.plannedMinutes, 75);
});

test('no eligible recommendations never fabricates study tasks', () => {
  const result = build([], [], 180, today);
  assert.equal(result.reason, 'no-eligible-priorities');
  assert.equal(result.tasks.length, 0);
});
