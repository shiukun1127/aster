const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js/learning-insights.js'), 'utf8');
const context = {};
vm.runInNewContext(source + '\nglobalThis.api = { summarizeRecommendationOutcomes };', context);
const summarize = context.api.summarizeRecommendationOutcomes;

test('weekly summary counts accepted intelligence plans and their current completion', () => {
  const tasks = [
    { done: true, recommendation: { source: 'intelligence', createdAt: '2026-12-12T10:00:00Z' } },
    { done: false, recommendation: { source: 'intelligence', createdAt: '2026-12-13T10:00:00Z' } },
    { done: true, recommendation: { source: 'manual', createdAt: '2026-12-13T10:00:00Z' } },
    { done: true, recommendation: { source: 'intelligence', createdAt: '2026-11-30T10:00:00Z' } }
  ];
  const result = summarize(tasks, '2026-12-07', '2026-12-13');
  assert.equal(result.accepted, 2);
  assert.equal(result.completed, 1);
  assert.equal(result.completionRate, 50);
});

test('weekly summary excludes malformed, unknown, and future recommendation records', () => {
  const tasks = [
    { done: true, recommendation: { source: 'intelligence', createdAt: '2026-12-14T10:00:00Z' } },
    { done: true, recommendation: { source: 'other', createdAt: '2026-12-12T10:00:00Z' } },
    { done: true, recommendation: { source: 'intelligence', createdAt: 'invalid' } },
    { done: false }
  ];
  const result = summarize(tasks, '2026-12-07', '2026-12-13');
  assert.equal(result.accepted, 0);
  assert.equal(result.completed, 0);
  assert.equal(result.completionRate, null);
});
