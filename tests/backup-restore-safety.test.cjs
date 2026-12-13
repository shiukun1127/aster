const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const match = html.match(/function commitBackupRestore\(x\)\{[\s\S]*?\n\}/);
assert.ok(match, 'commitBackupRestore helper must exist');

function harness(saveResult) {
  const original = { records: [{ id: 'old' }], goal: 180 };
  const context = {
    db: original,
    blank: () => ({ records: [], reports: [], goal: 180 }),
    save: () => saveResult,
  };
  const commit = vm.runInNewContext(match[0] + '; commitBackupRestore', context);
  return { context, original, commit };
}

test('backup restore rolls back the complete in-memory state when persistence fails', () => {
  const h = harness(false);
  assert.equal(h.commit({ records: [{ id: 'new' }], goal: 240 }), false);
  assert.equal(h.context.db, h.original);
  assert.deepEqual(JSON.parse(JSON.stringify(h.context.db)), { records: [{ id: 'old' }], goal: 180 });
});

test('backup restore commits merged defaults and imported data only after persistence succeeds', () => {
  const h = harness(true);
  assert.equal(h.commit({ records: [{ id: 'new' }], goal: 240 }), true);
  assert.notEqual(h.context.db, h.original);
  assert.deepEqual(JSON.parse(JSON.stringify(h.context.db)), { records: [{ id: 'new' }], reports: [], goal: 240 });
});
