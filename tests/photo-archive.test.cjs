const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js/photo-archive.js'), 'utf8');
const context = { window: {}, console, Date, Math, Set };
vm.createContext(context);
vm.runInContext(source, context);

test('photo archive IDs are distinct even when filenames match', () => {
  const first = context.createPhotoArchiveId();
  const second = context.createPhotoArchiveId();
  assert.equal(typeof first, 'string');
  assert.notEqual(first, second);
});

test('photo export preserves duplicate filenames with deterministic suffixes', () => {
  const used = new Set();
  assert.equal(context.createUniquePhotoExportName('memory.jpg', used), 'memory.jpg');
  assert.equal(context.createUniquePhotoExportName('memory.jpg', used), 'memory (2).jpg');
  assert.equal(context.createUniquePhotoExportName('MEMORY.JPG', used), 'MEMORY (3).JPG');
  assert.equal(context.createUniquePhotoExportName('portrait.png', used), 'portrait.png');
});

test('photo export handles extensionless names and nested paths safely', () => {
  const used = new Set();
  assert.equal(context.createUniquePhotoExportName('folder/archive', used), 'archive');
  assert.equal(context.createUniquePhotoExportName('archive', used), 'archive (2)');
});


test('photo archive upgrades legacy filename keys without deleting the old store', () => {
  assert.match(source, /indexedDB\.open\('aster-photo-archive',2\)/);
  assert.match(source, /createObjectStore\('photosById',\{keyPath:'id'\}\)/);
  assert.match(source, /event\.oldVersion<2/);
  assert.match(source, /id:'legacy:'\+record\.name/);
  assert.match(source, /transaction\('photosById',mode\)/);
});

test('photo import assigns independent IDs and export disambiguates duplicate names', () => {
  assert.match(source, /id:createPhotoArchiveId\(\),name,blob/);
  assert.match(source, /createUniquePhotoExportName\(item\.name,usedNames\)/);
});


test('photo import budget leaves storage headroom and caps each batch at 100 MB', () => {
  const max = 100 * 1024 * 1024;
  assert.equal(context.photoImportBudget(null), max);
  assert.equal(context.photoImportBudget({ quota: 500 * 1024 * 1024, usage: 100 * 1024 * 1024 }), max);
  assert.equal(context.photoImportBudget({ quota: 500 * 1024 * 1024, usage: 400 * 1024 * 1024 }), 25 * 1024 * 1024);
  assert.equal(context.photoImportBudget({ quota: 500 * 1024 * 1024, usage: 430 * 1024 * 1024 }), 0);
});
