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

test('weekly date helper has one deterministic implementation', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const definitions = [...html.matchAll(/function\s+weekStart\s*\(/g)];
  assert.equal(definitions.length, 1, 'Expected exactly one weekStart implementation');
  const start = html.indexOf('function weekStart(');
  const end = html.indexOf('\nfunction ', start);
  const helper = html.slice(start, end);
  const context = { iso: date => date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0') };
  vm.runInNewContext(helper + '; globalThis.weekStart = weekStart', context);
  assert.equal(context.weekStart(new Date(2026, 11, 13, 12)), '2026-12-07');
  assert.equal(context.weekStart(new Date(2026, 11, 14, 12)), '2026-12-14');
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
  const safeIdHelper = html.split('\n').find(line => line.startsWith('function isSafeRecordId('));
  assert.ok(safeIdHelper, 'Expected safe record identifier helper');
  assert.ok(validator, 'Expected backup validator in the application');
  const context = {
    SUBJECTS: [['英語']], SHOP_ITEMS: [], PARTY: [],
    iso: date => date.toISOString().slice(0, 10)
  };
  const run = input => { context.input = input; return vm.runInNewContext(safeIdHelper + ';' + validator + '; validateBackup(input)', context); };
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
  const safeIdHelper = html.split('\n').find(line => line.startsWith('function isSafeRecordId('));
  assert.ok(safeIdHelper, 'Expected safe record identifier helper');
  assert.ok(validator, 'Expected backup validator in the application');
  const context = {
    SUBJECTS: [['国語'], ['数学'], ['英語'], ['日本史'], ['倫理'], ['理科基礎'], ['情報']],
    SHOP_ITEMS: [], PARTY: [],
    iso: date => date.toISOString().slice(0, 10)
  };
  const run = input => { context.input = input; return vm.runInNewContext(safeIdHelper + ';' + validator + '; validateBackup(input)', context); };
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

test('corrupt local data is preserved and normal writes are blocked until backup recovery', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /let dataLoadError=false,db=load\(\)/);
  assert.match(html, /function preserveRecoveryData\(raw\)/);
  assert.match(html, /dataLoadError=true;preserveRecoveryData\(raw\);return blank\(\)/);
  assert.match(html, /function save\(\)\{if\(dataLoadError\)\{toast\(/);
  assert.match(html, /previousLoadError=dataLoadError;db=\{\.\.\.blank\(\),\.\.\.x\};dataLoadError=false;if\(!save\(\)\)\{db=previous;dataLoadError=previousLoadError;return\}/);
  assert.match(html, /localStorage\.removeItem\('aster-data-recovery-v1'\)/);
});

test('remaining profile, appearance, and goal mutations roll back after storage failure', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const guards = [
    ['function setHomeBackground(', 'if(!save()){if(previous===undefined)delete db.homeBackground;else db.homeBackground=previous;return}'],
    ['function togglePartyMember(', 'if(!save()){db.partyMembers=previousMembers;'],
    ['function chooseCompanion(', 'if(!save()){if(previousFavorite===undefined)delete db.favoriteCompanion;'],
    ['function saveGoal(', 'if(!save()){db.goal=previous;return}'],
    ['function homePartyTalk(', 'if(!save()){if(previous===undefined)delete db.homeDialogueIndex;'],
    ['function openArchiveEpisode(', 'if(!save()){db.storyRead=previous;return}']
  ];
  for (const [startText, guard] of guards) {
    const start = html.indexOf(startText);
    assert.notEqual(start, -1, 'Expected ' + startText);
    const next = html.indexOf('\nfunction ', start + startText.length);
    const body = html.slice(start, next === -1 ? html.length : next);
    assert.ok(body.includes(guard), 'Missing rollback in ' + startText);
  }
});


test('stored database root shape is validated and corrupt data cannot be exported as a blank backup', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /function isValidStoredData\(x\)/);
  assert.match(html, /Object\.getPrototypeOf\(x\)!==Object\.prototype/);
  assert.match(html, /for\(let k of \['records','reports','bosses'\]\)if\(!Array\.isArray\(x\[k\]\)\)return false/);
  assert.match(html, /function preserveRecoveryData\(raw\)/);
  assert.match(html, /function load\(\)\{let raw=null;try\{raw=localStorage\.getItem\(KEY\)/);
  const exportStart = html.indexOf('function exportData()');
  const exportEnd = html.indexOf('function validateBackup(', exportStart);
  assert.notEqual(exportStart, -1);
  const exportBody = html.slice(exportStart, exportEnd);
  assert.match(exportBody, /if\(dataLoadError\)\{toast\(/);
  assert.ok(exportBody.indexOf('if(dataLoadError)') < exportBody.indexOf('new Blob('));
});


test('stored database validation checks critical row shapes without requiring optional legacy fields', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const validator = html.split('\n').find(line => line.startsWith('function isValidStoredData('));
  const safeIdHelper = html.split('\n').find(line => line.startsWith('function isSafeRecordId('));
  assert.ok(safeIdHelper, 'Expected safe record identifier helper');
  assert.ok(validator, 'Expected stored database validator');
  const valid = { records: [], reports: [], bosses: [] };
  const run = input => { const context = { inputJSON: JSON.stringify(input) }; return vm.runInNewContext(safeIdHelper + ';' + validator + '; isValidStoredData(JSON.parse(inputJSON))', context); };
  assert.equal(run(valid), true);
  assert.equal(run({ ...valid, records: [{ id: 'r1', date: '2026-12-12', subject: '英語', content: '長文', minutes: 30 }] }), true);
  assert.equal(run({ ...valid, records: [null] }), false);
  assert.equal(run({ ...valid, records: [{ id: 'r1', date: '2026-12-12', subject: '英語', content: '長文', minutes: 'not-a-number' }] }), false);
  assert.equal(run({ ...valid, reports: [{}] }), false);
  assert.equal(run({ ...valid, bosses: [{ id: 'b1', name: '模試', date: '2026-12-12', score: 'bad', full: 1000 }] }), false);
  assert.equal(run({ ...valid, studyTasks: {} }), false);
});


test('record identifiers are restricted to safe characters before entering inline handlers', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const helper = html.split('\n').find(line => line.startsWith('function isSafeRecordId('));
  assert.ok(helper, 'Expected safe record identifier helper');
  assert.equal(vm.runInNewContext(helper + '; isSafeRecordId("safe-id_123")'), true);
  assert.equal(vm.runInNewContext(helper + '; isSafeRecordId(attack)', { attack: "bad');globalThis.pwned=true;//" }), false);
  assert.equal(vm.runInNewContext(helper + '; isSafeRecordId("<img src=x>")'), false);
  for (const key of ['r.id', 'm.id', 'v.id', 'c.id', 'u.id', 'b.id']) {
    assert.ok(html.includes('!isSafeRecordId(' + key + ')'), 'Expected safe validation for ' + key);
  }
});

test('backup validation checks study task fields and safe task identifiers', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const validator = html.split('\n').find(line => line.startsWith('function validateBackup('));
  const safeIdHelper = html.split('\n').find(line => line.startsWith('function isSafeRecordId('));
  assert.ok(safeIdHelper, 'Expected safe record identifier helper');
  assert.ok(validator, 'Expected backup validator');
  const context = {
    SUBJECTS: [['国語'], ['数学'], ['英語'], ['日本史'], ['倫理'], ['理科基礎'], ['情報']],
    SHOP_ITEMS: [], PARTY: [],
    iso: date => date.toISOString().slice(0, 10)
  };
  const run = input => { context.input = input; return vm.runInNewContext(safeIdHelper + ';' + validator + '; validateBackup(input)', context); };
  const base = { records: [], reports: [], bosses: [] };
  const task = { id: 'safe-task_1', date: '2026-12-12', subject: '英語', title: '長文演習', minutes: 30, done: false };
  assert.equal(run({ ...base, studyTasks: [task] }), true);
  assert.throws(() => run({ ...base, studyTasks: [{ ...task, id: "bad'\\x" }] }));
  assert.throws(() => run({ ...base, studyTasks: [{ ...task, minutes: 999 }] }));
  assert.throws(() => run({ ...base, studyTasks: [{ ...task, title: '' }] }));
});


test('companion dialogue progress rolls back when persistence fails', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const start = html.indexOf('function talkCompanion(');
  const end = html.indexOf('\n\nfunction characterArt(', start);
  assert.notEqual(start, -1, 'Expected companion dialogue handler');
  const body = html.slice(start, end);
  assert.match(body, /previousScenes=db\.companionBondScenes/);
  assert.match(body, /previousTalks=db\.companionTalks/);
  assert.match(body, /if\(!save\(\)\)\{if\(previousScenes===undefined\)delete db\.companionBondScenes/);
  assert.match(body, /else db\.companionTalks=previousTalks;return\}/);
});

test('all twelve companion profiles contain the complete non-empty profile schema', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const start = html.indexOf('const COMPANION_PROFILES={');
  const end = html.indexOf('\n};', start);
  assert.notEqual(start, -1, 'Expected companion profile data');
  assert.notEqual(end, -1, 'Expected the end of companion profile data');
  const source = html.slice(start, end);
  const ids = ['lilia', 'kael', 'nagi', 'theo', 'serena', 'ren', 'mira', 'haru', 'yuna', 'noel', 'itsuki', 'akari'];
  const fields = [
    'title', 'origin', 'personality', 'belief', 'appearance', 'strength', 'flaw',
    'likes', 'likesDetail', 'voice', 'age', 'birthday', 'race', 'home', 'height',
    'dislikes', 'habit', 'secret', 'dream', 'voiceStyle', 'visual', 'palette',
    'relationships', 'growth'
  ];

  for (const id of ids) {
    const profileStart = source.indexOf(id + ':{');
    assert.notEqual(profileStart, -1, 'Missing companion profile: ' + id);
    const nextProfileBreak = source.indexOf('\n', profileStart);
    const profileEnd = nextProfileBreak === -1 ? source.length : nextProfileBreak;
    const profile = source.slice(profileStart, profileEnd);
    for (const field of fields) {
      assert.match(
        profile,
        new RegExp('(?:^|[,{])' + field + ':"[^"]+"'),
        'Profile ' + id + ' must have a non-empty ' + field
      );
    }
  }
});


