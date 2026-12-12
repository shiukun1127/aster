const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('function validateBackup(x){');
const endMarker = '\\nreturn true}';
const end = html.indexOf(endMarker, start);
assert.notEqual(start, -1, 'validateBackup must exist in index.html');
assert.notEqual(end, -1, 'validateBackup must have its expected end marker');

const validatorSource = html.slice(start, end + endMarker.length - 1);
const SUBJECTS = [['英語'], ['日本史'], ['国語']];
const SHOP_ITEMS = [];
const PARTY = [];
const iso = date => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
};
const validateBackup = new Function(
  'SUBJECTS', 'SHOP_ITEMS', 'PARTY', 'iso',
  validatorSource + '; return validateBackup;'
)(SUBJECTS, SHOP_ITEMS, PARTY, iso);

const validBackup = () => ({ records: [], reports: [], bosses: [] });

test('accepts a minimal valid backup', () => {
  assert.equal(validateBackup(validBackup()), true);
});

test('rejects a non-object backup', () => {
  assert.throws(() => validateBackup([]), /invalid root/);
});

test('rejects malformed report fields', () => {
  const backup = validBackup();
  backup.reports.push({
    date: '2026-12-12', sleep: 7, focus: 'good',
    condition: 'good', motivation: 'good', review: '', tomorrow: ''
  });
  assert.throws(() => validateBackup(backup), /invalid report field/);
});

test('rejects duplicate daily reports', () => {
  const report = {
    date: '2026-12-12', sleep: '7h', focus: 'good',
    condition: 'good', motivation: 'good', review: '', tomorrow: ''
  };
  const backup = validBackup();
  backup.reports.push(report, { ...report });
  assert.throws(() => validateBackup(backup), /duplicate report date/);
});

test('rejects impossible mock scores', () => {
  const backup = validBackup();
  backup.bosses.push({
    id: 'mock-1', name: '模試', date: '2026-12-12',
    score: 110, full: 100, subjectScores: {}
  });
  assert.throws(() => validateBackup(backup), /invalid mock result/);
});

test('rejects malformed study tasks', () => {
  const backup = validBackup();
  backup.studyTasks = [{
    id: 'task-1', date: '2026-12-12', subject: '英語',
    title: '英単語', minutes: 0, done: false
  }];
  assert.throws(() => validateBackup(backup), /invalid study task/);
});

test('rejects malformed claimed rewards', () => {
  const backup = validBackup();
  backup.claimed = { 'quest:test': { exp: -1, coins: 5 } };
  assert.throws(() => validateBackup(backup), /invalid claimed reward/);
});

test('rejects unknown subjects in mock targets', () => {
  const backup = validBackup();
  backup.mockTargets = { '未知の科目': 80 };
  assert.throws(() => validateBackup(backup), /invalid mock target/);
});

test('critical save flows roll back after a failed write', () => {
  assert.match(html, /previousRecords=db\\.records\\.slice\\(\\).*?if\\(!save\\(\\)\\)\\{db\\.records=previousRecords;return\\}/);
  assert.match(html, /previousReports=db\\.reports\\.slice\\(\\).*?if\\(!save\\(\\)\\)\\{db\\.reports=previousReports;return\\}/);
  assert.match(html, /previousBosses=db\\.bosses\\.slice\\(\\).*?if\\(!save\\(\\)\\)\\{db\\.bosses=previousBosses;return\\}/);
  assert.match(html, /oldClaimed=\\{\\.\\.\\.db\\.claimed\\}.*?if\\(!save\\(\\)\\)\\{db\\.claimed=oldClaimed;return\\}/);
});
