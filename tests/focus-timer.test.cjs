const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js/focus-timer.js'), 'utf8');

function createContext({ stored = null, failWrites = false, now = 2_000_000 } = {}) {
  const values = new Map();
  if (stored !== null) values.set('aster-focus-timer-v1', JSON.stringify(stored));
  const localStorage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) {
      if (failWrites) throw new Error('quota exceeded');
      values.set(key, String(value));
    },
    removeItem(key) {
      if (failWrites) throw new Error('storage blocked');
      values.delete(key);
    }
  };
  const context = {
    localStorage,
    Date: class extends Date { static now() { return now; } },
    Math,
    Number,
    JSON,
    toast() {},
    clearInterval() {},
    setInterval() { return 1; },
    document: {
      getElementById() { return { value: '', textContent: '', disabled: false, scrollIntoView() {} }; }
    }
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return { context, values };
}

test('a running timer is recovered as paused with elapsed time preserved', () => {
  const { context } = createContext({
    now: 10_000,
    stored: { status: 'running', elapsed: 2_000, startedAt: 7_000, subject: '英語', content: '長文' }
  });
  const timer = vm.runInContext('focusTimer', context);
  assert.equal(timer.status, 'paused');
  assert.equal(timer.elapsed, 5_000);
  assert.equal(timer.subject, '英語');
  assert.equal(timer.content, '長文');
  assert.equal(Object.hasOwn(timer, 'startedAt'), false);
});

test('invalid or negative persisted timer values safely return to idle', () => {
  const invalid = createContext({ stored: { status: 'running', elapsed: -1, startedAt: 100 } });
  assert.deepEqual(JSON.parse(JSON.stringify(vm.runInContext('focusTimer', invalid.context))), { status: 'idle', elapsed: 0 });
  const malformed = createContext();
  malformed.values.set('aster-focus-timer-v1', '{broken');
  assert.deepEqual(JSON.parse(JSON.stringify(malformed.context.loadFocusTimer())), { status: 'idle', elapsed: 0 });
});

test('timer persistence reports quota and storage failures instead of claiming success', () => {
  const { context } = createContext({ failWrites: true });
  assert.equal(context.persistFocusTimer(), false);
});

test('pausing a timer rolls in-memory state back when persistence fails', () => {
  const { context } = createContext({ failWrites: true, now: 20_000 });
  vm.runInContext("focusTimer={status:'running',elapsed:2_000,startedAt:15_000,subject:'数学',content:'演習'}", context);
  const before = JSON.stringify(vm.runInContext('focusTimer', context));
  context.pauseStudyTimer();
  assert.equal(JSON.stringify(vm.runInContext('focusTimer', context)), before);
});
