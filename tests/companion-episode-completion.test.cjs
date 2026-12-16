const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const helperMatch = html.match(/function markCompanionEpisodeRead\(ep\)\{[\s\S]*?function syncProfileEpisodeRead\(/);
assert.ok(helperMatch, 'companion episode state helpers must exist');
const helperSource = helperMatch[0].replace(/function syncProfileEpisodeRead\($/, '');

function helpersFor(db) {
  const context = { db };
  vm.runInNewContext(helperSource, context);
  return context;
}

test('completing an episode preserves other completion flags', () => {
  const db = { archiveStoryCompleted: { 'lilia-1': true } };
  const h = helpersFor(db);
  const snapshot = h.markCompanionEpisodeCompleted('kael-3');
  assert.equal(snapshot.changed, true);
  assert.deepEqual(JSON.parse(JSON.stringify(db.archiveStoryCompleted)), {
    'lilia-1': true,
    'kael-3': true,
  });
});

test('completing an already completed episode is idempotent', () => {
  const original = { 'lilia-3': true };
  const db = { archiveStoryCompleted: original };
  const h = helpersFor(db);
  const snapshot = h.markCompanionEpisodeCompleted('lilia-3');
  assert.equal(snapshot.changed, false);
  assert.equal(db.archiveStoryCompleted, original);
});

test('failed persistence rolls completion state back exactly', () => {
  const original = { 'lilia-1': true };
  const db = { archiveStoryCompleted: original };
  const h = helpersFor(db);
  const snapshot = h.markCompanionEpisodeCompleted('kael-3');
  h.rollbackCompanionEpisodeCompleted(snapshot);
  assert.equal(db.archiveStoryCompleted, original);
});

test('closing the story reader early does not mark an episode completed', () => {
  const close = html.match(/function closeStory\(e,completed=false\)\{[\s\S]*?\n/);
  assert.ok(close, 'story reader close handler must exist');
  assert.match(close[0], /if\(!completed\|\|!id\)return/);
  assert.ok(close[0].indexOf('if(!completed||!id)return') < close[0].indexOf('markCompanionEpisodeCompleted'));
});

test('the explicit reader-end action commits completion with rollback on save failure', () => {
  assert.match(html, /function finishStoryReader\(\)\{closeStory\(null,true\)\}/);
  const close = html.match(/function closeStory\(e,completed=false\)\{[\s\S]*?\n/);
  assert.ok(close);
  assert.match(close[0], /markCompanionEpisodeCompleted/);
  assert.match(close[0], /rollbackCompanionEpisodeCompleted/);
  assert.match(close[0], /save\(\)/);
  assert.match(html, /class="story-reader-done" onclick="finishStoryReader\(\)"/);
  assert.match(html, /const done=book\.querySelector\('\.story-reader-done'\);if\(done\)done\.disabled=percent<100/);
});

test('completion ledger is registered and validates boolean episode flags', () => {
  assert.match(html, /PERSISTED_STATE_FIELDS=Object\.freeze\(\[[\s\S]*?'archiveStoryCompleted'/);
  assert.match(html, /invalid archiveStoryCompleted/);
});
