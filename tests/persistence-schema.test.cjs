const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const practiceEvidence = require('../src/learning/practice-evidence.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const match = html.match(/function validateStoredCollections\(data\)\{[\s\S]*?\n\}/);
assert.ok(match, 'validateStoredCollections helper must exist');
const validate = vm.runInNewContext(`${match[0]}; validateStoredCollections`, {
  iso: d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-'),
  ASTER: { learning: { practiceEvidence } },
});

const valid = {
  records: [{ id: 'r1', date: '2026-12-13', subject: '英語', content: '長文読解', minutes: 45, difficulty: 'normal' }],
  reports: [{ date: '2026-12-13', sleep: '7', focus: '4', condition: '普通', motivation: '3', review: '', tomorrow: '数学' }],
  studyTasks: [{ id: 't1', date: '2026-12-13', subject: '数学', title: '微積演習', minutes: 30, done: false, createdAt: '2026-12-13T00:00:00.000Z' }],
  bosses: [{ id: 'b1', name: '12月模試', date: '2026-12-13', score: 700, full: 1000, subjectScores: { 英語: 75 } }],
  reviews: [{ id: 'v1', subject: '日本史', title: '古代史', dueDate: '2026-12-14', step: 1, completed: false, history: [{ date: '2026-12-13', dueDate: '2026-12-13' }] }],
  mistakes: [{ id: 'm1', subject: '数学', title: '微分', dueDate: '2026-12-14', error: '符号ミス', solution: '導関数を確認', completed: false }],
  curricula: [{ id: 'c1', subject: '英語', name: 'LEAP', units: [{ id: 'u1', name: 'Section 1', done: true }] }],
  inventory: ['badge-1'], partyMembers: ['lilia'], companionFavorites: ['kael'], storyRead: ['chapter-1'],
  claimed: { quest1: { exp: 10, coins: 5 } }, equipped: { badge: null, cloak: null, title: null, head: null },
  mockTargets: { 英語: 80 }, archiveStoryRead: { 'lilia-1': true },
  companionEpisodeIndex: { lilia: 1 }, companionTalks: { lilia: 3 }, companionBondScenes: { lilia: [2, 4] },
  goal: 180, homeBackground: 'royal'
};

test('accepts representative valid nested application state', () => {
  assert.equal(validate(valid), true);
});

test('rejects malformed nested study records', () => {
  for (const record of [
    { ...valid.records[0], date: '2026-02-30' },
    { ...valid.records[0], minutes: 0 },
    { ...valid.records[0], content: '' },
    { ...valid.records[0], companions: 'lilia' },
  ]) assert.throws(() => validate({ records: [record] }), /invalid records/);
});

test('rejects malformed daily reports and study tasks', () => {
  assert.throws(() => validate({ reports: [{ date: 'not-a-date' }] }), /invalid reports/);
  assert.throws(() => validate({ reports: [{ date: '2026-12-13', review: 42 }] }), /invalid reports/);
  assert.throws(() => validate({ studyTasks: [{ ...valid.studyTasks[0], done: 'yes' }] }), /invalid studyTasks/);
  assert.throws(() => validate({ studyTasks: [{ ...valid.studyTasks[0], minutes: 0 }] }), /invalid studyTasks/);
});

test('rejects malformed mock results and nested subject scores', () => {
  assert.throws(() => validate({ bosses: [{ ...valid.bosses[0], score: 1200 }] }), /invalid bosses/);
  assert.throws(() => validate({ bosses: [{ ...valid.bosses[0], subjectScores: { 英語: 140 } }] }), /invalid bosses/);
});

test('rejects malformed review history and curriculum units', () => {
  assert.throws(() => validate({ reviews: [{ ...valid.reviews[0], history: [{ date: 'bad', dueDate: '2026-12-13' }] }] }), /invalid reviews/);
  assert.throws(() => validate({ curricula: [{ ...valid.curricula[0], units: [{ id: 'u1', name: '', done: false }] }] }), /invalid curricula/);
});

test('rejects malformed mistakes and reward state maps', () => {
  assert.throws(() => validate({ mistakes: [{ ...valid.mistakes[0], completed: 'false' }] }), /invalid mistakes/);
  assert.throws(() => validate({ claimed: { quest1: { exp: -1 } } }), /invalid claimed/);
  assert.throws(() => validate({ companionBondScenes: { lilia: '2,4' } }), /invalid companionBondScenes/);
});

test('rejects duplicate collection identities and report dates', () => {
  assert.throws(() => validate({ records: [valid.records[0], { ...valid.records[0] }] }), /duplicate records/);
  assert.throws(() => validate({ reports: [valid.reports[0], { ...valid.reports[0] }] }), /duplicate reports date/);
});

test('rejects unknown equipment slots even when their value is null', () => {
  assert.throws(() => validate({ equipped: { unknown: null } }), /invalid equipped/);
});


test('validates remaining persisted progression fields', () => {
  assert.equal(validate({ bonusGems: -5, favoriteCompanion: 'lilia', homeDialogueIndex: 12 }), true);
  assert.equal(validate({ bonusGems: 0, favoriteCompanion: 'akari', homeDialogueIndex: 0, homeBackground: 'garden' }), true);
});

test('rejects invalid persisted progression field types and ranges', () => {
  for (const value of ['five', null, 1.5, 100000001]) {
    assert.throws(() => validate({ bonusGems: value }), /invalid bonusGems/);
  }
  for (const value of ['', ' '.repeat(2), 42, {}, 'x'.repeat(81), 'new-companion-id']) {
    assert.throws(() => validate({ favoriteCompanion: value }), /invalid favoriteCompanion/);
  }
  for (const value of [-1, 1.5, 1000001, 'later', null]) {
    assert.throws(() => validate({ homeDialogueIndex: value }), /invalid homeDialogueIndex/);
  }
});




test('persisted state registry covers every db property referenced by the app', () => {
  const registryMatch = html.match(/const PERSISTED_STATE_FIELDS=Object\.freeze\(\[([\s\S]*?)\]\);/);
  assert.ok(registryMatch, 'persistent state field registry must exist');
  const registered = [...registryMatch[1].matchAll(/'([^']+)'/g)].map(match => match[1]).sort();
  const referencedSet = new Set([...html.matchAll(/\bdb\.([A-Za-z_$][\w$]*)/g)].map(match => match[1]));
  referencedSet.add('created'); // initialized in blank() and retained in persisted state
  const referenced = [...referencedSet].sort();
  assert.deepEqual(registered.filter(field => referencedSet.has(field)), referenced, 'every db.<field> must be registered');
  assert.ok(registered.includes('practiceEvents'), 'optional practiceEvents must be registered explicitly');
  const validator = html.match(/function validateStoredCollections\(data\)\{[\s\S]*?\n\}/)?.[0] || '';
  for (const field of registered) {
    assert.ok(
      validator.includes("'" + field + "'") || validator.includes("data." + field),
      'persisted field "' + field + '" must have an explicit validation policy'
    );
  }
});

test('enforces bounded archive progress and companion progression enums', () => {
  assert.equal(validate({ archiveStoryRead: { 'episode-1': true } }), true);
  assert.throws(() => validate({ archiveStoryRead: { 'episode-1': 'true' } }), /invalid archiveStoryRead/);
  assert.throws(() => validate({ archiveStoryRead: { ['x'.repeat(129)]: true } }), /invalid archiveStoryRead/);
  assert.equal(validate({ companionBondScenes: { lilia: [2, 4, 10] }, companionTalks: { akari: 2 }, companionEpisodeIndex: { ren: 1 } }), true);
  assert.throws(() => validate({ companionBondScenes: { lilia: [1] } }), /invalid companionBondScenes/);
  assert.throws(() => validate({ companionBondScenes: { lilia: [2, 2] } }), /invalid companionBondScenes/);
  assert.throws(() => validate({ companionBondScenes: { unknown: [2] } }), /invalid companionBondScenes/);
  assert.throws(() => validate({ companionTalks: { unknown: 1 } }), /invalid companionTalks/);
  assert.throws(() => validate({ companionEpisodeIndex: { unknown: 1 } }), /invalid companionEpisodeIndex/);
});

test('restricts home background to the values emitted by the UI', () => {
  for (const value of ['royal', 'academy', 'garden']) assert.equal(validate({ homeBackground: value }), true);
  assert.throws(() => validate({ homeBackground: 'unknown-background' }), /invalid homeBackground/);
});

test('validates the optional creation timestamp without rejecting legacy omissions', () => {
  assert.equal(validate({ created: '2026-12-13T00:00:00.000Z' }), true);
  assert.equal(validate({}), true);
  assert.throws(() => validate({ created: 'not-a-date' }), /invalid created/);
  assert.throws(() => validate({ created: 42 }), /invalid created/);
});


function validPracticeEvent(id) {
  return {
    id, date: '2026-12-14', occurredAt: '2026-12-14T10:00:00.000Z',
    subject: '英語', questionCount: 1, correctCount: 1,
    retryCount: 0, hintCount: 0, curriculumRefs: [],
  };
}

test('legacy state without practiceEvents remains valid and is not mutated', () => {
  const legacy = { records: [], reports: [], bosses: [] };
  const before = JSON.stringify(legacy);
  assert.equal(validate(legacy), true);
  assert.equal(Object.hasOwn(legacy, 'practiceEvents'), false);
  assert.equal(JSON.stringify(legacy), before);
});

test('stored-state validator accepts exactly 10000 canonical practice events', () => {
  const events = Array.from({ length: 10000 }, (_, index) => validPracticeEvent('event-' + index));
  assert.equal(validate({ practiceEvents: events }), true);
});

test('stored-state validator rejects malformed, duplicate, sparse, and over-cap practice events', () => {
  assert.throws(() => validate({ practiceEvents: [validPracticeEvent('bad'), { id: 'broken' }] }), /invalid practiceEvents/);
  assert.throws(() => validate({ practiceEvents: [validPracticeEvent('same'), validPracticeEvent('same')] }), /invalid practiceEvents/);
  const sparse = [];
  sparse.length = 1;
  assert.throws(() => validate({ practiceEvents: sparse }), /invalid practiceEvents/);
  const overCap = Array.from({ length: 10001 }, (_, index) => validPracticeEvent('event-' + index));
  assert.throws(() => validate({ practiceEvents: overCap }), /invalid practiceEvents/);
});

test('canonical practice evidence module loads before inline code and attaches its browser API', () => {
  const moduleTag = '<script src="./src/learning/practice-evidence.js"></script>';
  const inlineTag = '<script>';
  const moduleIndex = html.indexOf(moduleTag);
  const inlineIndex = html.indexOf(inlineTag, moduleIndex + moduleTag.length);
  assert.ok(moduleIndex >= 0 && inlineIndex > moduleIndex, 'canonical validator script must load before app inline code');
  const moduleSource = fs.readFileSync(path.join(__dirname, '..', 'src/learning/practice-evidence.js'), 'utf8');
  const browserContext = {};
  vm.runInNewContext(moduleSource, browserContext);
  assert.equal(typeof browserContext.ASTER.learning.practiceEvidence.validatePracticeEvents, 'function');
});


test('malformed persisted practiceEvents preserve the original raw payload for recovery', () => {
  const storedMatch = html.match(/function validateStoredCollections\(data\)\{[\s\S]*?\n\}/);
  const normalizeMatch = html.match(/function normalizeLegacyStoryRead\(data\)\{[\s\S]*?\n\}/);
  const parseMatch = html.match(/function parseStoredState\(raw,defaults\)\{[\s\S]*?\n\}/);
  assert.ok(storedMatch && normalizeMatch && parseMatch, 'stored-state recovery helpers must exist');
  const context = {
    ASTER: { learning: { practiceEvidence } },
    iso: d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-'),
  };
  vm.runInNewContext([storedMatch[0], normalizeMatch[0], parseMatch[0]].join('\n'), context);
  const parse = vm.runInNewContext('parseStoredState', context);
  const raw = JSON.stringify({ records: [], reports: [], bosses: [], practiceEvents: [{ id: 'invalid' }] });
  const result = parse(raw, { records: [], reports: [], bosses: [] });
  assert.equal(result.recovery, true);
  assert.equal(result.raw, raw);
  assert.equal(result.state.records.length, 0);
});


test('companion favorites are optional, unique, and restricted to known companions', () => {
  assert.equal(validate({ companionFavorites: ['lilia', 'kael'] }), true);
  assert.equal(validate({}), true);
  assert.throws(() => validate({ companionFavorites: ['lilia', 'lilia'] }), /invalid companionFavorites/);
  assert.throws(() => validate({ companionFavorites: ['unknown'] }), /invalid companionFavorites/);
  assert.throws(() => validate({ companionFavorites: 'lilia' }), /invalid companionFavorites/);
});
