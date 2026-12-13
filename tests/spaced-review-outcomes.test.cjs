const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const reviewSource = fs.readFileSync(path.join(root, 'js/spaced-review.js'), 'utf8');
const insightSource = fs.readFileSync(path.join(root, 'js/learning-insights.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const validator = fs.readFileSync(path.join(root, 'js/backup-validation.js'), 'utf8');

function harness(step = 0, { failSave = false } = {}) {
  class FixedDate extends Date { constructor(...args) { super(...(args.length ? args : ['2026-12-13T12:00:00'])); } static now() { return new Date('2026-12-13T12:00:00').getTime(); } }
  const item = {
    id: 'review-1', subject: '英語', title: '関係代名詞',
    dueDate: '2026-12-13', step, completed: false, history: []
  };
  const db = { reviews: [item] };
  const messages = [];
  const context = {
    db,
    Date,
    iso(date) {
      const d = new Date(date);
      return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    },
    save() { return !failSave; },
    renderReviews() {},
    toast(message) { messages.push(message); }
  };
  vm.runInNewContext(reviewSource + '\nglobalThis.reviewApi={completeReview};', context);\n  context.renderReviews = () => {};
  return { item, api: context.reviewApi, messages };
}

test('review recall outcomes change the next interval conservatively', () => {
  const recalled = harness(1);
  recalled.api.completeReview('review-1', 'recalled');
  assert.equal(recalled.item.step, 2);
  assert.equal(recalled.item.dueDate, '2026-12-16');
  assert.equal(recalled.item.history[0].outcome, 'recalled');

  const partial = harness(2);
  partial.api.completeReview('review-1', 'partial');
  assert.equal(partial.item.step, 2);
  assert.equal(partial.item.dueDate, '2026-12-14');
  assert.equal(partial.item.history[0].outcome, 'partial');

  const notRecalled = harness(4);
  notRecalled.api.completeReview('review-1', 'not_recalled');
  assert.equal(notRecalled.item.step, 0);
  assert.equal(notRecalled.item.dueDate, '2026-12-14');
  assert.equal(notRecalled.item.history[0].outcome, 'not_recalled');
});

test('a successful final recall completes the cycle', () => {
  const h = harness(4);
  h.api.completeReview('review-1', 'recalled');
  assert.equal(h.item.completed, true);
  assert.equal(h.item.step, 4);
});

test('failed persistence restores the review item and its history', () => {
  const h = harness(2, { failSave: true });
  h.api.completeReview('review-1', 'not_recalled');
  assert.equal(h.item.step, 2);
  assert.equal(h.item.dueDate, '2026-12-13');
  assert.equal(h.item.history.length, 0);
});

test('weekly recall summary counts only recognized outcomes inside the date window', () => {
  const context = {};
  vm.runInNewContext(insightSource + '\nglobalThis.summaryApi={summarizeReviewOutcomes};', context);
  const reviews = [{
    subject: '英語',
    history: [
      { date: '2026-12-07', outcome: 'recalled' },
      { date: '2026-12-10', outcome: 'partial' },
      { date: '2026-12-12', outcome: 'not_recalled' },
      { date: '2026-12-13', outcome: 'legacy-unknown' },
      { date: '2026-12-01', outcome: 'recalled' }
    ]
  }];
  const result = context.summaryApi.summarizeReviewOutcomes(reviews, '2026-12-07', '2026-12-13');
  assert.equal(result.total, 3);
  assert.equal(result.recalled, 1);
  assert.equal(result.partial, 1);
  assert.equal(result.not_recalled, 1);
  assert.equal(result.recalledRate, 33);
});

test('review UI offers explicit recall outcomes and the dashboard uses an explicit success label', () => {
  assert.match(reviewSource, /自力で思い出せた/);
  assert.match(reviewSource, /ヒントで思い出せた/);
  assert.match(reviewSource, /まだ難しい/);
  assert.match(html, /自力で思い出せた/);
});

test('backup validation restricts optional review outcomes to the supported enum', () => {
  assert.match(validator, /invalid review outcome/);
  assert.match(validator, /'recalled','partial','not_recalled'/);
});