test('companion archive supports search, status and role filters without changing party state', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /id="companionSearch"/);
  assert.match(html, /id="companionFilter"/);
  assert.match(html, /id="companionRoleFilter"/);
  assert.match(html, /function renderParty\(\)/);
  assert.match(html, /Object\.values\(p\)/);
  assert.match(html, /filter==='party'/);
  assert.match(html, /filter==='favorite'/);
  assert.match(html, /filter==='unlocked'/);
  assert.match(html, /filter==='locked'/);
  assert.match(html, /function openCompanionProfile\(id\)/);
  assert.match(html, /PROFILE · 基本情報/);
  assert.match(html, /PERSONALITY · 性格と価値観/);
  assert.match(html, /STORY · 背景と夢/);
  assert.match(html, /DESIGN · 表現とデザイン/);
});

test('approved companion art maps only inspected source assets and preserves safe fallbacks', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const start = html.indexOf('const COMPANION_ART=Object.freeze({');
  const end = html.indexOf('});', start) + 2;
  assert.notEqual(start, -1, 'Expected companion art manifest');
  const manifestSource = html.slice(start, end);
  const manifest = vm.runInNewContext(manifestSource + '; COMPANION_ART');
  const expected = {
    kael: [16, true], nagi: [17, true], theo: [18, true], serena: [19, false],
    ren: [20, true], mira: [21, false], haru: [22, true], yuna: [23, true],
    noel: [24, true], akari: [26, true]
  };
  assert.deepEqual(Object.keys(manifest).sort(), Object.keys(expected).sort());
  for (const [id, [sourceIssue, transparent]] of Object.entries(expected)) {
    assert.equal(manifest[id].sourceIssue, sourceIssue, 'Wrong source issue for ' + id);
    assert.equal(manifest[id].transparent, transparent, 'Wrong background classification for ' + id);
    assert.match(manifest[id].src, /^https:\/\/github\.com\/user-attachments\/assets\//);
  }
  assert.equal(manifest.nagi.alternateSrc, 'https://github.com/user-attachments/assets/bdc77ac9-7e5f-4f52-a61b-757345845932');
  assert.match(html, /kind==='home'&&!art\.transparent/);
  assert.match(html, /function characterArt\(ch,kind='full'\)/);
  assert.ok(html.includes("characterArt(ch,'card')"));
  assert.ok(html.includes("characterArt(ch,'profile')"));
  assert.ok(html.includes("characterArt(ch,'home')"));
  assert.ok(!html.includes("ch.id==='lilia'?characterArt(ch,'card'):portraitSvg(ch)"));
});

test('Lilia uses an existing transparent chibi in the compact home party rail', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const start = html.indexOf('const COMPANION_CHIBI=Object.freeze({');
  const end = html.indexOf('});', start) + 2;
  assert.notEqual(start, -1, 'Expected dedicated chibi manifest');
  const manifest = vm.runInNewContext(html.slice(start, end) + '; COMPANION_CHIBI');
  assert.deepEqual(Object.keys(manifest), ['lilia']);
  assert.equal(manifest.lilia.sourceIssue, 10);
  assert.equal(manifest.lilia.transparent, true);
  assert.match(manifest.lilia.src, /c7d04d1c-77c5-499d-bcc5-89dcbc135859/);
  assert.match(manifest.lilia.alternateSrc, /a92bced6-f84c-42d4-a381-3c3151af444e/);
  assert.match(html, /function characterMiniArt\(ch\)/);
  assert.match(html, /class="companion-mini-art"/);
  assert.match(html, /characterMiniArt\(ch\)/);
  assert.match(html, /class="home-party-mini-member"/);
  assert.match(html, /this\.src=&quot;\.\/assets\/lilia\.webp&quot;/);
});
