const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const jsDirectory = path.join(__dirname, '..', 'js');
const applicationSource = html + '\n' + fs.readdirSync(jsDirectory).filter(file => file.endsWith('.js')).map(file => fs.readFileSync(path.join(jsDirectory, file), 'utf8')).join('\n');
const validatorSource = fs.readFileSync(path.join(jsDirectory, 'backup-validation.js'), 'utf8');
const storageContext = {};
vm.runInNewContext(fs.readFileSync(path.join(jsDirectory, 'data-storage.js'), 'utf8'), storageContext);
assert.match(validatorSource, /^function validateBackup\(x\)/);
const SUBJECTS = [['英語'], ['日本史'], ['国語']];
const SHOP_ITEMS = [];
const PARTY = ['lilia','kael','nagi','theo','serena','ren','mira','haru','yuna','noel','itsuki','akari'].map(id => ({ id }));
const COMPANION_EPISODES = Object.fromEntries(PARTY.map(({ id }) => [id, [1, 2, 3].map(n => ({ id: `${id}-${n}` }))]));
const STORY_CHAPTERS = ['prologue','forest','plains','summit'].map(id => ({ id }));
const iso = date => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
};
const validateBackup = new Function(
  'isSafeRecordId', 'SUBJECTS', 'SHOP_ITEMS', 'PARTY', 'COMPANION_EPISODES', 'STORY_CHAPTERS', 'iso',
  validatorSource + '; return validateBackup;'
)(storageContext.isSafeRecordId, SUBJECTS, SHOP_ITEMS, PARTY, COMPANION_EPISODES, STORY_CHAPTERS, iso);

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
  assert.ok(html.includes('previousRecords=db.records.slice()'));
  assert.ok(html.includes('previousReports=db.reports.slice()'));
  assert.ok(html.includes('previousBosses=db.bosses.slice()'));
  assert.ok(applicationSource.includes('oldClaimed={...db.claimed}'));
  assert.ok(html.includes('if(!save()){db.records=previousRecords;return}'));
  assert.ok(html.includes('if(!save()){db.reports=previousReports;return}'));
  assert.ok(html.includes('if(!save()){db.bosses=previousBosses;return}'));
});


function extractFunctionSource(name) {
  const marker = `function ${name}(`;
  const start = applicationSource.indexOf(marker);
  assert.notEqual(start, -1, name + ' must exist in application scripts');
  const open = applicationSource.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < applicationSource.length; i++) {
    if (applicationSource[i] === '{') depth++;
    if (applicationSource[i] === '}') {
      depth--;
      if (depth === 0) return applicationSource.slice(start, i + 1);
    }
  }
  assert.fail(name + ' must have a complete function body');
}

const expOf = new Function(extractFunctionSource('expOf') + '; return expOf;')();
const addLocalDays = new Function('iso', extractFunctionSource('addLocalDays') + '; return addLocalDays;')(iso);
const levelInfo = new Function('totalExp', extractFunctionSource('levelInfo') + '; return levelInfo;');

test('EXP calculation respects difficulty multipliers', () => {
  assert.equal(expOf({ minutes: 60, difficulty: 'easy' }), 54);
  assert.equal(expOf({ minutes: 60, difficulty: 'normal' }), 60);
  assert.equal(expOf({ minutes: 60, difficulty: 'hard' }), 90);
});

test('level progression handles exact level thresholds', () => {
  assert.deepEqual(levelInfo(() => 0)(), { lv: 1, e: 0, need: 100 });
  assert.deepEqual(levelInfo(() => 100)(), { lv: 2, e: 0, need: 125 });
  assert.deepEqual(levelInfo(() => 225)(), { lv: 3, e: 0, need: 150 });
});

test('spaced review intervals remain 1, 3, 7, 14, and 30 days', () => {
  assert.match(applicationSource, /const REVIEW_INTERVALS=\[1,3,7,14,30\]/);
});

test('review date calculation crosses month and year boundaries', () => {
  assert.equal(addLocalDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addLocalDays('2027-01-30', 3), '2027-02-02');
});


const normalizeStoryProgress = new Function(extractFunctionSource('normalizeStoryProgress') + '; return normalizeStoryProgress;')();
const prepareBackupRestore = new Function(
  'blank', 'normalizeStoryProgress', extractFunctionSource('prepareBackupRestore') + '; return prepareBackupRestore;'
)(() => ({
  records: [], reports: [], studyTasks: [], bosses: [],
  claimed: {}, inventory: [], partyMembers: ['lilia'], companionStoryRead: {},
  equipped: { badge: null, cloak: null, title: null, head: null },
  goal: 180, homeBackground: 'royal'
}), normalizeStoryProgress);

test('accepts valid companion and story progress', () => {
  const backup = validBackup();
  backup.partyMembers = ['lilia', 'kael'];
  backup.favoriteCompanion = 'kael';
  backup.companionTalks = { lilia: 4, kael: 2 };
  backup.companionEpisodeIndex = { lilia: 2 };
  backup.companionBondScenes = { lilia: [2, 4, 8] };
  backup.storyRead = ['prologue', 'forest'];
  assert.equal(validateBackup(backup), true);
});

test('rejects unknown companion references and duplicate party members', () => {
  const unknown = validBackup();
  unknown.favoriteCompanion = 'unknown';
  assert.throws(() => validateBackup(unknown), /invalid favorite companion/);
  const duplicate = validBackup();
  duplicate.partyMembers = ['lilia', 'lilia'];
  assert.throws(() => validateBackup(duplicate), /invalid party member id/);
});

