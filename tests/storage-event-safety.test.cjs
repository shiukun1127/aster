const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const match = html.match(/function handleStorageChange\(event\)\{[\s\S]*?\n\}/);
assert.ok(match, 'handleStorageChange helper must exist');

function harness() {
  const state = { KEY: 'aster', lastKnownStorageValue: '{"records":[]}', storageConflictDetected: false, storageConflictRaw: null, notices: [] };
  const context = {
    KEY: state.KEY,
    lastKnownStorageValue: state.lastKnownStorageValue,
    storageConflictDetected: state.storageConflictDetected,
    storageConflictRaw: state.storageConflictRaw,
    showStorageSafetyNotice: message => state.notices.push(message),
  };
  const handle = vm.runInNewContext(match[0] + '; handleStorageChange', context);
  return { state, context, handle };
}

test('external write to the ASTER key blocks this tab and preserves its last-known payload', () => {
  const h = harness();
  h.handle({ key: 'aster', newValue: '{"records":[{"id":"new"}]}' });
  assert.equal(h.context.storageConflictDetected, true);
  assert.equal(h.context.storageConflictRaw, '{"records":[]}');
  assert.equal(h.state.notices.length, 1);
});

test('unrelated storage keys and unchanged ASTER values do not trigger a conflict', () => {
  const h = harness();
  h.handle({ key: 'other-app', newValue: 'changed' });
  h.handle({ key: 'aster', newValue: '{"records":[]}' });
  assert.equal(h.context.storageConflictDetected, false);
  assert.equal(h.state.notices.length, 0);
});

test('storage clear events are treated as a conflict', () => {
  const h = harness();
  h.handle({ key: null, newValue: null });
  assert.equal(h.context.storageConflictDetected, true);
  assert.equal(h.context.storageConflictRaw, '{"records":[]}');
});
