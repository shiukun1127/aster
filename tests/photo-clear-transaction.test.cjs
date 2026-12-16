const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const match = html.match(/async function clearPhotos\\(\\)\\{[^\\n]*\\}/);
assert.ok(match, 'clearPhotos must exist');

function harness(outcome) {
  const status = { textContent: '' };
  const toasts = [];
  const photos = [{ name: 'keep.jpg' }];
  let mode = null;
  let clearCalled = false;
  let renderCount = 0;
  const context = {
    confirm: () => true,
    async openPhotoDB() {},
    photoDB: {
      transaction(_store, nextMode) {
        mode = nextMode;
        const tx = {
          error: null,
          objectStore() {
            return {
              clear() {
                clearCalled = true;
                const request = {};
                queueMicrotask(() => {
                  if (typeof request.onsuccess === 'function') request.onsuccess();
                  if (outcome === 'commit') {
                    setTimeout(() => tx.oncomplete && tx.oncomplete(), 5);
                  } else {
                    setTimeout(() => {
                      tx.error = new Error('quota or transaction abort');
                      if (tx.onabort) tx.onabort();
                    }, 5);
                  }
                });
                return request;
              },
            };
          },
        };
        return tx;
      },
    },
    photoItems: photos,
    renderPhotos() { renderCount++; },
    document: { getElementById(id) { return id === 'photoImportStatus' ? status : null; } },
    toast(message) { toasts.push(message); },
    setTimeout,
    queueMicrotask,
    Error,
  };
  const clearPhotos = vm.runInNewContext(match[0] + '; clearPhotos', context);
  return { clearPhotos, context, status, toasts, photos, get mode() { return mode; }, get clearCalled() { return clearCalled; }, get renderCount() { return renderCount; } };
}

test('photo UI updates only after the IndexedDB deletion transaction commits', async () => {
  const h = harness('commit');
  let settled = false;
  const operation = h.clearPhotos().then(() => { settled = true; });
  await new Promise(resolve => setTimeout(resolve, 1));
  assert.equal(settled, false, 'request success alone must not settle the operation');
  await operation;
  assert.equal(h.mode, 'readwrite');
  assert.equal(h.clearCalled, true);
  assert.deepEqual(h.context.photoItems, []);
  assert.equal(h.renderCount, 1);
  assert.match(h.status.textContent, /削除したよ/);
  assert.ok(h.toasts.includes('写真を削除したよ'));
});

test('aborted photo deletion preserves the existing in-memory album and reports failure', async () => {
  const h = harness('abort');
  await h.clearPhotos();
  assert.equal(h.mode, 'readwrite');
  assert.equal(h.clearCalled, true);
  assert.equal(h.context.photoItems, h.photos);
  assert.equal(h.context.photoItems.length, 1);
  assert.equal(h.context.photoItems[0].name, 'keep.jpg');
  assert.equal(h.renderCount, 0);
  assert.match(h.status.textContent, /そのまま残している/);
  assert.ok(h.toasts.includes('削除できなかったよ'));
});
