const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('study record form has a dedicated optional task reference', () => {
  assert.match(html, /<input type="hidden" id="studyTaskId">/);
  assert.match(html, /document\.getElementById\('studyTaskId'\)\.value=r\.studyTaskId\|\|''/);
});

test('creating a record from a task preserves a stable task-to-record link', () => {
  assert.match(html, /studyTaskId\?\(db\.studyTasks\|\|\[\]\)\.find\(t=>t\.id===studyTaskId\)/);
  assert.match(html, /task\.recordId=r\.id/);
  assert.match(html, /studyTaskId\?\{studyTaskId\}:existing&&existing\.studyTaskId/);
});

test('a task cannot create duplicate records and reopens its existing record', () => {
  assert.match(html, /linkedTask\.recordId&&linkedTask\.recordId!==id/);
  assert.match(html, /if\(t\.recordId&&db\.records\.some\(r=>r\.id===t\.recordId\)\)\{editRecord\(t\.recordId\)/);
});

test('record deletion clears the task backlink without deleting the plan', () => {
  assert.match(html, /if\(t\.recordId===id\)delete t\.recordId/);
});

test('deleting a plan preserves the actual study record and removes its stale reference', () => {
  assert.match(html, /if\(record\)delete record\.studyTaskId/);
  assert.match(html, /計画を削除したよ。実際の学習記録は残してあるよ/);
});

test('failed saves roll back both record and task-link mutations', () => {
  assert.match(html, /if\(!save\(\)\)\{db\.records=previousRecords;if\(Array\.isArray\(db\.studyTasks\)\)db\.studyTasks=previousTasks;return\}/);
  assert.match(html, /if\(!save\(\)\)\{db\.records=previous;if\(Array\.isArray\(db\.studyTasks\)\)db\.studyTasks=tasks;return\}/);
});

test('inline application JavaScript parses without syntax errors', () => {
  const vm = require('node:vm');
  let cursor = 0;
  let parsed = 0;
  while (true) {
    const start = html.indexOf('<script', cursor);
    if (start < 0) break;
    const openEnd = html.indexOf('>', start);
    const close = html.indexOf('</script>', openEnd);
    assert.ok(openEnd >= 0 && close >= 0, 'script tag must be closed');
    const attrs = html.slice(start, openEnd);
    const body = html.slice(openEnd + 1, close);
    if (!attrs.includes('src=') && body.trim()) {
      new vm.Script(body, { filename: 'index.html:inline-script' });
      parsed++;
    }
    cursor = close + '</script>'.length;
  }
  assert.ok(parsed > 0, 'expected an inline application script');
});
