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
  assert.match(html, /let next=\{\.\.\.record\};delete next\.studyTaskId;db\.records\[index\]=next/);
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

test('deleteStudyTask restores the exact record backlink when save fails', () => {
  const vm = require('node:vm');
  const match = html.match(/function deleteStudyTask\(id\)\{[^\n]*\}/);
  assert.ok(match, 'deleteStudyTask must be present as a standalone function');
  const record = { id: 'record-1', studyTaskId: 'task-1', content: '数学', minutes: 45 };
  const task = { id: 'task-1', recordId: 'record-1', title: '数学' };
  const records = [record];
  const tasks = [task];
  let renders = 0;
  let toasts = 0;
  const context = {
    db: { records, studyTasks: tasks },
    ensureStudyTasks() {},
    save() { return false; },
    renderStudyTasks() { renders++; },
    toast() { toasts++; }
  };
  vm.runInNewContext(match[0], context);
  context.deleteStudyTask('task-1');
  assert.equal(context.db.records[0], record, 'rollback restores the original record object');
  assert.equal(context.db.records[0].studyTaskId, 'task-1');
  assert.equal(context.db.studyTasks[0], task, 'rollback restores the original task object');
  assert.equal(context.db.studyTasks.length, 1);
  assert.equal(renders, 0);
  assert.equal(toasts, 0);
});

test('deleteStudyTask success preserves the actual record and removes only its backlink', () => {
  const vm = require('node:vm');
  const match = html.match(/function deleteStudyTask\(id\)\{[^\n]*\}/);
  assert.ok(match);
  const record = { id: 'record-1', studyTaskId: 'task-1', content: '数学', minutes: 45 };
  const task = { id: 'task-1', recordId: 'record-1', title: '数学' };
  let saved = 0;
  let rendered = 0;
  let toasted = 0;
  const context = {
    db: { records: [record], studyTasks: [task] },
    ensureStudyTasks() {},
    save() { saved++; return true; },
    renderStudyTasks() { rendered++; },
    toast() { toasted++; }
  };
  vm.runInNewContext(match[0], context);
  context.deleteStudyTask('task-1');
  assert.equal(saved, 1);
  assert.equal(context.db.studyTasks.length, 0);
  assert.equal(context.db.records.length, 1);
  assert.notEqual(context.db.records[0], record, 'record update is immutable');
  assert.equal(context.db.records[0].id, 'record-1');
  assert.equal(context.db.records[0].content, '数学');
  assert.equal(Object.hasOwn(context.db.records[0], 'studyTaskId'), false);
  assert.equal(rendered, 1);
  assert.equal(toasted, 1);
});

test('deleteStudyTask without a linked record deletes only the planned task', () => {
  const vm = require('node:vm');
  const match = html.match(/function deleteStudyTask\(id\)\{[^\n]*\}/);
  assert.ok(match);
  const record = { id: 'unrelated-record', content: '英語', minutes: 30 };
  const task = { id: 'task-2', title: '数学' };
  const context = {
    db: { records: [record], studyTasks: [task] },
    ensureStudyTasks() {},
    save() { return true; },
    renderStudyTasks() {},
    toast() {}
  };
  vm.runInNewContext(match[0], context);
  context.deleteStudyTask('task-2');
  assert.equal(context.db.records[0], record);
  assert.equal(context.db.studyTasks.length, 0);
});
