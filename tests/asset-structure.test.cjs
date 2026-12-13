const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const quests = fs.readFileSync(path.join(root, 'js/quests-calendar.js'), 'utf8');
const storage = fs.readFileSync(path.join(root, 'js/data-storage.js'), 'utf8');

test('application styles are loaded from an external stylesheet', () => {
  assert.match(html, /<link rel="stylesheet" href="\.\/styles\.css">/);
  assert.doesNotMatch(html, /<style(?:\s|>)/i);
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  assert.ok(css.length > 10000, 'the extracted stylesheet should not be empty');
});

test('service worker precaches the extracted stylesheet under a new cache version', () => {
  assert.match(sw, /const CACHE='aster-shell-v104'/);
  assert.match(sw, /const REQUIRED_FILES=/);
  assert.match(sw, /const OPTIONAL_FILES=\['\.\/assets\/home-scenes\.webp','\.\/assets\/lilia\.webp'\]/);
  assert.match(sw, /'\.\/styles\.css'/);
  assert.match(sw, /const IMAGE_CACHE='aster-images-v1'/);
  assert.match(sw, /MAX_RUNTIME_IMAGES=30/);
});

test('weekly learning stats uses the shared date-aware week boundary helper', () => {
  assert.equal((html.match(/function weekStart\(/g) || []).length, 1);
  assert.match(html, /function weekStart\(d=new Date\(\)\)/);
  assert.match(quests, /function weeklyLearningStats\(today=iso\(new Date\(\)\)\)\{let start=weekStart\(new Date\(today\+'T12:00:00'\)\)/);
});

test('feature scripts load in dependency order and compile without global collisions', () => {
  const paths = [...html.matchAll(/<script src="\.\/(js\/[^"]+)"><\/script>/g)].map(match => match[1]);
  const expected = [
    'js/data-storage.js',
    'js/photo-archive.js',
    'js/focus-timer.js',
    'js/study-tasks.js',
    'js/spaced-review.js',
    'js/curriculum.js',
    'js/learning-insights.js',
    'js/companions-data.js',
    'js/companions.js',
    'js/world-progression.js',
    'js/progression.js',
    'js/quests-calendar.js',
    'js/story.js',
    'js/backup-validation.js',
    'js/app-boot.js'
  ];
  assert.deepEqual(paths, expected);
  const inline = html.match(/<script>([\s\S]*?)<\/script>\s*<script src="\.\/js\//);
  assert.ok(inline, 'the core application script should remain inline during this staged extraction');
  assert.doesNotMatch(inline[1], /(^|\n)\s*init\(\);/);
  assert.match(storage, /function normalizeStoryProgress\(/);
  assert.match(storage, /function persistAsterData\(/);
  assert.match(inline[1], /function load\(\).*normalizeStoryProgress/s);
  const sources = [inline[1], ...paths.map(file => fs.readFileSync(path.join(root, file), 'utf8'))];
  try { new vm.Script(sources.join('\n'), { filename: 'aster-script-bundle-check.js' }); } catch (error) { assert.fail(error.stack); }
  for (const file of paths) assert.ok(sw.includes('./' + file), file + ' should be precached');
});



test('conflict resolution removes array entries with splice rather than leaving sparse holes', () => {
  assert.ok(html.includes('cursor.splice(Number(key),1)'));
});

test('conflict resolution UI is present and requires explicit confirmation', () => {
  assert.ok(html.includes('id="asterConflictPanel"'));
  assert.ok(html.includes('function openAsterConflictResolution('));
  assert.ok(html.includes('function applyAsterConflictResolution('));
  assert.ok(html.includes('onclick="applyAsterConflictResolution()"'));
  assert.ok(html.includes('validateAsterDataIntegrity(merged)'));
  assert.ok(html.includes('asterRepository.refresh(blank)'));
});

test('repair history UI is read-only and offers an explicit export', () => {
  assert.ok(html.includes('id="repairHistoryStatus"'));
  assert.ok(html.includes('id="repairHistoryList"'));
  assert.ok(html.includes('onclick="refreshRepairHistory()"'));
  assert.ok(html.includes('onclick="exportRepairHistory()"'));
  assert.ok(html.includes('function refreshRepairHistory()'));
  assert.ok(html.includes('function exportRepairHistory()'));
  assert.ok(html.includes('readAsterRepairHistory(localStorage,ASTER_REPAIR_HISTORY_KEY)'));
  assert.ok(html.includes("ASTER_REPAIR_HISTORY_KEY='aster-data-repair-history-v1'"));
});

test('cross-tab storage changes are surfaced without silently reloading local state', () => {
  assert.ok(html.includes("window.addEventListener('storage'"));
  assert.ok(html.includes('別のタブで保存データが更新されたよ'));
  assert.ok(html.includes('保存時に競合確認するね'));
});

test('JSZip is vendored, version-pinned, licensed, and available offline', () => {
  const localPath = './vendor/jszip/jszip.min.js';
  const library = fs.readFileSync(path.join(root, 'vendor/jszip/jszip.min.js'), 'utf8');
  const license = fs.readFileSync(path.join(root, 'vendor/jszip/LICENSE.md'), 'utf8');
  assert.ok(html.includes('<script src="' + localPath + '"></script>'));
  assert.doesNotMatch(html, /cdn\.jsdelivr\.net\/npm\/jszip/i);
  assert.ok(sw.includes(localPath));
  assert.match(library, /JSZip v3\.10\.1/);
  assert.match(license, /The MIT License/);
});

test('focus timer keeps a finished session pending until the study record is saved', () => {
  const timer = fs.readFileSync(path.join(root, 'js/focus-timer.js'), 'utf8');
  assert.match(timer, /pendingRecord:true,pendingMinutes:minutes/);
  assert.match(timer, /function restorePendingFocusRecord\(\)/);
  assert.match(timer, /function completePendingFocusRecord\(\)/);
  assert.doesNotMatch(timer.slice(timer.indexOf('function finishStudyTimer'), timer.indexOf('function restorePendingFocusRecord')), /localStorage\.removeItem\(TIMER_KEY\)/);
  assert.match(html, /if\(focusTimer\.pendingRecord\)completePendingFocusRecord\(\)/);
  assert.match(html, /restorePendingFocusRecord\(\);renderFocusTimer\(\);render\(\);/);
});

function createFocusTimerHarness(initialState, { failSet = false } = {}) {
  const values = new Map();
  if (initialState) values.set('aster-focus-timer-v1', JSON.stringify(initialState));
  const ids = ['timerClock', 'timerState', 'timerStart', 'timerPause', 'timerFinish', 'timerFootnote', 'rDate', 'rSubject', 'rContent', 'rMinutes', 'recordForm'];
  const elements = Object.fromEntries(ids.map(id => [id, { value: '', textContent: '', disabled: false, scrollIntoView() {} }]));
  elements.rSubject.value = '英語';
  const localStorage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { if (failSet) throw new Error('quota exceeded'); values.set(key, value); },
    removeItem(key) { values.delete(key); }
  };
  const context = {
    localStorage,
    document: { getElementById(id) { return elements[id] || (elements[id] = { value: '', textContent: '', disabled: false, scrollIntoView() {} }); } },
    Date,
    iso: () => '2026-12-13',
    toast() {},
    setInterval() { return 1; },
    clearInterval() {}
  };
  const source = fs.readFileSync(path.join(root, 'js/focus-timer.js'), 'utf8');
  vm.runInNewContext(source + ';globalThis.focusTimerTestApi={finishStudyTimer,restorePendingFocusRecord,completePendingFocusRecord,pauseStudyTimer,getState:()=>({...focusTimer})};', context);
  return { api: context.focusTimerTestApi, values, elements };
}

test('finished focus time remains persisted until its study record is committed', () => {
  const h = createFocusTimerHarness({ status: 'paused', elapsed: 120000, subject: '英語', content: '長文読解' });
  h.api.finishStudyTimer();
  const saved = JSON.parse(h.values.get('aster-focus-timer-v1'));
  assert.equal(saved.pendingRecord, true);
  assert.equal(saved.pendingMinutes, 2);
  assert.equal(saved.status, 'paused');
  assert.equal(h.elements.rMinutes.value, 2);
  assert.equal(h.elements.timerState.textContent, '記録待ち');
});

test('a pending focus record is restored after reload and cleared after successful record save', () => {
  const h = createFocusTimerHarness({
    status: 'paused', elapsed: 120000, subject: '日本史',
    content: '教科書精読', pendingRecord: true, pendingMinutes: 2
  });
  assert.equal(h.api.restorePendingFocusRecord(), true);
  assert.equal(h.elements.rSubject.value, '日本史');
  assert.equal(h.elements.rContent.value, '教科書精読');
  assert.equal(h.elements.rMinutes.value, 2);
  assert.equal(h.api.completePendingFocusRecord(), true);
  assert.equal(h.values.has('aster-focus-timer-v1'), false);
  assert.equal(h.api.getState().status, 'idle');
});

test('a failed pending-timer write preserves the previous timer state', () => {
  const h = createFocusTimerHarness({ status: 'paused', elapsed: 60000, subject: '英語', content: '単語' }, { failSet: true });
  h.api.finishStudyTimer();
  const state = h.api.getState();
  assert.equal(state.status, 'paused');
  assert.equal(state.pendingRecord, false);
  assert.equal(h.elements.rMinutes.value, '');
});

test('stored and imported IDs are validated before rendering or persistence', () => {
  const storage = fs.readFileSync(path.join(root, 'js/data-storage.js'), 'utf8');
  const validator = fs.readFileSync(path.join(root, 'js/backup-validation.js'), 'utf8');
  assert.match(storage, /function isSafeRecordId\(id\)/);
  assert.match(storage, /function hasSafeAsterRecordIds\(data\)/);
  assert.match(html, /if\(!hasSafeAsterRecordIds\(data\)\)/);
  assert.match(html, /if\(typeof validateBackup==='function'\)validateBackup\(data\)/);
  assert.match(validator, /!isSafeRecordId\(r\.id\)/);
  assert.match(validator, /!isSafeRecordId\(t\.id\)/);
});

test('daily goal history pruning recognizes valid ISO date keys', () => {
  const match = html.match(/if\(!\/(.+?)\/\.test\(raw\)\)/);
  assert.ok(match, 'goal history pruning should validate the date suffix');
  const datePattern = new RegExp(match[1]);
  assert.equal(datePattern.test('2026-12-13'), true);
  assert.equal(datePattern.test('2026-2-13'), false);
  assert.equal(datePattern.test('not-a-date'), false);
});
