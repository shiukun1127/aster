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

const saveMatch = html.match(/function save\(\)\{[\s\S]*?\n\}/);
assert.ok(saveMatch, 'save helper must exist');

function sharedStorageHarness(initialRaw) {
  const storage = new Map([['aster-data-v1', initialRaw]]);
  const createTab = data => {
    const context = {
      KEY: 'aster-data-v1',
      storageRecoveryRequired: false,
      storageConflictDetected: false,
      storageConflictRaw: null,
      lastKnownStorageValue: initialRaw,
      db: data,
      localStorage: {
        getItem: key => storage.has(key) ? storage.get(key) : null,
        setItem: (key, value) => storage.set(key, String(value)),
      },
      toast: () => {},
      showStorageSafetyNotice: () => {},
    };
    const save = vm.runInNewContext(saveMatch[0] + '; save', context);
    const handle = vm.runInNewContext(match[0] + '; handleStorageChange', context);
    return { context, save, handle };
  };
  return { storage, createTab };
}

test('two-tab event simulation blocks the stale tab after another tab commits', () => {
  const initial = JSON.stringify({ records: [{ id: 'base' }] });
  const h = sharedStorageHarness(initial);
  const tabA = h.createTab({ records: [{ id: 'base' }, { id: 'a' }] });
  const tabB = h.createTab({ records: [{ id: 'base' }, { id: 'b' }] });
  assert.equal(tabA.save(), true);
  const latest = h.storage.get('aster-data-v1');
  tabB.handle({ key: 'aster-data-v1', newValue: latest });
  assert.equal(tabB.context.storageConflictDetected, true);
  assert.equal(tabB.save(), false);
  assert.equal(h.storage.get('aster-data-v1'), latest);
  assert.equal(tabB.context.storageConflictRaw, initial);
});

test('compare-before-write blocks a stale tab even when its storage event was missed', () => {
  const initial = JSON.stringify({ records: [{ id: 'base' }] });
  const h = sharedStorageHarness(initial);
  const tabA = h.createTab({ records: [{ id: 'base' }, { id: 'a' }] });
  const tabB = h.createTab({ records: [{ id: 'base' }, { id: 'b' }] });
  assert.equal(tabA.save(), true);
  const latest = h.storage.get('aster-data-v1');
  assert.equal(tabB.save(), false);
  assert.equal(h.storage.get('aster-data-v1'), latest);
  assert.equal(tabB.context.storageConflictDetected, true);
  assert.equal(tabB.context.storageConflictRaw, initial);
});
