const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const match = html.match(/function validateStoredCollections\(data\)\{[\s\S]*?function parseStoredState\(raw,defaults\)\{[\s\S]*?\n\}/);
assert.ok(match, 'parseStoredState helper must exist in app source');
const parseStoredState = vm.runInNewContext(`${match[0]}; parseStoredState`, { iso: d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-') });

test('empty storage starts with defaults and no recovery gate', () => {
  const defaults = { records: [], reports: [], goal: 180 };
  const result = parseStoredState(null, defaults);
  assert.equal(result.recovery, false);
  assert.deepEqual(JSON.parse(JSON.stringify(result.state)), defaults);
});

test('valid stored data is merged with defaults for legacy optional fields', () => {
  const defaults = { records: [], reports: [], goal: 180, inventory: [] };
  const result = parseStoredState(JSON.stringify({ records: [{ id: 'r1', date: '2026-12-13', subject: '英語', content: '長文読解', minutes: 45 }], reports: [] }), defaults);
  assert.equal(result.recovery, false);
  assert.equal(result.state.goal, 180);
  assert.deepEqual(JSON.parse(JSON.stringify(result.state.records)), [{ id: 'r1', date: '2026-12-13', subject: '英語', content: '長文読解', minutes: 45 }]);
});

test('malformed JSON is flagged without changing the original raw payload', () => {
  const raw = '{ "records": [';
  const result = parseStoredState(raw, { records: [], reports: [] });
  assert.equal(result.recovery, true);
  assert.equal(result.raw, raw);
  assert.deepEqual(JSON.parse(JSON.stringify(result.state)), { records: [], reports: [] });
});

test('invalid roots and malformed known collection fields enter recovery mode', () => {
  for (const raw of ['null', '[]', '"text"', JSON.stringify({ records: {} }), JSON.stringify({ reviews: {} }), JSON.stringify({ equipped: [] })]) {
    assert.equal(parseStoredState(raw, { records: [], reports: [] }).recovery, true, raw);
  }
});

test('unknown optional fields remain compatible and are retained', () => {
  const result = parseStoredState(JSON.stringify({ records: [], reports: [], pluginState: { v: 1 } }), { records: [], reports: [] });
  assert.equal(result.recovery, false);
  assert.deepEqual(JSON.parse(JSON.stringify(result.state.pluginState)), { v: 1 });
});

test('legacy story-read arrays remain valid and archive progress uses a separate object', () => {
  const defaults = { records: [], reports: [], storyRead: [], archiveStoryRead: {} };
  const result = parseStoredState(JSON.stringify({ storyRead: ['chapter-1'], archiveStoryRead: { 'lilia-1': true } }), defaults);
  assert.equal(result.recovery, false);
  assert.deepEqual(JSON.parse(JSON.stringify(result.state.storyRead)), ['chapter-1']);
  assert.deepEqual(JSON.parse(JSON.stringify(result.state.archiveStoryRead)), { 'lilia-1': true });
});

test('invalid archive progress container type enters recovery mode', () => {
  const defaults = { records: [], reports: [], storyRead: [], archiveStoryRead: {} };
  assert.equal(parseStoredState(JSON.stringify({ archiveStoryRead: [] }), defaults).recovery, true);
});

test('legacy object-shaped storyRead is migrated into archiveStoryRead without losing progress', () => {
  const defaults = { records: [], reports: [], storyRead: [], archiveStoryRead: {} };
  const result = parseStoredState(JSON.stringify({ storyRead: { 'lilia-1': true } }), defaults);
  assert.equal(result.recovery, false);
  assert.deepEqual(JSON.parse(JSON.stringify(result.state.storyRead)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(result.state.archiveStoryRead)), { 'lilia-1': true });
});

test('non-array, non-object storyRead is rejected for recovery', () => {
  const result = parseStoredState(JSON.stringify({ storyRead: 'broken' }), { records: [], reports: [], storyRead: [] });
  assert.equal(result.recovery, true);
});

test('source-derived initial v1 fixture receives later optional defaults', () => {
  const fixturePath = path.join(__dirname, 'fixtures', 'legacy-v1-core.synthetic.json');
  const legacy = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
  const defaults = {
    records: [], reports: [], bosses: [], claimed: {}, goal: 180,
    inventory: [], equipped: { badge: null, cloak: null, title: null, head: null },
    partyMembers: ['lilia'], homeBackground: 'royal', studyTasks: [], reviews: [],
    mistakes: [], curricula: [], storyRead: [], archiveStoryRead: {}
  };
  const result = parseStoredState(JSON.stringify(legacy), defaults);
  assert.equal(result.recovery, false);
  assert.equal(result.state.goal, 180);
  assert.deepEqual(JSON.parse(JSON.stringify(result.state.records)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(result.state.inventory)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(result.state.equipped)), defaults.equipped);
  assert.deepEqual(JSON.parse(JSON.stringify(result.state.partyMembers)), ['lilia']);
  assert.deepEqual(JSON.parse(JSON.stringify(result.state.studyTasks)), []);
  assert.equal(result.state.created, legacy.created);
});

test('legacy story-read migration rejects malformed existing archive data without losing the raw payload', () => {
  const defaults = { records: [], reports: [], storyRead: [], archiveStoryRead: {} };
  for (const archiveStoryRead of [[], 'broken', null, 7]) {
    const raw = JSON.stringify({ storyRead: { 'lilia-1': true }, archiveStoryRead });
    const result = parseStoredState(raw, defaults);
    assert.equal(result.recovery, true, raw);
    assert.equal(result.raw, raw);
  }
});

test('legacy story-read migration preserves valid current archive markers over legacy duplicates', () => {
  const defaults = { records: [], reports: [], storyRead: [], archiveStoryRead: {} };
  const result = parseStoredState(JSON.stringify({
    storyRead: { 'lilia-1': false, 'lilia-2': true },
    archiveStoryRead: { 'lilia-1': true }
  }), defaults);
  assert.equal(result.recovery, false);
  assert.deepEqual(JSON.parse(JSON.stringify(result.state.storyRead)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(result.state.archiveStoryRead)), {
    'lilia-1': true, 'lilia-2': true
  });
});

test('backup import shares the same guarded legacy migration helper', () => {
  assert.match(html, /x=normalizeLegacyStoryRead\(x\);validateBackup\(x\)/);
});


test('invalid progression fields enter recovery mode and preserve the raw payload', () => {
  const defaults = { records: [], reports: [], inventory: [], partyMembers: ['lilia'] };
  for (const invalid of [
    { bonusGems: 'not-a-number' },
    { favoriteCompanion: 42 },
    { homeDialogueIndex: -1 },
    { homeDialogueIndex: 1.25 },
  ]) {
    const raw = JSON.stringify({ records: [], reports: [], ...invalid });
    const result = parseStoredState(raw, defaults);
    assert.equal(result.recovery, true, raw);
    assert.equal(result.raw, raw);
  }
});

test('valid progression fields remain compatible when loading stored state', () => {
  const defaults = { records: [], reports: [], inventory: [], partyMembers: ['lilia'] };
  const result = parseStoredState(JSON.stringify({
    records: [], reports: [], bonusGems: -2, favoriteCompanion: 'lilia', homeDialogueIndex: 4
  }), defaults);
  assert.equal(result.recovery, false);
  assert.equal(result.state.bonusGems, -2);
  assert.equal(result.state.favoriteCompanion, 'lilia');
  assert.equal(result.state.homeDialogueIndex, 4);
});


test('backup validation delegates structural checks to the shared stored-state validator', () => {
  assert.match(html, /function validateBackup\(x\)\{[^\n]*validateStoredCollections\(x\)/);
});


test('duplicate curriculum unit IDs enter recovery mode without discarding the raw payload', () => {
  const raw = JSON.stringify({
    curricula: [{
      id: 'course-1', subject: '英語', name: '英語読解',
      units: [
        { id: 'unit-1', name: '長文読解', done: false },
        { id: 'unit-1', name: '英文解釈', done: false }
      ]
    }]
  });
  const result = parseStoredState(raw, { records: [], reports: [], curricula: [] });
  assert.equal(result.recovery, true);
  assert.equal(result.raw, raw);
});


test('unavailable localStorage enters recovery mode instead of starting an overwriteable empty state', () => {
  const match = html.match(/function load\(\)\{[\s\S]*?\n\}/);
  assert.ok(match, 'load helper must exist');
  const context = {
    KEY: 'aster-data-v1',
    storageRecoveryRequired: false,
    storageRecoveryRaw: null,
    localStorage: { getItem() { throw new Error('storage unavailable'); } },
    blank: () => ({ records: [], reports: [] })
  };
  const load = vm.runInNewContext(match[0] + '; load', context);
  const state = load();
  assert.equal(context.storageRecoveryRequired, true);
  assert.equal(context.storageRecoveryRaw, null);
  assert.deepEqual(JSON.parse(JSON.stringify(state)), { records: [], reports: [] });
});
