const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('photo archive reuses its open database connection', () => {
  const body = source.split('\n').find(line => line.startsWith('function openPhotoDB()')) || '';
  assert.ok(body.startsWith('function openPhotoDB(){if(photoDB)return Promise.resolve(photoDB);'));
});

test('photo archive reports blocked opens without prematurely rejecting the pending request', () => {
  const body = source.split('\n').find(line => line.startsWith('function openPhotoDB()')) || '';
  assert.match(body, /req\.onblocked=\(\)=>\{let status=document\.getElementById\('photoImportStatus'\)/);
  assert.ok(body.indexOf('req.onblocked=') < body.indexOf('req.onsuccess='));
  assert.doesNotMatch(body, /req\.onblocked=[^;]*reject\(/);
});

test('photo archive closes stale connections when another tab requests a version change', () => {
  const body = source.split('\n').find(line => line.startsWith('function openPhotoDB()')) || '';
  assert.match(body, /photoDB\.onversionchange=\(\)=>\{photoDB\.close\(\);photoDB=null;/);
});

test('photo archive load failures are visible in settings instead of only the console', () => {
  const body = source.split('\n').find(line => line.startsWith('async function loadPhotos()')) || '';
  assert.ok(body.includes("status.textContent='写真アーカイブを開けなかったよ。ブラウザの空き容量やほかのタブを確認してね。'"));
});
