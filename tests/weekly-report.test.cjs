const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const match = html.match(/function calculateWeeklyReviewMetrics\(reviews, startDate, endDate\) \{[\s\S]*?\n\}/);
assert.ok(match, 'weekly review metric helper must exist in the app source');
const calculate = vm.runInNewContext(`${match[0]}; calculateWeeklyReviewMetrics`, {});

test('counts each completed review action by its completion date', () => {
  const result = calculate([
    { dueDate: '2026-12-15', history: [
      { date: '2026-12-10', dueDate: '2026-12-10' },
      { date: '2026-12-12', dueDate: '2026-12-11' }
    ] }
  ], '2026-12-07', '2026-12-13');
  assert.equal(result.reviewActions, 2);
  assert.equal(result.scheduledItems, 0);
});

test('counts due items separately from review actions', () => {
  const result = calculate([
    { dueDate: '2026-12-09', history: [{ date: '2026-12-08' }] },
    { dueDate: '2026-12-20', history: [{ date: '2026-12-10' }] },
    { dueDate: '2026-12-13', history: [] },
    { dueDate: '2026-12-11', completed: true, history: [{ date: '2026-12-11' }] }
  ], '2026-12-07', '2026-12-13');
  assert.equal(result.reviewActions, 3);
  assert.equal(result.scheduledItems, 2);
});

test('handles empty, malformed, and out-of-window histories safely', () => {
  const result = calculate([
    null,
    { dueDate: 'not-a-date', history: 'invalid' },
    { dueDate: '2026-12-06', history: [{ date: '2026-12-06' }] },
    { dueDate: '2026-12-14', history: [{ date: '2026-12-14' }] }
  ], '2026-12-07', '2026-12-13');
  assert.equal(result.reviewActions, 0);
  assert.equal(result.scheduledItems, 0);
});

test('does not mutate review items or history', () => {
  const reviews = [{ dueDate: '2026-12-10', history: [{ date: '2026-12-10' }] }];
  const before = JSON.stringify(reviews);
  calculate(reviews, '2026-12-07', '2026-12-13');
  assert.equal(JSON.stringify(reviews), before);
});