test('rejects malformed companion counters, episode indexes, and bond scenes', () => {
  const talks = validBackup();
  talks.companionTalks = { lilia: -1 };
  assert.throws(() => validateBackup(talks), /invalid companion talk count/);
  const episode = validBackup();
  episode.companionEpisodeIndex = { lilia: 3 };
  assert.throws(() => validateBackup(episode), /invalid companion episode index/);
  const bond = validBackup();
  bond.companionBondScenes = { lilia: [2, 2] };
  assert.throws(() => validateBackup(bond), /invalid companion bond scenes/);
});

test('main story progress remains a unique list of known chapter IDs', () => {
  const duplicate = validBackup();
  duplicate.storyRead = ['prologue', 'prologue'];
  assert.throws(() => validateBackup(duplicate), /invalid story read/);
  const unknown = validBackup();
  unknown.storyRead = ['missing-chapter'];
  assert.throws(() => validateBackup(unknown), /invalid story read/);
});

test('companion story progress accepts known legacy and current episode maps', () => {
  const legacy = validBackup();
  legacy.storyRead = { 'lilia-1': true };
  assert.equal(validateBackup(legacy), true);
  const current = validBackup();
  current.storyRead = ['prologue'];
  current.companionStoryRead = { 'kael-2': true };
  assert.equal(validateBackup(current), true);
});

test('companion story progress rejects unknown episode IDs and non-true values', () => {
  const unknown = validBackup();
  unknown.companionStoryRead = { 'missing-episode': true };
  assert.throws(() => validateBackup(unknown), /invalid companion story read/);
  const invalidValue = validBackup();
  invalidValue.companionStoryRead = { 'lilia-1': false };
  assert.throws(() => validateBackup(invalidValue), /invalid companion story read/);
  const invalidLegacy = validBackup();
  invalidLegacy.storyRead = { 'missing-episode': true };
  assert.throws(() => validateBackup(invalidLegacy), /invalid story read/);
});

test('legacy companion story map migrates without overwriting main story progress', () => {
  const migrated = normalizeStoryProgress({ storyRead: { 'lilia-1': true }, companionStoryRead: { 'kael-1': true } });
  assert.deepEqual(migrated.storyRead, []);
  assert.deepEqual(migrated.companionStoryRead, { 'lilia-1': true, 'kael-1': true });
  const current = normalizeStoryProgress({ storyRead: ['prologue'], companionStoryRead: { 'kael-1': true } });
  assert.deepEqual(current.storyRead, ['prologue']);
  assert.deepEqual(current.companionStoryRead, { 'kael-1': true });
});

test('backup restore merges defaults, migrates legacy story progress, and drops metadata without mutating input', () => {
  const backup = { records: [], reports: [], bosses: [], created: 'legacy', favoriteCompanion: 'kael', storyRead: { 'lilia-1': true } };
  const restored = prepareBackupRestore(backup);
  assert.equal(restored.goal, 180);
  assert.equal(restored.homeBackground, 'royal');
  assert.equal(restored.favoriteCompanion, 'kael');
  assert.deepEqual(restored.storyRead, []);
  assert.deepEqual(restored.companionStoryRead, { 'lilia-1': true });
  assert.equal(Object.hasOwn(restored, 'created'), false);
  assert.equal(backup.created, 'legacy');
});

test('clear-data flow rolls back in-memory state when persistence fails', () => {
  assert.match(html, /let previous=db;db=blank\(\);if\(!save\(\)\)\{db=previous;render\(\);return\}/);
});

test('settings expose an accessible persistence status and backup timestamp label', () => {
  assert.match(html, /id="persistenceStatus" role="status" aria-live="polite"/);
  assert.match(html, /バックアップを書き出す/);
  assert.match(html, /lastBackupAt=new Date\(\);updatePersistenceStatus\(\)/);
});

test('save status labels timestamps as current-session information', () => {
  assert.match(html, /この起動中の最終保存/);
  assert.match(html, /この起動中の書き出し開始/);
});


const photoStoreStart = applicationSource.indexOf('function photoStoreRequest(method,mode=\'readonly\',value){');
const photoStoreEnd = applicationSource.indexOf('function photoStatus(', photoStoreStart);
assert.notEqual(photoStoreStart, -1, 'photoStoreRequest must exist');
assert.notEqual(photoStoreEnd, -1, 'photoStoreRequest must have an end boundary');
const photoStoreSource = applicationSource.slice(photoStoreStart, photoStoreEnd).trim();
function createPhotoRequestHarness() {
  const request = {};
  const transaction = {};
  const store = {
    transaction,
    put() { return request; },
    clear() { return request; },
    getAll() { return request; }
  };
  const photoStoreRequest = new Function(
    'photoTransaction', photoStoreSource + '; return photoStoreRequest;'
  )(() => store);
  return { photoStoreRequest, request, transaction };
}

test('photo writes resolve only after the IndexedDB transaction completes', async () => {
  const h = createPhotoRequestHarness();
  let settled = false;
  const result = h.photoStoreRequest('put', 'readwrite', { name: 'memory.jpg' })
    .then(value => { settled = true; return value; });
  h.request.result = 'request-result';
  h.request.onsuccess();
  await Promise.resolve();
  assert.equal(settled, false, 'request success must not be treated as transaction completion');
  h.transaction.oncomplete();
  assert.equal(await result, 'request-result');
  assert.equal(settled, true);
});

test('photo transaction abort rejects the operation', async () => {
  const h = createPhotoRequestHarness();
  const result = h.photoStoreRequest('clear', 'readwrite');
  h.transaction.error = new Error('quota exceeded');
  h.transaction.onabort();
  await assert.rejects(result, /quota exceeded/);
});

test('photo archive has a dedicated ZIP export and is included in complete backups', () => {
  assert.match(applicationSource, /async function exportPhotoZip\(\)/);
  assert.match(html, /写真アーカイブを書き出す/);
  assert.match(html, /写真アーカイブは完全バックアップZIPに含められる/);
  assert.match(applicationSource, /createAsterFullBackupZip\(envelope\.backup,photos\)/);
});

