const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('photo archive writes resolve only after the IndexedDB transaction commits', () => {
  const body = source.split('\n').find(line => line.startsWith('function putPhotoRecord(')) || '';
  assert.match(body, /tx\.oncomplete=\(\)=>resolve\(\)/);
  assert.match(body, /tx\.onerror=\(\)=>reject\(/);
  assert.match(body, /tx\.onabort=\(\)=>reject\(/);
  assert.ok(body.indexOf('tx.oncomplete=') > body.indexOf("tx.objectStore('photos').put(record)"));
});

test('photo import separates oversized files from actual persistence failures', () => {
  const body = source.split('\n').find(line => line.startsWith('async function importPhotoZip(')) || '';
  assert.ok(body.includes('let added=0,failed=0,oversized=0,lastError='));
  assert.ok(body.includes('oversized++;continue'));
  assert.ok(body.includes('await putPhotoRecord(record)'));
  assert.ok(body.includes('lastError=e&&e.name?e.name'));
  assert.ok(body.includes("'枚は18MB超で除外'"));
  assert.ok(body.includes("'枚は保存失敗（'"));
});
