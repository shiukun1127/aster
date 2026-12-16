const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function extract(name) {
  const start = html.indexOf('function ' + name + '(');
  const end = html.indexOf(String.fromCharCode(10) + '}', start);
  assert.ok(start >= 0 && end >= 0, name + ' helper must exist');
  return html.slice(start, end + 2);
}
const helperSource = [extract('normalizePhotoArchivePath'), extract('uniquePhotoArchivePath'), extract('planPhotoImport')].join(String.fromCharCode(10));
const planPhotoImport = vm.runInNewContext(helperSource + '; planPhotoImport');

const entry = (name, size) => ({ name, _data: { uncompressedSize: size } });

test('photo import creates unique safe names and preserves existing archive entries', () => {
  const plan = planPhotoImport([
    entry('folder/holiday.jpg', 100),
    entry('other/holiday.jpg', 200),
    entry('../unsafe:name?.png', 300),
  ], ['holiday.jpg']);
  assert.deepEqual(plan.map(x => x.name), ['folder/holiday.jpg', 'other/holiday.jpg', 'unsafe_name_.png']);
  assert.deepEqual(plan.map(x => x.size), [100, 200, 300]);
});

test('photo import rejects archives with more than 500 images', () => {
  assert.throws(() => planPhotoImport(Array.from({ length: 501 }, (_, i) => entry(i + '.jpg', 1))), /500枚/);
});

test('photo import rejects a single image larger than 18 MiB', () => {
  assert.throws(() => planPhotoImport([entry('large.jpg', 18 * 1024 * 1024 + 1)]), /18MB/);
});

test('photo import rejects total uncompressed image size larger than 200 MiB', () => {
  const entries = Array.from({ length: 12 }, (_, i) => entry(i + '.jpg', 17 * 1024 * 1024));
  assert.throws(() => planPhotoImport(entries), /200MB/);
});

test('photo import rejects entries whose uncompressed size is unavailable', () => {
  assert.throws(() => planPhotoImport([{ name: 'unknown.jpg' }]), /サイズ不明/);
});
