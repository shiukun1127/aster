const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function extract(name) {
  const match = html.match(new RegExp('function ' + name + '\\([^)]*\\)\\{[^\\n]*\\}'));
  assert.ok(match, name + ' must exist in the app source');
  return match[0];
}

function harness(name, overrides = {}) {
  const db = {
    reports: [{ date: '2026-12-12' }, { date: '2026-12-13' }],
    bosses: [{ id: 'b1' }, { id: 'b2' }],
    goal: 180,
  };
  const calls = { saves: 0, renders: 0, toasts: [] };
  const context = {
    db,
    dailyGoal: { value: '240' },
    confirm: () => true,
    save: () => { calls.saves++; return overrides.saveResult ?? false; },
    render: () => { calls.renders++; },
    toast: message => calls.toasts.push(message),
  };
  const fn = vm.runInNewContext(extract(name) + '; ' + name, context);
  return { context, db, calls, fn };
}

test('saveGoal rolls back the previous goal when persistence fails', () => {
  const h = harness('saveGoal');
  h.fn();
  assert.equal(h.context.db.goal, 180);
  assert.equal(h.calls.renders, 0);
  assert.deepEqual(h.calls.toasts, []);
});

test('saveGoal updates the goal only after persistence succeeds', () => {
  const h = harness('saveGoal', { saveResult: true });
  h.fn();
  assert.equal(h.context.db.goal, 240);
  assert.equal(h.calls.renders, 1);
  assert.deepEqual(h.calls.toasts, ['目標を保存したよ']);
});

test('deleteReport restores all reports and suppresses success when persistence fails', () => {
  const h = harness('deleteReport');
  h.fn('2026-12-12');
  assert.deepEqual(JSON.parse(JSON.stringify(h.context.db.reports)), [
    { date: '2026-12-12' }, { date: '2026-12-13' },
  ]);
  assert.equal(h.calls.renders, 0);
  assert.deepEqual(h.calls.toasts, []);
});

test('deleteReport renders success only after the deletion is persisted', () => {
  const h = harness('deleteReport', { saveResult: true });
  h.fn('2026-12-12');
  assert.deepEqual(JSON.parse(JSON.stringify(h.context.db.reports)), [{ date: '2026-12-13' }]);
  assert.equal(h.calls.renders, 1);
  assert.deepEqual(h.calls.toasts, ['日報を削除したよ']);
});

test('deleteBoss restores all mock results and suppresses success when persistence fails', () => {
  const h = harness('deleteBoss');
  h.fn('b1');
  assert.deepEqual(JSON.parse(JSON.stringify(h.context.db.bosses)), [{ id: 'b1' }, { id: 'b2' }]);
  assert.equal(h.calls.renders, 0);
  assert.deepEqual(h.calls.toasts, []);
});

test('deleteBoss renders success only after the deletion is persisted', () => {
  const h = harness('deleteBoss', { saveResult: true });
  h.fn('b1');
  assert.deepEqual(JSON.parse(JSON.stringify(h.context.db.bosses)), [{ id: 'b2' }]);
  assert.equal(h.calls.renders, 1);
  assert.deepEqual(h.calls.toasts, ['模試結果を削除したよ']);
});