test('photo import, load, and deletion await transaction completion helper', () => {
  assert.match(applicationSource, /await photoStoreRequest\('put','readwrite',record\)/);
  assert.match(applicationSource, /await photoStoreRequest\('getAll'\)/);
  assert.match(applicationSource, /await photoStoreRequest\('clear','readwrite'\)/);
});


const calculateCompanionBond = new Function('db', extractFunctionSource('companionBond') + '; return companionBond;');

test('companion bond preserves study-minute progress and adds a transparent practice-session bonus', () => {
 const db={records:[
  {minutes:100,companions:['lilia'],practice:{questionCount:10,firstTryCorrect:6}},
  {minutes:20,companions:['lilia'],practice:{questionCount:9,firstTryCorrect:9}},
  {minutes:40,companions:['other'],practice:{questionCount:20,firstTryCorrect:15}},
  {minutes:30,companions:['lilia'],practice:{questionCount:12,firstTryCorrect:0}}
 ]};
 const bond=calculateCompanionBond(db)('lilia');
 assert.equal(bond.minutes,150);
 assert.equal(bond.practiceSessions,2);
 assert.equal(bond.points,190);
 assert.equal(bond.level,2);
 assert.equal(bond.progress,70);
});

test('companion bond ignores missing or invalid practice outcomes and keeps legacy records compatible', () => {
 const db={records:[
  {minutes:119,companions:['lilia']},
  {minutes:1,companions:['lilia'],practice:{questionCount:10,firstTryCorrect:11}},
  {minutes:5,companions:['lilia'],practice:{questionCount:10,firstTryCorrect:5}}
 ]};
 const bond=calculateCompanionBond(db)('lilia');
 assert.equal(bond.minutes,125);
 assert.equal(bond.practiceSessions,1);
 assert.equal(bond.points,145);
 assert.equal(bond.level,2);
});

const buildUnitLearningSeries = new Function('iso', extractFunctionSource('buildUnitLearningSeries') + '; return buildUnitLearningSeries;')(iso);

const buildUnitLearningTrends = new Function('iso', extractFunctionSource('buildUnitLearningTrends') + '; return buildUnitLearningTrends;')(iso);

const buildLearningPriorities = new Function('buildUnitLearningSeries','buildUnitLearningTrends',extractFunctionSource('buildLearningPriorities') + '; return buildLearningPriorities;')(buildUnitLearningSeries,buildUnitLearningTrends);

test('learning priorities put due reviews at the top', () => {
 const result = buildLearningPriorities({ reviews: [{ subject: '英語', title: '英文法', dueDate: '2026-12-12', completed: false }], mistakes: [], bosses: [], mockTargets: {}, records: [] }, '2026-12-12', ['英語', '日本史']);
 assert.equal(result[0].subject, '英語'); assert.match(result[0].reasons[0], /復習期限 今日/);
});
test('learning priorities use mock target gaps only when both values exist', () => {
 const result = buildLearningPriorities({ reviews: [], mistakes: [], records: [], mockTargets: { 英語: 80, 日本史: 75 }, bosses: [{ date: '2026-12-10', subjectScores: { 英語: 60 } }] }, '2026-12-12', ['英語', '日本史']);
 assert.equal(result.length, 1); assert.equal(result[0].subject, '英語'); assert.match(result[0].reasons.join(' '), /差 20pt/);
});
test('learning priorities count repeated due mistakes without inventing accuracy', () => {
 const result = buildLearningPriorities({ reviews: [], bosses: [], mockTargets: {}, records: [], mistakes: [{ subject: '数学', title: '微分', dueDate: '2026-12-11', completed: false }, { subject: '数学', title: '微分', dueDate: '2026-12-12', completed: false }] }, '2026-12-12', ['数学']);
 assert.equal(result[0].subject, '数学'); assert.match(result[0].reasons.join(' '), /2件/); assert.equal(result[0].minutes, 25);
});
test('learning priorities ignore completed and future-due items', () => {
 const result = buildLearningPriorities({ reviews: [{ subject: '英語', title: 'done', dueDate: '2026-12-11', completed: true }, { subject: '日本史', title: 'later', dueDate: '2026-12-13', completed: false }], mistakes: [], bosses: [], mockTargets: {}, records: [] }, '2026-12-12', ['英語', '日本史']);
 assert.deepEqual(result, []);
});
test('recommendation buttons pass escaped data through dataset, not inline string arguments', () => {
 assert.ok(html.includes("data-title=\"'+esc(x.title)+'\""));
 assert.match(html, /addLearningPriorityTaskFromButton\(this\)/);
});
test('learning priorities skip an empty newest mock and use the latest usable score set', () => {
 const result = buildLearningPriorities({ reviews: [], mistakes: [], records: [], mockTargets: { 英語: 80 }, bosses: [{ date: '2026-12-08', subjectScores: { 英語: 60 } }, { date: '2026-12-12', subjectScores: {} }] }, '2026-12-12', ['英語']);
 assert.equal(result[0].subject, '英語'); assert.match(result[0].reasons.join(' '), /60%/);
});
test('learning priorities ignore out-of-range mock targets and scores', () => {
 const result = buildLearningPriorities({ reviews: [], mistakes: [], records: [], mockTargets: { 英語: 120 }, bosses: [{ date: '2026-12-12', subjectScores: { 英語: 30 } }] }, '2026-12-12', ['英語']);
 assert.deepEqual(result, []);
});

const validPracticeRecord = practice => ({
  id: 'record-practice-1', date: '2026-12-12', subject: '英語',
  content: '長文演習', minutes: 45, difficulty: 'normal',
  practice
});

