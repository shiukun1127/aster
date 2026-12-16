const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const match = html.match(/function save\(\)\{[\s\S]*?\n\}/);
assert.ok(match, 'save helper must exist in app source');

function createSaveHarness(overrides = {}) {
  const state = {
    KEY: 'aster',
    db: { records: [{ id: 'r1' }] },
    storageRecoveryRequired: false,
    storageConflictDetected: false,
    storageConflictRaw: null,
    lastKnownStorageValue: '{"records":[]}',
    storageValue: '{"records":[]}',
    writes: 0,
    notices: [],
    toasts: [],
    throwOnWrite: false,
    throwOnRead: false,
  };
  const context = {
    KEY: state.KEY,
    db: state.db,
    storageRecoveryRequired: state.storageRecoveryRequired,
    storageConflictDetected: state.storageConflictDetected,
    storageConflictRaw: state.storageConflictRaw,
    lastKnownStorageValue: state.lastKnownStorageValue,
    localStorage: {
      getItem: () => { if (state.throwOnRead) throw new Error('storage unavailable'); return state.storageValue; },
      setItem: (key, value) => {
        state.writes++;
        if (state.throwOnWrite) throw new Error('quota exceeded');
        state.storageValue = value;
      },
    },
    showStorageSafetyNotice: message => state.notices.push(message),
    toast: message => state.toasts.push(message),
  };
  Object.assign(state, overrides);
  context.db = state.db;
  context.storageRecoveryRequired = state.storageRecoveryRequired;
  context.storageConflictDetected = state.storageConflictDetected;
  context.storageConflictRaw = state.storageConflictRaw;
  context.lastKnownStorageValue = state.lastKnownStorageValue;
  context.localStorage.getItem = () => { if (state.throwOnRead) throw new Error('storage unavailable'); return state.storageValue; };
  context.localStorage.setItem = (key, value) => {
    state.writes++;
    if (state.throwOnWrite) throw new Error('quota exceeded');
    state.storageValue = value;
  };
  const save = vm.runInNewContext(match[0] + '; save', context);
  return { state, context, save };
}

test('save commits serialized state and advances the last-known value only after success', () => {
  const h = createSaveHarness();
  assert.equal(h.save(), true);
  assert.deepEqual(JSON.parse(h.state.storageValue), h.state.db);
  assert.equal(h.context.lastKnownStorageValue, h.state.storageValue);
  assert.equal(h.state.writes, 1);
});

test('save returns false on storage write failure and keeps last-known value unchanged', () => {
  const h = createSaveHarness({ throwOnWrite: true });
  const previous = h.context.lastKnownStorageValue;
  assert.equal(h.save(), false);
  assert.equal(h.context.lastKnownStorageValue, previous);
  assert.equal(h.state.writes, 1);
  assert.match(h.state.toasts[0], /保存できなかった/);
});

test('save detects an external write before overwriting newer data', () => {
  const h = createSaveHarness({ storageValue: '{"records":[{"id":"newer"}]}' });
  assert.equal(h.save(), false);
  assert.equal(h.state.writes, 0);
  assert.equal(h.context.storageConflictDetected, true);
  assert.equal(h.state.storageValue, '{"records":[{"id":"newer"}]}');
  assert.equal(h.state.notices.length, 1);
});

test('save refuses to write while malformed source data is in recovery mode', () => {
  const h = createSaveHarness({ storageRecoveryRequired: true });
  assert.equal(h.save(), false);
  assert.equal(h.state.writes, 0);
  assert.equal(h.state.storageValue, '{"records":[]}');
  assert.match(h.state.toasts[0], /元データを保護中/);
});


test('every application save call is guarded by a failure branch', () => {
  const calls = [...html.matchAll(/save\s*\(\s*\)/g)].length - 1; // exclude the function declaration
  const guarded = [...html.matchAll(/if\s*\(\s*!save\s*\(\s*\)\s*\)/g)].length + [...html.matchAll(/if\s*\(\s*readSnapshot\.changed\s*&&\s*!save\s*\(\s*\)\s*\)/g)].length;
  assert.equal(calls, 47, 'review all save call sites when this count changes');
  assert.equal(guarded, calls, 'every mutation must handle a failed save');
});


test('save refuses to overwrite when localStorage cannot be read', () => {
  const h = createSaveHarness({ throwOnRead: true });
  const previous = h.context.lastKnownStorageValue;
  assert.equal(h.save(), false);
  assert.equal(h.context.lastKnownStorageValue, previous);
  assert.equal(h.state.writes, 0);
  assert.match(h.state.toasts[0], /保存できなかった/);
});
