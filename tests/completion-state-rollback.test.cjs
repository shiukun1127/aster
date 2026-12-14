const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function sourceLine(name) {
  const line = html.split(String.fromCharCode(10)).find(value => value.startsWith('function ' + name + '('));
  assert.ok(line, name + ' must exist');
  return line;
}
function run(name, db, args) {
  const calls = { render: 0 };
  const context = {
    db,
    ensureStudyTasks() {},
    ensureCurricula() {},
    save: () => false,
    renderStudyTasks: () => calls.render++,
    renderCurricula: () => calls.render++,
    Date
  };
  const fn = vm.runInNewContext(sourceLine(name) + ';' + name, context);
  fn(...args);
  return { db: context.db, calls };
}

test('failed study-task completion restores done and the previous completedAt timestamp', () => {
  const task = { id: 'task-1', done: false, completedAt: '2026-12-12T10:00:00.000Z' };
  const result = run('toggleStudyTask', { studyTasks: [task] }, ['task-1', true]);
  assert.equal(result.db.studyTasks[0].done, false);
  assert.equal(result.db.studyTasks[0].completedAt, '2026-12-12T10:00:00.000Z');
  assert.equal(result.calls.render, 0);
});

test('failed study-task completion removes completedAt when the old record had no timestamp', () => {
  const result = run('toggleStudyTask', { studyTasks: [{ id: 'task-1', done: false }] }, ['task-1', true]);
  assert.equal(result.db.studyTasks[0].done, false);
  assert.equal(Object.hasOwn(result.db.studyTasks[0], 'completedAt'), false);
});

test('failed curriculum-unit completion restores done and the previous completedAt timestamp', () => {
  const unit = { id: 'unit-1', done: false, completedAt: '2026-12-12T10:00:00.000Z' };
  const result = run('toggleCurriculumUnit', { curricula: [{ id: 'course-1', units: [unit] }] }, ['course-1', 'unit-1', true]);
  assert.equal(result.db.curricula[0].units[0].done, false);
  assert.equal(result.db.curricula[0].units[0].completedAt, '2026-12-12T10:00:00.000Z');
  assert.equal(result.calls.render, 0);
});

test('failed curriculum-unit completion removes completedAt when the old unit had no timestamp', () => {
  const result = run('toggleCurriculumUnit', { curricula: [{ id: 'course-1', units: [{ id: 'unit-1', done: false }] }] }, ['course-1', 'unit-1', true]);
  assert.equal(result.db.curricula[0].units[0].done, false);
  assert.equal(Object.hasOwn(result.db.curricula[0].units[0], 'completedAt'), false);
});