test('accepts optional practice outcome data in a study record', () => {
  const backup = validBackup();
  backup.records.push(validPracticeRecord({
    questionCount: 20, firstTryCorrect: 12, retryCount: 8, retryCorrect: 6
  }));
  assert.equal(validateBackup(backup), true);
});

test('keeps old study records valid when practice data is absent', () => {
  const backup = validBackup();
  backup.records.push({
    id: 'record-old-1', date: '2026-12-12', subject: '英語',
    content: '単語復習', minutes: 20, difficulty: 'normal'
  });
  assert.equal(validateBackup(backup), true);
});

test('rejects practice correct count greater than question count', () => {
  const backup = validBackup();
  backup.records.push(validPracticeRecord({
    questionCount: 10, firstTryCorrect: 11, retryCount: 0, retryCorrect: 0
  }));
  assert.throws(() => validateBackup(backup), /invalid practice result/);
});

test('rejects retry correct count greater than retry attempts', () => {
  const backup = validBackup();
  backup.records.push(validPracticeRecord({
    questionCount: 10, firstTryCorrect: 4, retryCount: 3, retryCorrect: 4
  }));
  assert.throws(() => validateBackup(backup), /invalid practice result/);
});

test('rejects unknown practice outcome fields', () => {
  const backup = validBackup();
  backup.records.push(validPracticeRecord({
    questionCount: 10, firstTryCorrect: 4, retryCount: 3, retryCorrect: 2, guessedField: 1
  }));
  assert.throws(() => validateBackup(backup), /invalid practice result/);
});

test('practice entry is optional and validates before saving', () => {
  assert.ok(html.includes('function readPracticeEntry()'));
  assert.ok(html.includes('if(practice&&practice.error)return toast(practice.error)'));
  assert.ok(html.includes('if(practice)r.practice=practice'));
  assert.ok(html.includes('setPracticeEntry(r.practice)'));
  assert.ok(html.includes('setPracticeEntry(null)'));
});

test('weekly report aggregates first-attempt and retry results separately', () => {
  assert.ok(applicationSource.includes('function summarizePractice(records)'));
  assert.ok(applicationSource.includes('practice.firstRate'));
  assert.ok(applicationSource.includes('practice.retryRate'));
});


const buildLearningPrioritiesWithOutcomes = new Function('buildUnitLearningSeries','buildUnitLearningTrends',
  extractFunctionSource('buildLearningPriorities') + '; return buildLearningPriorities;'
)(buildUnitLearningSeries,buildUnitLearningTrends);

test('learning priorities use recent first-attempt accuracy only with at least ten questions', () => {
  const data = { records: [{
    id: 'practice-low', date: '2026-12-10', subject: '英語',
    minutes: 30, practice: { questionCount: 10, firstTryCorrect: 3, retryCount: 0, retryCorrect: 0 }
  }] };
  const rows = buildLearningPrioritiesWithOutcomes(data, '2026-12-12', ['英語', '日本史']);
  assert.equal(rows[0].subject, '英語');
  assert.match(rows[0].reasons.join(' '), /初回正答率 30%/);
});

test('learning priorities ignore tiny practice samples', () => {
  const data = { records: [{
    id: 'practice-tiny', date: '2026-12-10', subject: '英語',
    minutes: 30, practice: { questionCount: 9, firstTryCorrect: 1, retryCount: 0, retryCorrect: 0 }
  }] };
  assert.deepEqual(buildLearningPrioritiesWithOutcomes(data, '2026-12-12', ['英語']), []);
});

test('learning priorities treat retry accuracy as a separate signal', () => {
  const data = { records: [{
    id: 'practice-retry', date: '2026-12-10', subject: '日本史',
    minutes: 30, practice: { questionCount: 10, firstTryCorrect: 8, retryCount: 5, retryCorrect: 1 }
  }] };
  const rows = buildLearningPrioritiesWithOutcomes(data, '2026-12-12', ['日本史']);
  assert.match(rows[0].reasons.join(' '), /解き直し 5問：正答率 20%/);
});

test('learning priorities ignore practice results older than fourteen days', () => {
  const data = { records: [{
    id: 'practice-old', date: '2026-11-20', subject: '英語',
    minutes: 30, practice: { questionCount: 20, firstTryCorrect: 2, retryCount: 0, retryCorrect: 0 }
  }] };
  assert.deepEqual(buildLearningPrioritiesWithOutcomes(data, '2026-12-12', ['英語']), []);
});


const buildGrowthSeries = new Function('iso', extractFunctionSource('buildGrowthSeries') + '; return buildGrowthSeries;')(iso);

test('growth series creates six weekly buckets and ignores future study records', () => {
  const data = [
    { date: '2026-12-07', subject: '英語', minutes: 60, practice: { questionCount: 10, firstTryCorrect: 7 } },
    { date: '2026-12-08', subject: '英語', minutes: 30, practice: { questionCount: 5, firstTryCorrect: 4 } },
    { date: '2026-12-13', subject: '日本史', minutes: 45 }
  ];
  const result = buildGrowthSeries(data, '2026-12-12');
  assert.equal(result.weeks.length, 6);
  assert.equal(result.weeks.at(-1).minutes, 90);
  assert.equal(result.weeks.at(-1).questions, 15);
  assert.equal(result.weeks.at(-1).accuracy, 73);
});

test('growth series compares subject accuracy only when both periods have ten questions', () => {
  const data = [
    { date: '2026-11-20', subject: '英語', minutes: 20, practice: { questionCount: 10, firstTryCorrect: 5 } },
    { date: '2026-12-10', subject: '英語', minutes: 20, practice: { questionCount: 10, firstTryCorrect: 8 } },
    { date: '2026-12-10', subject: '日本史', minutes: 20, practice: { questionCount: 9, firstTryCorrect: 2 } }
  ];
  const result = buildGrowthSeries(data, '2026-12-12');
  assert.equal(result.subjects.length, 1);
  assert.equal(result.subjects[0].subject, '英語');
  assert.equal(result.subjects[0].delta, 30);
});

