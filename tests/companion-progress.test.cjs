const test = require('node:test');
const assert = require('node:assert/strict');
const progress = require('../js/companion-progress.js');

test('opening an episode records opened state but never completion', () => {
  const before = { version: 1, episodes: {} };
  const next = progress.markOpened(before, 'kael-3', '2026-12-13T10:00:00.000Z');
  assert.deepEqual(before, { version: 1, episodes: {} });
  assert.deepEqual(progress.getStatus(next, 'kael-3', true), {
    unlocked: true, opened: true, completed: false, canOpen: true, canReplay: false,
    openedAt: '2026-12-13T10:00:00.000Z', completedAt: null, lastOpenedAt: '2026-12-13T10:00:00.000Z'
  });
});

test('completion is a separate, idempotent transition', () => {
  const opened = progress.markOpened({}, 'lilia-3', '2026-12-13T10:00:00.000Z');
  const completed = progress.markCompleted(opened, 'lilia-3', '2026-12-13T10:12:00.000Z');
  const completedAgain = progress.markCompleted(completed, 'lilia-3', '2026-12-13T11:00:00.000Z');
  assert.equal(completedAgain.episodes['lilia-3'].openedAt, '2026-12-13T10:00:00.000Z');
  assert.equal(completedAgain.episodes['lilia-3'].completedAt, '2026-12-13T10:12:00.000Z');
  assert.equal(progress.getStatus(completedAgain, 'lilia-3', true).canReplay, true);
});

test('legacy storyRead IDs migrate to opened only, never completed', () => {
  const migrated = progress.normalizeProgress({}, ['kael-1', 'lilia-2']);
  assert.equal(progress.getStatus(migrated, 'kael-1', true).opened, false);
  assert.equal(progress.getStatus(migrated, 'kael-1', true).completed, false);
  assert.equal(progress.getStatus(migrated, 'kael-1', true).canReplay, false);
  assert.ok(Object.hasOwn(migrated.episodes, 'kael-1'));
});

test('legacy object-shaped read state is accepted without granting completion', () => {
  const migrated = progress.normalizeProgress(null, { 'nagi-1': true, 'nagi-2': false });
  assert.equal(progress.getStatus(migrated, 'nagi-1', true).completed, false);
  assert.equal(Object.hasOwn(migrated.episodes, 'nagi-2'), false);
});

test('locked episodes cannot be opened or replayed through status checks', () => {
  const completed = progress.markCompleted({}, 'theo-2', '2026-12-13T10:00:00.000Z');
  const status = progress.getStatus(completed, 'theo-2', false);
  assert.equal(status.opened, true);
  assert.equal(status.completed, true);
  assert.equal(status.canOpen, false);
  assert.equal(status.canReplay, false);
});

test('invalid timestamps and reserved IDs are rejected on writes', () => {
  assert.throws(() => progress.markOpened({}, 'id', 'not-a-date'), /timestamp/);
  assert.throws(() => progress.markCompleted({}, '__proto__', '2026-12-13T10:00:00.000Z'), /Reserved/);
});

test('normalization ignores malformed records and preserves independent episodes', () => {
  const normalized = progress.normalizeProgress({
    episodes: {
      'valid-1': { openedAt: '2026-12-13T10:00:00.000Z' },
      'broken': { completedAt: 'yesterday' },
      'bad-shape': 'nope'
    }
  });
  assert.equal(progress.getStatus(normalized, 'valid-1', true).opened, true);
  assert.equal(progress.getStatus(normalized, 'valid-1', true).completed, false);
  assert.equal(Object.hasOwn(normalized.episodes, 'broken'), false);
  assert.equal(Object.hasOwn(normalized.episodes, 'bad-shape'), false);
});
