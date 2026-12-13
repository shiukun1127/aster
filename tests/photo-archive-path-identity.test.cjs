const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const importPhotoZip = source.split('\n').find(line => line.startsWith('async function importPhotoZip(')) || '';

test('photo archive keys retain ZIP folder paths instead of colliding on basename', () => {
  assert.match(importPhotoZip, /let name=f\.name\.split\('\\/'\)\.filter\(part=>part&&part!=='.'&&part!=='\.\.'\)\.join\('\\/'\)/);
  assert.match(importPhotoZip, /let record=\{name,blob,type:blob\.type\|\|'image\/jpeg',addedAt:Date\.now\(\)\}/);
  assert.doesNotMatch(importPhotoZip, /let name=f\.name\.split\('\\/'\)\.pop\(\)/);
});

test('photo archive import continues to ignore metadata and unsupported files', () => {
  assert.match(importPhotoZip, /!f\.name\.startsWith\('__MACOSX\\/'\)/);
  assert.match(importPhotoZip, /!f\.name\.split\\('\\/'\\)\\.pop\\(\\)\\.startsWith\\('\\._'\\)/);
  assert.match(importPhotoZip, /\\\\\.\(jpe\\?g\|png\|webp\|gif\)\$/i);
});
