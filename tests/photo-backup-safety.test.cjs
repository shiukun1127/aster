const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const exportMatch = html.match(/async function exportPhotoZip\(\)\{[\s\S]*?\n\}/);
function extract(name) {
  const start = html.indexOf('function ' + name + '(');
  const end = html.indexOf(String.fromCharCode(10) + '}', start);
  assert.ok(start >= 0 && end >= 0, name + ' helper must exist');
  return html.slice(start, end + 2);
}
const helperSource = [extract('normalizePhotoArchivePath'), extract('uniquePhotoArchivePath'), extract('planPhotoExport')].join(String.fromCharCode(10));
assert.ok(exportMatch, 'photo archive export function must exist');

function planner() {
  return vm.runInNewContext(helperSource + '; planPhotoExport', {});
}

test('photo export planner sanitizes names, de-duplicates, and skips invalid entries', () => {
  const plan = planner()([
    { name: 'same.jpg', blob: { size: 4 } },
    { name: 'folder/same.jpg', blob: { size: 5 } },
    { name: '../unsafe?.png', blob: { size: 6 } },
    { name: 'empty.jpg', blob: { size: 0 } },
  ]);
  assert.equal(JSON.stringify(plan.files.map(file => file.name)), JSON.stringify(['same.jpg', 'folder/same.jpg', 'unsafe_.png']));
  assert.equal(plan.totalBytes, 15);
  assert.equal(plan.skipped, 1);
});

test('photo export planner enforces per-file, total-size, and file-count limits', () => {
  const plan = planner();
  function errorMessage(run) { try { run(); } catch (error) { return String(error.message); } return ''; }
  assert.match(errorMessage(() => plan([{ name: 'large.jpg', blob: { size: 18 * 1024 * 1024 + 1 } }])), /18MB/);
  const totalLimitError = errorMessage(() => plan(Array.from({ length: 12 }, (_, i) => ({ name: i + '.jpg', blob: { size: 18 * 1024 * 1024 } }))));
  assert.match(totalLimitError, /200MB/);
  assert.match(errorMessage(() => plan(Array.from({ length: 501 }, (_, i) => ({ name: i + '.jpg', blob: { size: 1 } })))), /500枚/);
});

test('photo archive export validates generated ZIP entry count and sizes before download', async () => {
  class FakeZip {
    constructor() { this.entries = []; FakeZip.latest = this; }
    file(name, blob) { this.entries.push({ name, blob }); }
    async generateAsync() { return new Blob(['zip']); }
    static async loadAsync() {
      return { files: Object.fromEntries(FakeZip.latest.entries.map(entry => [entry.name, { dir: false, _data: { uncompressedSize: entry.blob.size } }])) };
    }
  }
  const status = { textContent: '' };
  const button = { disabled: false, textContent: '' };
  const anchor = { href: '', download: '', clicked: false, click() { this.clicked = true; }, remove() {} };
  const toasts = [];
  const context = {
    window: { JSZip: FakeZip }, JSZip: FakeZip, planPhotoExport: planner(), recordBackupExport() {},
    openPhotoDB: async () => {},
    photoTransaction: () => ({ getAll: () => {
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
    } }),
    document: {
      getElementById: id => id === 'photoImportStatus' ? status : button,
      createElement: () => anchor, body: { appendChild() {} },
    },
    URL: { createObjectURL: () => 'blob:photo-zip', revokeObjectURL() {} },
    setTimeout() {}, iso: () => '2026-12-13', toast: message => toasts.push(message), Blob,
  };
  const exportPhotoZip = vm.runInNewContext(exportMatch[0] + '; exportPhotoZip', context);
  await exportPhotoZip();
  const names = FakeZip.latest.entries.map(entry => entry.name);
  assert.equal(names.length, 3);
  assert.equal(new Set(names.map(name => name.toLowerCase())).size, 3);
  assert.ok(names.every(name => !name.startsWith('/') && !name.split('/').includes('..') && !name.includes('\\\\')));
  assert.ok(names.includes('same.jpg'));
  assert.ok(names.includes('folder/same.jpg'));
  assert.ok(names.includes('unsafe_.png'));
  assert.equal(anchor.clicked, true);
  assert.equal(anchor.download, 'aster-photos-2026-12-13.zip');
  assert.equal(button.disabled, false);
  assert.match(status.textContent, /ZIP検証済み/);
  assert.ok(toasts.some(message => message.includes('3枚')));
});

test('photo ZIP export is blocked when the archive exceeds safe per-image limits', async () => {
  class FakeZip { constructor() {} file() { throw new Error('must not build ZIP'); } }
  const status = { textContent: '' }, button = { disabled: false, textContent: '' };
  const anchor = { clicked: false, click() { this.clicked = true; }, remove() {} };
  const context = {
    window: { JSZip: FakeZip }, JSZip: FakeZip, planPhotoExport: planner(),
    openPhotoDB: async () => {},
    photoTransaction: () => ({ getAll: () => {
      const request = {};
      queueMicrotask(() => { request.result = [{ name: 'too-big.jpg', blob: { size: 19 * 1024 * 1024 } }]; request.onsuccess(); });
      return request;
    } }),
    document: { getElementById: id => id === 'photoImportStatus' ? status : button, createElement: () => anchor, body: { appendChild() {} } },
    URL: { createObjectURL() { throw new Error('download must not start'); } },
    setTimeout() {}, iso: () => '2026-12-13', toast() {}, Blob,
  };
  const exportPhotoZip = vm.runInNewContext(exportMatch[0] + '; exportPhotoZip', context);
  await exportPhotoZip();
  assert.equal(anchor.clicked, false);
  assert.match(status.textContent, /18MB/);
  assert.equal(button.disabled, false);
});

test('settings clearly explains that JSON data backup excludes the separate photo archive', () => {
  assert.match(html, /JSONバックアップに写真は含まれない/);
  assert.match(html, /写真アーカイブを書き出す/);
});