test('growth series does not invent accuracy when the sample is too small', () => {
  const data = [{ date: '2026-12-10', subject: '英語', minutes: 25, practice: { questionCount: 9, firstTryCorrect: 2 } }];
  const result = buildGrowthSeries(data, '2026-12-12');
  assert.equal(result.weeks.at(-1).accuracy, null);
  assert.equal(result.subjects.length, 0);
});

test('growth chart is rendered from local records in the profile', () => {
  assert.ok(applicationSource.includes('function renderGrowthCharts(records,today)'));
  assert.ok(applicationSource.includes('renderGrowthCharts(db.records,iso(new Date()))'));
  assert.ok(html.includes('id="growthCharts"'));
});


test('study record form can associate a curriculum and unit', () => {
  assert.ok(html.includes('id="rCurriculum"'));
  assert.ok(html.includes('id="rCurriculumUnit"'));
  assert.match(html, /updateRecordCurriculumOptions\(r\.curriculumId\|\|''/);
  assert.match(html, /r\.curriculumId=curriculum\.curriculumId;r\.unitId=curriculum\.unitId/);
});

test('backup validation accepts a valid curriculum-linked practice record', () => {
  const backup = validBackup();
  backup.curricula = [{ id: 'course-1', subject: '英語', name: '英文法', units: [{ id: 'unit-1', name: '時制', done: false }] }];
  backup.records.push({ ...validPracticeRecord({ questionCount: 20, firstTryCorrect: 12, retryCount: 5, retryCorrect: 4 }), curriculumId: 'course-1', unitId: 'unit-1' });
  assert.equal(validateBackup(backup), true);
});

test('backup validation rejects unknown or subject-mismatched curriculum links', () => {
  const unknown = validBackup();
  unknown.curricula = [{ id: 'course-1', subject: '英語', name: '英文法', units: [{ id: 'unit-1', name: '時制', done: false }] }];
  unknown.records.push({ ...validPracticeRecord({ questionCount: 10, firstTryCorrect: 5, retryCount: 0, retryCorrect: 0 }), curriculumId: 'missing', unitId: 'unit-1' });
  assert.throws(() => validateBackup(unknown), /invalid record curriculum reference/);
  const mismatch = validBackup();
  mismatch.curricula = [{ id: 'course-2', subject: '日本史', name: '通史', units: [{ id: 'unit-2', name: '古代', done: false }] }];
  mismatch.records.push({ ...validPracticeRecord({ questionCount: 10, firstTryCorrect: 5, retryCount: 0, retryCorrect: 0 }), curriculumId: 'course-2', unitId: 'unit-2' });
  assert.throws(() => validateBackup(mismatch), /invalid record curriculum reference/);
});

test('unit analytics require ten recent questions and group by selected curriculum unit', () => {
  const records = [
    { date: '2026-12-10', subject: '英語', curriculumId: 'c1', unitId: 'u1', practice: { questionCount: 10, firstTryCorrect: 4 } },
    { date: '2026-12-10', subject: '英語', curriculumId: 'c1', unitId: 'u2', practice: { questionCount: 9, firstTryCorrect: 2 } },
    { date: '2026-11-01', subject: '英語', curriculumId: 'c1', unitId: 'u1', practice: { questionCount: 20, firstTryCorrect: 2 } }
  ];
  const curricula = [{ id: 'c1', subject: '英語', name: '英文法', units: [{ id: 'u1', name: '時制' }, { id: 'u2', name: '仮定法' }] }];
  const rows = buildUnitLearningSeries(records, curricula, '2026-12-12');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].unit, '時制');
  assert.equal(rows[0].questions, 10);
  assert.equal(rows[0].accuracy, 40);
});


test('unit-level priorities surface low-accuracy units with sufficient recent samples', () => {
 const curricula=[{id:'c1',subject:'英語',name:'英文法',units:[{id:'u1',name:'時制'}]}];
 const records=[{date:'2026-12-10',subject:'英語',curriculumId:'c1',unitId:'u1',practice:{questionCount:20,firstTryCorrect:8,retryCount:0,retryCorrect:0}}];
 const rows=buildLearningPriorities({records,curricula,reviews:[],mistakes:[],bosses:[],mockTargets:{}},'2026-12-12',['英語']);
 assert.equal(rows[0].subject,'英語'); assert.match(rows[0].title,/英文法：時制/); assert.match(rows[0].reasons.join(' '),/20問・初回正答率 40%/);
});

test('unit trend comparison requires ten questions in both 14-day windows and excludes future data', () => {
 const curricula=[{id:'c1',subject:'英語',name:'英文法',units:[{id:'u1',name:'時制'}]}];
 const records=[
  {date:'2026-11-28',subject:'英語',curriculumId:'c1',unitId:'u1',practice:{questionCount:10,firstTryCorrect:8}},
  {date:'2026-12-10',subject:'英語',curriculumId:'c1',unitId:'u1',practice:{questionCount:10,firstTryCorrect:4}},
  {date:'2026-12-13',subject:'英語',curriculumId:'c1',unitId:'u1',practice:{questionCount:100,firstTryCorrect:100}}
 ];
 const rows=buildUnitLearningTrends(records,curricula,'2026-12-12');
 assert.equal(rows.length,1); assert.equal(rows[0].delta,-40); assert.equal(rows[0].beforeQuestions,10); assert.equal(rows[0].nowQuestions,10);
});

