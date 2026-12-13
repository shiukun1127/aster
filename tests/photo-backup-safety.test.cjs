const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const match = html.match(/async function exportPhotoZip\(\)\{[\s\S]*?\n\}/);
assert.ok(match, 'photo archive export function must exist');

test('photo archive export creates a ZIP with unique safe filenames and skips invalid entries', async () => {
  class FakeZip {
    constructor() { this.entries = []; FakeZip.latest = this; }
    file(name, blob) { this.entries.push({ name, blob }); }
    async generateAsync() { return new Blob(['zip']); }
  }
  const status = { textContent: '' };
  const button = { disabled: false, textContent: '' };
  const anchor = { href: '', download: '', click() {}, remove() {} };
  const clicks = [];
  const context = {
    window: { JSZip: FakeZip },
    JSZip: FakeZip,
    openPhotoDB: async () => {},
    photoTransaction: () => ({
      getAll: () => {
        const request = {};
        queueMicrotask(() => {
          request.result = [
            { name: 'same.jpg', blob: { size: 4 } },
            { name: 'folder/same.jpg', blob: { size: 5 } },
            { name: '../unsafe?.png', blob: { size: 6 } },
            { name: 'empty.jpg', blob: { size: 0 } },
          ];
          request.onsuccess();
        });
        return request;
      }
    }),
    document: {
      getElementById: id => id === 'photoImportStatus' ? status : button,
      createElement: () => anchor,
      body: { appendChild: () => {} },
    },
    URL: { createObjectURL: () => 'blob:photo-zip', revokeObjectURL: () => {} },
    setTimeout: () => {},
    iso: () => '2026-12-13',
    toast: message => clicks.push(message),
    Blob,
  };
  const exportPhotoZip = vm.runInNewContext(match[0] + '; exportPhotoZip', context);
  await exportPhotoZip();
  const names = FakeZip.latest.entries.map(entry => entry.name);
  assert.equal(names.length, 3);
  assert.equal(new Set(names.map(name => name.toLowerCase())).size, 3);
  assert.ok(names.every(name => !name.includes('/') && !name.includes('\\')));
  assert.ok(names.some(name => name === 'same.jpg'));
  assert.ok(names.some(name => name === 'same (2).jpg'));
  assert.ok(names.some(name => name === 'unsafe_.png'));
  assert.equal(anchor.download, 'aster-photos-2026-12-13.zip');
  assert.equal(button.disabled, false);
  assert.match(status.textContent, /3枚を書き出したよ/);
  assert.ok(clicks.some(message => message.includes('3枚')));
});

test('settings clearly explains that JSON data backup excludes the separate photo archive', () => {
  assert.match(html, /JSONバックアップに写真は含まれない/);
  assert.match(html, /写真アーカイブを書き出す/);
});
