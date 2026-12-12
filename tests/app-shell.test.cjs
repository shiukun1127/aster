const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

test('the main application contains at least one parseable inline script', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)]
    .map(match => match[1].trim())
    .filter(Boolean);

  assert.ok(scripts.length > 0, 'Expected an inline application script');
  scripts.forEach((script, index) => {
    assert.doesNotThrow(
      () => new vm.Script(script, { filename: `index-inline-${index + 1}.js` }),
      `Inline script ${index + 1} must be syntactically valid`
    );
  });
});

test('the PWA manifest is valid JSON and its declared local icon exists', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0);

  for (const icon of manifest.icons) {
    if (typeof icon.src === 'string' && icon.src.startsWith('./')) {
      const iconPath = path.resolve(root, icon.src);
      assert.ok(iconPath.startsWith(root + path.sep), 'Icon path must stay inside the app root');
      assert.ok(fs.existsSync(iconPath), `Missing PWA icon: ${icon.src}`);
    }
  }
});

test('critical rewards and purchases roll back when persistence fails', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const requiredGuards = [
    ['function buyItem(', 'if(!save()){db.inventory=previous;return}'],
    ['function drawGacha(', 'if(!save()){db.bonusGems=previousGems;db.inventory=previousInventory;return}'],
    ['function claimTreasure(', 'if(!save()){if(previous===undefined)delete db.claimed[key]'],
    ['function questClaim(', 'if(!save()){delete db.claimed[key];return}'],
    ['function claimWeeklyEvent(', 'if(!save()){delete db.claimed[e.key];return}'],
    ['function claimDailyEvent(', 'if(!save()){delete db.claimed[e.key];return}'],
    ["document.getElementById('reportForm').addEventListener('submit'", 'if(!save()){db.reports=previousReports;return}'],
    ['function deleteReport(', 'if(!save()){db.reports=previousReports;return}'],
    ["document.getElementById('bossForm').addEventListener('submit'", 'if(!save()){db.bosses=previousBosses;return}'],
    ['function deleteBoss(', 'if(!save()){db.bosses=previousBosses;return}']
  ];

  for (const [functionStart, guard] of requiredGuards) {
    const start = html.indexOf(functionStart);
    assert.notEqual(start, -1, 'Expected function: ' + functionStart);
    const nextFunction = html.indexOf('\nfunction ', start + functionStart.length);
    const body = html.slice(start, nextFunction === -1 ? html.length : nextFunction);
    assert.ok(body.includes(guard), 'Missing persistence rollback in ' + functionStart);
  }
});
test('backup validation accepts real dates and rejects impossible mistake and review dates', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const validator = html.split('\n').find(line => line.startsWith('function validateBackup('));
  assert.ok(validator, 'Expected backup validator in the application');
  const context = {
    SUBJECTS: [['英語']], SHOP_ITEMS: [], PARTY: [],
    iso: date => date.toISOString().slice(0, 10)
  };
  const run = input => { context.input = input; return vm.runInNewContext(validator + '; validateBackup(input)', context); };
  const base = { records: [], reports: [], bosses: [] };
  assert.equal(run({ ...base, mistakes: [{ id: 'm1', subject: '英語', title: '確認', error: '原因', solution: '', dueDate: '2026-12-13', completed: false }] }), true);
  assert.throws(() => run({ ...base, mistakes: [{ id: 'm1', subject: '英語', title: '確認', error: '原因', solution: '', dueDate: '2026-02-30', completed: false }] }));
  assert.equal(run({ ...base, reviews: [{ id: 'r1', subject: '英語', title: '復習', dueDate: '2026-12-13', step: 0, completed: false }] }), true);
  assert.throws(() => run({ ...base, reviews: [{ id: 'r1', subject: '英語', title: '復習', dueDate: '2026-02-30', step: 0, completed: false }] }));
});

test('focus timer is retained until its study record is successfully saved', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const timerStart = html.indexOf('function finishStudyTimer()');
  const timerEnd = html.indexOf('\n\n/* Daily study plan', timerStart);
  assert.notEqual(timerStart, -1, 'Expected focus timer finish handler');
  const finish = html.slice(timerStart, timerEnd);
  assert.match(finish, /pendingRecord:true/);
  assert.match(finish, /if\(!persistFocusTimer\(\)\)\{focusTimer=previous;return\}/);
  assert.doesNotMatch(finish, /localStorage\.removeItem\(TIMER_KEY\)/);

  const submitStart = html.indexOf("document.getElementById('recordForm').addEventListener('submit'");
  const submitEnd = html.indexOf('\n', submitStart);
  const submit = html.slice(submitStart, submitEnd);
  assert.ok(submit.indexOf('if(!save())') < submit.indexOf('localStorage.removeItem(TIMER_KEY)'));
  assert.match(submit, /if\(focusTimer\.pendingRecord\)/);
});

test('backup validation rejects malformed daily reports and mock exam records', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const validator = html.split('\n').find(line => line.startsWith('function validateBackup('));
  assert.ok(validator, 'Expected backup validator in the application');
  const context = {
    SUBJECTS: [['国語'], ['数学'], ['英語'], ['日本史'], ['倫理'], ['理科基礎'], ['情報']],
    SHOP_ITEMS: [], PARTY: [],
    iso: date => date.toISOString().slice(0, 10)
  };
  const run = input => { context.input = input; return vm.runInNewContext(validator + '; validateBackup(input)', context); };
  const base = { records: [], reports: [], bosses: [] };
  const report = { date: '2026-12-12', sleep: '7.5', focus: '4', condition: '良い', motivation: '3', review: '順調', tomorrow: '数学' };
  assert.equal(run({ ...base, reports: [report] }), true);
  assert.throws(() => run({ ...base, reports: [{ ...report, date: '2026-02-30' }] }));
  assert.throws(() => run({ ...base, reports: [{ ...report, focus: '9' }] }));
  const boss = { id: 'b1', name: '12月模試', date: '2026-12-12', judge: 'D判定', score: 738, full: 1000, subjectScores: { 英語: 76 }, memo: '' };
  assert.equal(run({ ...base, bosses: [boss] }), true);
  assert.throws(() => run({ ...base, bosses: [{ ...boss, subjectScores: { 英語: 140 } }] }));
  assert.throws(() => run({ ...base, bosses: [{ ...boss, score: 1200 }] }));
});