test('unit trend comparison omits units without enough data in either window', () => {
 const curricula=[{id:'c1',subject:'英語',name:'英文法',units:[{id:'u1',name:'時制'}]}];
 const records=[{date:'2026-12-10',subject:'英語',curriculumId:'c1',unitId:'u1',practice:{questionCount:9,firstTryCorrect:4}}];
 assert.equal(buildUnitLearningTrends(records,curricula,'2026-12-12').length,0);
});


const questDefs = new Function('db', extractFunctionSource('questDefs') + '; return questDefs;');
test('learning quests respond to recorded practice, unit work, reviews, and resolved mistakes', () => {
  const day = '2026-12-12';
  const db = {
    records: [
      { date: day, minutes: 25, subject: '数学', practice: { questionCount: 12, firstTryCorrect: 5 } },
      { date: day, minutes: 30, subject: '英語', curriculumId: 'math-course', unitId: 'unit-1', practice: { questionCount: 10, firstTryCorrect: 0 } }
    ],
    reviews: [{ history: [{ date: day, dueDate: '2026-12-11' }] }],
    mistakes: [{ completed: true, completedAt: day + 'T12:00:00.000Z' }]
  };
  const quests = questDefs(db)(day);
  const byId = Object.fromEntries(quests.map(q => [q.id, q]));
  assert.equal(byId.practice10.done, true);
  assert.equal(byId.unitPractice.done, true);
  assert.equal(byId.reviewStep.done, true);
  assert.equal(byId.resolveMistake.done, true);
});
test('learning quests ignore invalid practice and activity from other dates', () => {
  const day = '2026-12-12';
  const db = {
    records: [
      { date: day, minutes: 25, subject: '数学', practice: { questionCount: 9, firstTryCorrect: 9 } },
      { date: day, minutes: 25, subject: '数学', practice: { questionCount: 10, firstTryCorrect: 11 }, curriculumId: 'c', unitId: 'u' },
      { date: '2026-12-11', minutes: 25, subject: '数学', practice: { questionCount: 20, firstTryCorrect: 20 }, curriculumId: 'c', unitId: 'u' }
    ],
    reviews: [{ history: [{ date: '2026-12-11' }] }],
    mistakes: [{ completed: true, completedAt: '2026-12-11T12:00:00.000Z' }]
  };
  const quests = questDefs(db)(day);
  const byId = Object.fromEntries(quests.map(q => [q.id, q]));
  assert.equal(byId.practice10.done, false);
  assert.equal(byId.unitPractice.done, false);
  assert.equal(byId.reviewStep.done, false);
  assert.equal(byId.resolveMistake.done, false);
});


const summarizeLearningActionsFn = new Function(extractFunctionSource('summarizeLearningActions')+'; return summarizeLearningActions;')();
const weeklyLearningStats = new Function('db','iso','weekStart','summarizeLearningActions',extractFunctionSource('weeklyLearningStats')+'; return weeklyLearningStats;');
test('weekly learning stats include practice, review, and resolved mistakes only within the current week through today', () => {
  const db = {
    records: [
      { date: '2026-12-07', minutes: 20, subject: '英語', practice: { questionCount: 20, firstTryCorrect: 12 } },
      { date: '2026-12-12', minutes: 30, subject: '数学', practice: { questionCount: 15, firstTryCorrect: 10 } },
      { date: '2026-12-06', minutes: 90, subject: '日本史' },
      { date: '2026-12-13', minutes: 80, subject: '国語', practice: { questionCount: 100, firstTryCorrect: 100 } },
      { date: '2026-12-11', minutes: 15, subject: '理科基礎', practice: { questionCount: 10, firstTryCorrect: 11 } }
    ],
    reviews: [{ history: [{ date: '2026-12-08' }, { date: '2026-12-12' }, { date: '2026-12-13' }] }],
    mistakes: [
      { completed: true, completedAt: '2026-12-09T10:00:00.000Z' },
      { completed: true, completedAt: '2026-12-13T10:00:00.000Z' },
      { completed: false, completedAt: '2026-12-10T10:00:00.000Z' }
    ]
  };
  const weekStart = date => { const d = new Date(date); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); };
  const stats = weeklyLearningStats(db, iso, weekStart, summarizeLearningActionsFn)('2026-12-12');
  assert.equal(stats.start, '2026-12-07');
  assert.equal(stats.minutes, 65);
  assert.equal(stats.days, 3);
  assert.equal(stats.subjects, 3);
  assert.equal(stats.practiceQuestions, 35);
  assert.equal(stats.reviewSteps, 2);
  assert.equal(stats.resolvedMistakes, 1);
});
test('weekly stats handle empty history and never count future-dated records', () => {
  const weekStart = () => '2026-12-07';
  const stats = weeklyLearningStats({ records: [{ date: '2026-12-13', minutes: 99, subject: '英語' }], reviews: [], mistakes: [] }, iso, weekStart, summarizeLearningActionsFn)('2026-12-12');
  assert.equal(stats.minutes, 0);
  assert.equal(stats.practiceQuestions, 0);
  assert.equal(stats.reviewSteps, 0);
  assert.equal(stats.resolvedMistakes, 0);
});


