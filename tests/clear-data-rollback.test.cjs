const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const match = html.match(/function clearData\(\)\{[^\n]*\}/);
assert.ok(match, 'clearData must exist in the app source');

function harness(saveResult) {
  const original = { records: [{ id: 'keep-me' }], reports: [{ date: '2026-12-13' }] };
  const calls = { renders: 0, toasts: [], saves: 0 };
  const context = {
    db: original,
    blank: () => ({ records: [], reports: [], goal: 180 }),
    confirm: () => true,
    save: () => { calls.saves++; return saveResult; },
    render: () => { calls.renders++; },
    toast: message => calls.toasts.push(message),
  };
  const clearData = vm.runInNewContext(match[0] + '; clearData', context);
  return { context, original, calls, clearData };
}

test('clearData restores the original in-memory data and does not report success when save fails', () => {
  const h = harness(false);
  h.clearData();
  assert.equal(h.context.db, h.original);
  assert.deepEqual(JSON.parse(JSON.stringify(h.context.db)), {
    records: [{ id: 'keep-me' }],
    reports: [{ date: '2026-12-13' }],
  });
  assert.equal(h.calls.saves, 1);
  assert.equal(h.calls.renders, 0);
  assert.deepEqual(h.calls.toasts, []);
});

test('clearData renders and reports success only after the empty state is persisted', () => {
  const h = harness(true);
  h.clearData();
  assert.deepEqual(JSON.parse(JSON.stringify(h.context.db)), {
    records: [],
    reports: [],
    goal: 180,
  });
  assert.equal(h.calls.saves, 1);
  assert.equal(h.calls.renders, 1);
  assert.deepEqual(h.calls.toasts, ['データを削除したよ']);
});
