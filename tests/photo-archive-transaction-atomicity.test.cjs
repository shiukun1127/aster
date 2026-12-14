const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const match = html.match(/function putPhotoRecordsAtomically\(records\)\{[\s\S]*?\n\}/);
assert.ok(match, 'atomic photo write helper must exist');

function harness() {
  const writes = [];
  const tx = {
    oncomplete: null,
    onerror: null,
    onabort: null,
    objectStore(name) {
      assert.equal(name, 'photos');
      return { put(record) { writes.push(record); } };
    }
  };
  const context = { photoDB: { transaction(name, mode) {
    assert.equal(name, 'photos');
    assert.equal(mode, 'readwrite');
    return tx;
  } } };
  const put = vm.runInNewContext(match[0] + '; putPhotoRecordsAtomically', context);
  return { tx, writes, put };
}

test('photo batch writes resolve only after the IndexedDB transaction completes', async () => {
  const h = harness();
  let resolved = false;
  const promise = h.put([{ name: 'one.jpg' }, { name: 'two.jpg' }]).then(() => { resolved = true; });
  assert.equal(h.writes.length, 2);
  await Promise.resolve();
  assert.equal(resolved, false);
  h.tx.oncomplete();
  await promise;
  assert.equal(resolved, true);
});

test('photo batch writes reject when the transaction aborts', async () => {
  const h = harness();
  const promise = h.put([{ name: 'one.jpg' }]);
  h.tx.onabort();
  await assert.rejects(promise, /photo transaction aborted/);
});

test('photo batch writes reject on transaction errors', async () => {
  const h = harness();
  const promise = h.put([{ name: 'one.jpg' }]);
  h.tx.error = new Error('quota exceeded');
  h.tx.onerror();
  await assert.rejects(promise, /quota exceeded/);
});