test('learning action summary counts review history and completed mistakes within the requested date window', () => {
  const summary = summarizeLearningActionsFn(
    [{ history: [{ date: '2026-12-06' }, { date: '2026-12-07' }, { date: '2026-12-12' }, { date: '2026-12-13' }] }],
    [
      { completed: true, completedAt: '2026-12-08T12:00:00.000Z' },
      { completed: true, completedAt: '2026-12-13T12:00:00.000Z' },
      { completed: false, completedAt: '2026-12-09T12:00:00.000Z' }
    ],
    '2026-12-07', '2026-12-12'
  );
  assert.deepEqual(summary, { reviewSteps: 2, resolvedMistakes: 1 });
});
test('weekly event can rotate to a learning challenge and calculate its progress', () => {
  const db = {
    records: [{ date: '2026-12-28', minutes: 30, subject: '数学', practice: { questionCount: 50, firstTryCorrect: 25 } }],
    reviews: [{ history: Array.from({ length: 5 }, () => ({ date: '2026-12-28' })) }],
    mistakes: Array.from({ length: 3 }, () => ({ completed: true, completedAt: '2026-12-28T12:00:00.000Z' }))
  };
  const iso = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
  const weekStart = d => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay()+6)%7)); return iso(x); };
  const statsFn = weeklyLearningStats(db,iso,weekStart,summarizeLearningActionsFn);
  const eventFn = new Function('db','iso','weekStart','weeklyLearningStats',extractFunctionSource('weeklyEvent')+'; return weeklyEvent;')(db,iso,weekStart,statsFn);
  const event = eventFn('2026-12-30');
  assert.equal(event.name, '演習の旅人');
  assert.equal(event.value, 50);
  assert.equal(event.done, true);
  assert.equal(event.key, '2026-12-28:weekly-event');
});


test('daily event rotation includes learning-based practice, review, and mistake actions', () => {
  const db = {
    records: [{ date: '2026-12-12', minutes: 20, subject: '数学', practice: { questionCount: 12, firstTryCorrect: 6 } }],
    reviews: [],
    mistakes: []
  };
  const eventFn = new Function('db','summarizeLearningActions','iso',extractFunctionSource('dailyEvent')+'; return dailyEvent;')(
    db, summarizeLearningActionsFn, d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
  );
  const event = eventFn('2026-12-12');
  assert.equal(event.name, '今日の演習者');
  assert.equal(event.value, 12);
  assert.equal(event.done, true);
  assert.equal(event.key, '2026-12-12:daily-event');
});

test('unchecked save operations are not allowed in story, party, and report flows', () => {
  const guarded = [
    ['deleteReport', 'if(!save()){db.reports=previousReports;return}'],
    ['openStory', 'if(!save()){db.storyRead=previousStoryRead;return}'],
    ['openArchiveEpisode', 'if(!save()){db.companionStoryRead=previousCompanionStoryRead;return}'],
    ['openCompanionStory', 'if(!save()){if(previousEpisodeIndex===undefined)delete db.companionEpisodeIndex;else db.companionEpisodeIndex=previousEpisodeIndex;return}'],
    ['togglePartyMember', 'if(!save()){db.partyMembers=previousMembers;'],
    ['chooseCompanion', 'if(!save()){if(previousFavorite===undefined)delete db.favoriteCompanion;'],
    ['homePartyTalk', 'if(!save()){db.homeDialogueIndex=previousIndex;return}'],
    ['talkCompanion', 'if(!save()){if(previousScenes===undefined)delete db.companionBondScenes;']
  ];
  for (const [name, expected] of guarded) {
    assert.ok(extractFunctionSource(name).includes(expected), name + ' must roll back state when saving fails');
  }
});

test('party and dialogue UI only update after persistence succeeds', () => {
  assert.match(extractFunctionSource('togglePartyMember'), /if\(!save\(\)\)[\s\S]*?return\}renderParty\(\)/);
  assert.match(extractFunctionSource('chooseCompanion'), /if\(!save\(\)\)[\s\S]*?return\}renderParty\(\)/);
  assert.match(extractFunctionSource('homePartyTalk'), /if\(!save\(\)\)[\s\S]*?return\}let lines=/);
});

test('unreadable local data is protected from ordinary saves until backup restore', () => {
  const saveSource = extractFunctionSource('save');
  const loadSource = extractFunctionSource('load');
  assert.match(loadSource, /asterRepository\.read\(blank\)/);
  assert.match(loadSource, /asterDataRecoveryRaw=result\.raw/);
  assert.match(saveSource, /asterDataLoadError&&!allowRecovery/);
  assert.match(saveSource, /preserveAsterRecoveryData\(localStorage,KEY,asterDataRecoveryRaw\)/);
  assert.match(html, /if\(!save\(true\)\)\{\s*db=previous;[\s\S]{0,500}?return;\s*\}/);
});

test('backup validation accepts optional intelligence provenance on study tasks and rejects malformed metadata', () => {
  const valid = validBackup();
  valid.studyTasks = [{ id: 'task-intel-1', date: '2026-12-13', subject: '英語', title: '長文演習', minutes: 25, done: false,
    recommendation: { source: 'intelligence', score: 42, reason: '直近14日の演習結果', createdAt: '2026-12-13T09:00:00.000Z' } }];
  assert.equal(validateBackup(valid), true);
  const invalid = validBackup();
  invalid.studyTasks = [{ id: 'task-intel-2', date: '2026-12-13', subject: '英語', title: '長文演習', minutes: 25, done: false,
    recommendation: { source: 'intelligence', score: 5000, reason: 'x', createdAt: 'not-a-date' } }];
  assert.throws(() => validateBackup(invalid), /invalid task recommendation/);
});

