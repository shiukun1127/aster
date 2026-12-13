const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function extract(name) {
  const start = source.indexOf('function ' + name + '(');
  const end = source.indexOf(String.fromCharCode(10) + '}', start);
  assert.ok(start >= 0 && end >= 0, name + ' helper must exist');
  return source.slice(start, end + 2);
}
const helpers = [
  extract('normalizePhotoArchivePath'),
  extract('uniquePhotoArchivePath'),
  extract('planPhotoImport'),
  extract('planPhotoExport')
].join(String.fromCharCode(10));
const context = vm.runInNewContext(helpers + '; ({planPhotoImport,planPhotoExport})');

const entry = (name, size = 12) => ({ name, _data: { uncompressedSize: size } });

test('photo archive keys preserve folder paths and distinguish same basenames', () => {
  const plan = context.planPhotoImport([
    entry('trip/IMG_001.jpg'),
    entry('school/IMG_001.jpg')
  ]);
  assert.equal(JSON.stringify(plan.map(item => item.name)), JSON.stringify(['trip/IMG_001.jpg', 'school/IMG_001.jpg']));
});

test('photo archive path normalization removes traversal segments and sanitizes unsafe characters', () => {
  const plan = context.planPhotoImport([
    entry('../unsafe:name?.png'),
    entry('folder/./nested/../../safe.jpg')
  ]);
  assert.equal(JSON.stringify(plan.map(item => item.name)), JSON.stringify(['unsafe_name_.png', 'folder/nested/safe.jpg']));
  assert.ok(plan.every(item => !item.name.startsWith('/') && !item.name.split('/').includes('..')));
});

test('duplicate entries in the same folder receive a unique suffix without colliding with other folders', () => {
  const plan = context.planPhotoImport([
    entry('trip/IMG_001.jpg'),
    entry('trip/IMG_001.jpg'),
    entry('school/IMG_001.jpg')
  ]);
  assert.equal(JSON.stringify(plan.map(item => item.name)), JSON.stringify([
    'trip/IMG_001.jpg',
    'trip/IMG_001 (2).jpg',
    'school/IMG_001.jpg'
  ]));
});

test('photo archive export retains normalized folder paths', () => {
  const plan = context.planPhotoExport([
    { name: 'trip/IMG_001.jpg', blob: { size: 4 } },
    { name: 'school/IMG_001.jpg', blob: { size: 5 } }
  ]);
  assert.equal(JSON.stringify(plan.files.map(item => item.name)), JSON.stringify(['trip/IMG_001.jpg', 'school/IMG_001.jpg']));
});
