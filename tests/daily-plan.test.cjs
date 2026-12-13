const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js/learning-insights.js'), 'utf8');
const context = {};
vm.runInNewContext(source + '\nglobalThis.buildDailyPlanDraft = buildDailyPlanDraft;', context);
const build = context.buildDailyPlanDraft;

test('daily plan respects the available time after existing unfinished tasks', () => {
  const result = build([
    { subject: '数学', title: '数学の復習', rank: 1 },
    { subject: '英語', title: '英語の演習', rank: 2 },
    { subject: '日本史', title: '日本史の確認', rank: 3 }
  ], [
    { date: '2026-12-13', title: '古文単語', minutes: 25, done: false },
    { date: '2026-12-13', title: '漢文', minutes: 30, done: true }
  ], 65, '2026-12-13');
  assert.equal(result.alreadyPlanned, 25);
  assert.equal(result.plannedMinutes, 40);
  assert.equal(result.tasks.length, 2);
  assert.equal(result.tasks[0].minutes, 25);
  assert.equal(result.tasks[1].minutes, 15);
});

test('daily plan does not duplicate unfinished tasks or schedule completed tasks twice', () => {
  const result = build([
    { subject: '数学', title: '数学の復習' },
    { subject: '英語', title: '英語の演習' }
  ], [
    { date: '2026-12-13', subject: '数学', title: '数学の復習', minutes: 25, done: false },
    { date: '2026-12-13', subject: '英語', title: '英語の演習', minutes: 25, done: true }
  ], 60, '2026-12-13');
  assert.deepEqual(JSON.parse(JSON.stringify(result.tasks)), [
    { subject: '英語', title: '英語の演習', minutes: 25, priorityScore: 0, reason: '' }
  ]);
});

test('daily plan leaves a rest day untouched when the available budget is zero', () => {
  const result = build([{ subject: '英語', title: '英語の演習' }], [], 0, '2026-12-13');
  assert.equal(result.reason, 'rest');
  assert.equal(result.tasks.length, 0);
});

test('daily plan rejects invalid budgets and does not exceed the daily budget', () => {
  assert.equal(build([], [], -1, '2026-12-13').reason, 'invalid-budget');
  assert.equal(build([], [], 601, '2026-12-13').reason, 'invalid-budget');
  const result = build([
    { subject: '数学', title: '数学A' },
    { subject: '英語', title: '英語B' },
    { subject: '日本史', title: '日本史C' }
  ], [], 40, '2026-12-13');
  assert.equal(result.plannedMinutes, 40);
  assert.ok(result.plannedMinutes <= 40);
});

test('daily plan UI exposes a bounded time budget and an explicit rest option', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /id="homePlanAvailableMinutes"/);
  assert.match(html, /option value="0">今日は休む/);
  assert.match(html, /onclick="createDailyPlanFromIntelligence\(\)"/);
  assert.match(html, /const draft=buildDailyPlanDraft\(priorities,existing,budget,today\)/);
  assert.match(html, /if\(!save\(\)\)\{db\.studyTasks=previous;return\}/);
});