test('backup validation rejects unsafe IDs in every user-generated collection', () => {
  const record = { id: 'safe-id_123', date: '2026-12-12', subject: '英語', content: '長文', minutes: 30 };
  const safe = validBackup();
  safe.records.push(record);
  assert.equal(validateBackup(safe), true);

  const invalidRecord = validBackup();
  invalidRecord.records.push({ ...record, id: "bad'\\" });
  assert.throws(() => validateBackup(invalidRecord), /invalid record id/);

  const invalidMock = validBackup();
  invalidMock.bosses.push({ id: 'bad/id', name: '模試', date: '2026-12-12', score: 10, full: 100 });
  assert.throws(() => validateBackup(invalidMock), /invalid mock result/);

  const invalidTask = validBackup();
  invalidTask.studyTasks = [{ id: 'bad id', date: '2026-12-12', subject: '英語', title: '演習', minutes: 30, done: false }];
  assert.throws(() => validateBackup(invalidTask), /invalid study task/);

  const invalidMistake = validBackup();
  invalidMistake.mistakes = [{ id: 'bad<id>', subject: '英語', title: '確認', error: '原因', solution: '', dueDate: '2026-12-13', completed: false }];
  assert.throws(() => validateBackup(invalidMistake), /invalid mistake id/);

  const invalidReview = validBackup();
  invalidReview.reviews = [{ id: 'bad"id', subject: '英語', title: '復習', dueDate: '2026-12-13', step: 0, completed: false }];
  assert.throws(() => validateBackup(invalidReview), /invalid review id/);

  const invalidCourse = validBackup();
  invalidCourse.curricula = [{ id: 'bad/id', subject: '英語', name: '講座', units: [] }];
  assert.throws(() => validateBackup(invalidCourse), /invalid curriculum id/);

  const invalidUnit = validBackup();
  invalidUnit.curricula = [{ id: 'course-1', subject: '英語', name: '講座', units: [{ id: 'bad id', name: '単元', done: false }] }];
  assert.throws(() => validateBackup(invalidUnit), /invalid curriculum unit/);
});


test('ordinary backup export is blocked when primary data could not be loaded', () => {
  assert.match(html, /function exportData\(\)\{if\(asterDataLoadError\)/);
  assert.match(html, /復旧用データを書き出してね/);
  assert.match(html, /if\(typeof validateBackup==='function'\)validateBackup\(db\)/);
});


test('backup import accepts the versioned envelope and validates its app-data payload', () => {
  assert.match(html, /const envelope=normalizeAsterBackupEnvelope\(parsed\)/);
  assert.match(html, /validateBackup\(envelope\.data\)/);
  assert.match(html, /writeAsterAuxiliaryBatch\(localStorage,nextEntries\)/);
  assert.match(html, /const rollback=rollbackAuxiliary\(\)/);
});

test('backup export includes validated auxiliary local state', () => {
  assert.match(html, /collectAsterAuxiliaryBackup\(localStorage\)/);
  assert.match(html, /createAsterBackupEnvelope\(db,auxiliary\.values\)/);
});


test('backup restore asks for confirmation before mutating auxiliary settings', () => {
  const handlerStart = html.indexOf("document.getElementById('importFile').addEventListener");
  const handlerEnd = html.indexOf('function clearData()', handlerStart);
  const handler = html.slice(handlerStart, handlerEnd);
  assert.ok(handler.indexOf('if(!confirm(') < handler.indexOf('writeAsterAuxiliaryBatch(localStorage,nextEntries)'));
  assert.match(handler, /const previous=db;\s*let previousAuxiliary=null,importedAuxiliaryKeys=\[\],auxiliaryApplied=false,committed=false,primaryApplied=false/);
  assert.match(handler, /const rollbackAuxiliary=\(\)=>/);
  assert.match(handler, /if\(!committed\)\{\s*let primaryRollbackOk=true/);
  assert.match(handler, /if\(primaryApplied\)\{db=previous;primaryRollbackOk=save\(true\)\}else db=previous/);
  assert.match(handler, /const rollback=rollbackAuxiliary\(\)/);
});


test('all inline auxiliary localStorage writes use the atomic persistence boundary', () => {
  assert.doesNotMatch(html, /localStorage\.setItem\s*\(/);
  assert.match(html, /function saveAsterAuxiliary\(entries\)/);
  assert.match(html, /writeAsterAuxiliaryBatch\(localStorage,entries\)/);
});

test('focus timer auxiliary writes report storage failures rather than silently succeeding', () => {
  const focusSource = fs.readFileSync(path.join(__dirname, '..', 'js/focus-timer.js'), 'utf8');
  assert.match(focusSource, /function persistFocusTimer\(\)\{try\{localStorage\.setItem/);
  assert.match(focusSource, /catch\(e\)\{toast\('タイマー状態を保存できなかったよ'\);return false\}/);
});


test('full backup export includes the validated app envelope and photo archive', () => {
  assert.match(html, /async function exportFullBackup\(\)/);
  assert.match(html, /createAsterBackupEnvelope\(db,auxiliary\.values\)/);
  assert.match(html, /createAsterFullBackupZip\(envelope\.backup,photos\)/);
  assert.match(html, /aster-full-backup-/);
});

test('full ZIP restore validates and confirms before writes, then replaces photos last', () => {
  const start = html.indexOf("document.getElementById('importFile').addEventListener");
  const end = html.indexOf('function clearData()', start);
  const handler = html.slice(start, end);
  assert.ok(handler.indexOf('readAsterFullBackupZip(file)') < handler.indexOf('if(!confirm('));
  assert.ok(handler.indexOf('if(!confirm(') < handler.indexOf('writeAsterAuxiliaryBatch(localStorage,nextEntries)'));
  assert.ok(handler.indexOf('if(!save(true))') < handler.indexOf('await replacePhotoArchive(fullBackup.photos)'));
  assert.match(handler, /primaryRollbackOk=save\(true\)/);
  assert.ok(handler.indexOf('committed=true') > handler.indexOf('await replacePhotoArchive(fullBackup.photos)'));
  assert.ok(handler.indexOf('committed=true') < handler.indexOf('renderPhotos()'));
  assert.match(handler, /if\(!committed\)/);
});

test('legacy JSON restore remains supported and does not overwrite photos', () => {
  const start = html.indexOf("document.getElementById('importFile').addEventListener");
  const end = html.indexOf('function clearData()', start);
  const handler = html.slice(start, end);
  assert.match(handler, /parsed=JSON\.parse\(await file\.text\(\)\)/);
  assert.match(handler, /const isFullZip=/);
  assert.match(handler, /if\(fullBackup\)\{/);
});
