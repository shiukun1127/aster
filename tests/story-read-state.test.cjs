const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const helperMatch = html.match(/function markCompanionEpisodeRead\(ep\)\{[\s\S]*?function syncProfileEpisodeRead\(/);
assert.ok(helperMatch, 'shared companion episode read-state helpers must exist');
const helperSource = helperMatch[0].replace(/function syncProfileEpisodeRead\($/, '');

function helpersFor(db) {
  const context = { db };
  vm.runInNewContext(helperSource, context);
  return context;
}

test('marking a companion episode read preserves other episode read flags', () => {
  const db = { archiveStoryRead: { 'lilia-1': true } };
  const h = helpersFor(db);
  const snapshot = h.markCompanionEpisodeRead({ id: 'kael-2' });
  assert.equal(snapshot.changed, true);
  assert.deepEqual(JSON.parse(JSON.stringify(db.archiveStoryRead)), {
    'lilia-1': true,
    'kael-2': true,
  });
});

test('marking an already-read episode is idempotent and does not replace state', () => {
  const original = { 'lilia-1': true };
  const db = { archiveStoryRead: original };
  const h = helpersFor(db);
  const snapshot = h.markCompanionEpisodeRead({ id: 'lilia-1' });
  assert.equal(snapshot.changed, false);
  assert.equal(db.archiveStoryRead, original);
});

test('failed persistence can roll back a newly marked episode exactly', () => {
  const original = { 'lilia-1': true };
  const db = { archiveStoryRead: original };
  const h = helpersFor(db);
  const snapshot = h.markCompanionEpisodeRead({ id: 'kael-2' });
  h.rollbackCompanionEpisodeRead(snapshot);
  assert.equal(db.archiveStoryRead, original);
});

test('archive and conversation story entry points share the same read-state transaction', () => {
  const archive = html.match(/function openArchiveEpisode\(id,index\)\{[\s\S]*?\n\}/);
  const conversation = html.match(/function openCompanionStory\(id\)\{[\s\S]*?\n\}/);
  assert.ok(archive && archive[0].includes('markCompanionEpisodeRead(ep)'));
  assert.ok(conversation && conversation[0].includes('markCompanionEpisodeRead(ep)'));
  assert.ok(archive[0].includes('rollbackCompanionEpisodeRead(readSnapshot)'));
  assert.ok(conversation[0].includes('rollbackCompanionEpisodeRead(readSnapshot)'));
});
