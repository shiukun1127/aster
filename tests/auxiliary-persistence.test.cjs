const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function sourceLine(name) {
  const line = html.split('\n').find(value => value.startsWith('function ' + name + '('));
  assert.ok(line, name + ' must exist in app source');
  return line;
}

test('auxiliary storage helper reports successful writes', () => {
  const writes = [];
  const toasts = [];
  const helper = vm.runInNewContext(sourceLine('writeAuxiliaryStorage') + '; writeAuxiliaryStorage', {
    localStorage: { setItem: (key, value) => writes.push([key, value]) },
    toast: message => toasts.push(message),
  });
  assert.equal(helper('aster-pref', 'value'), true);
  assert.deepEqual(writes, [['aster-pref', 'value']]);
  assert.deepEqual(toasts, []);
});

test('auxiliary storage helper returns false and reports quota errors', () => {
  const toasts = [];
  const helper = vm.runInNewContext(sourceLine('writeAuxiliaryStorage') + '; writeAuxiliaryStorage', {
    localStorage: { setItem: () => { throw new Error('quota exceeded'); } },
    toast: message => toasts.push(message),
  });
  assert.equal(helper('aster-pref', 'value'), false);
  assert.match(toasts[0], /保存できなかった/);
});

test('home goal labels and completion UI update only after a successful write', () => {
  for (const name of ['editAsterGoals', 'toggleAsterGoal']) {
    const line = sourceLine(name);
    assert.match(line, /if\(!writeAuxiliaryStorage\([^;]+\)\)return/);
    assert.ok(line.indexOf('writeAuxiliaryStorage') < line.indexOf('updateAsterHome()'));
  }
});

test('starting and pausing the focus timer restore prior state after a failed write', () => {
  const start = sourceLine('startStudyTimer');
  const pause = sourceLine('pauseStudyTimer');
  assert.match(start, /const previous=focusTimer/);
  assert.match(start, /if\(!persistFocusTimer\(\)\)\{focusTimer=previous;renderFocusTimer\(\);return\}/);
  assert.match(pause, /const previous=focusTimer/);
  assert.match(pause, /if\(!persistFocusTimer\(\)\)\{focusTimer=previous;renderFocusTimer\(\);return\}/);
});

test('finishing the focus timer clears its persisted state before resetting the UI', () => {
  const line = sourceLine('finishStudyTimer');
  assert.ok(line.indexOf('localStorage.removeItem(TIMER_KEY)') < line.indexOf("focusTimer={status:'idle'"));
  assert.match(line, /catch\(error\)\{toast\([^}]+\);return\}/);
});

test('tutorial completion is not shown when its marker cannot be saved', () => {
  const line = sourceLine('closeTutorial');
  assert.match(line, /catch\(error\)\{toast\([^}]+\);return\}/);
  assert.ok(line.indexOf('localStorage.setItem') < line.indexOf("getElementById('tutorialModal')"));
});

test('app initialization tolerates unavailable local storage when reading tutorial state', () => {
  const line = sourceLine('init');
  assert.match(line, /let tutorialComplete=false;try\{tutorialComplete=localStorage\.getItem\('aster-tutorial-complete'\)==='1'\}catch\(error\)\{\}/);
});
