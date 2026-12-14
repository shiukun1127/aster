const test = require('node:test');
const assert = require('node:assert/strict');
const scenes = require('../js/story-scenes.js');

test('legacy episode records are adapted to one scene without mutating source data', () => {
  const source = {
    id: 'lilia-1',
    title: '星図の空白',
    eyebrow: 'LILIA — EPISODE 01',
    unlock: 0,
    text: '既存の本文',
    presentation: { speakerId: 'lilia', expressionId: 'curious', backgroundId: 'tower' }
  };
  const before = structuredClone(source);
  const result = scenes.normalizeEpisode(source);
  assert.equal(result.id, 'lilia-1');
  assert.equal(result.scenes.length, 1);
  assert.equal(result.scenes[0].id, 'lilia-1:scene:1');
  assert.equal(result.scenes[0].speakerId, 'lilia');
  assert.equal(result.scenes[0].expressionId, 'curious');
  assert.equal(result.scenes[0].backgroundId, 'tower');
  assert.equal(result.scenes[0].text, '既存の本文');
  assert.equal(result.usedLegacyFallback, false);
  assert.deepEqual(source, before);
});

test('scene-based records retain stable scene and presentation identifiers', () => {
  const result = scenes.normalizeEpisode({
    id: 'event-01',
    title: '星降る夜',
    text: 'legacy fallback',
    scenes: [
      { id: 'event-01-01', speakerId: 'lilia', expressionId: 'smile', backgroundId: 'camp', text: 'こんばんは。' },
      { id: 'event-01-02', speakerId: 'kael', text: '星がよく見えるな。' }
    ]
  });
  assert.equal(result.scenes.length, 2);
  assert.equal(result.scenes[0].speakerId, 'lilia');
  assert.equal(result.scenes[1].speakerId, 'kael');
  assert.equal(result.scenes[1].expressionId, null);
  assert.equal(result.usedLegacyFallback, false);
});

test('malformed optional scenes fall back to the unchanged legacy text', () => {
  const result = scenes.normalizeEpisode({
    id: 'legacy-episode',
    title: '旧形式',
    text: 'この本文は残す',
    scenes: [{ id: 'duplicate', text: 'one' }, { id: 'duplicate', text: 'two' }]
  });
  assert.equal(result.usedLegacyFallback, true);
  assert.equal(result.scenes.length, 1);
  assert.equal(result.scenes[0].text, 'この本文は残す');
});

test('invalid scenes without a legacy text fallback are rejected', () => {
  assert.throws(() => scenes.normalizeEpisode({
    id: 'broken',
    title: '破損データ',
    scenes: [{ id: 'scene-1', text: 123 }]
  }), /needs string text/);
});

test('episode identity and title are required and never inferred from mutable display text', () => {
  assert.throws(() => scenes.normalizeEpisode({ title: 'IDなし', text: 'body' }), /stable id/);
  assert.throws(() => scenes.normalizeEpisode({ id: 'episode-1', title: ' ', text: 'body' }), /title/);
});

test('scene lookup rejects invalid indexes instead of silently selecting another scene', () => {
  const episode = scenes.normalizeEpisode({
    id: 'two-scenes',
    title: '二場面',
    scenes: [{ id: 's1', text: 'one' }, { id: 's2', text: 'two' }]
  });
  assert.equal(scenes.getScene(episode, 0).id, 's1');
  assert.equal(scenes.getScene(episode, 1).id, 's2');
  assert.equal(scenes.getScene(episode, -1), null);
  assert.equal(scenes.getScene(episode, 2), null);
  assert.equal(scenes.getScene(episode, 0.5), null);
});

test('scene progress is bounded and always reports a valid one-based position', () => {
  const episode = scenes.normalizeEpisode({
    id: 'progress',
    title: '進行',
    scenes: [{ id: 's1', text: 'one' }, { id: 's2', text: 'two' }, { id: 's3', text: 'three' }]
  });
  assert.deepEqual(scenes.getProgress(episode, 0), { current: 1, total: 3, percent: 33 });
  assert.deepEqual(scenes.getProgress(episode, 1), { current: 2, total: 3, percent: 67 });
  assert.deepEqual(scenes.getProgress(episode, 99), { current: 3, total: 3, percent: 100 });
});

test('all 36 existing companion episodes adapt to one scene without changing IDs or unlocks', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  const start = source.indexOf('const COMPANION_EPISODES=');
  const end = source.indexOf('function initializeCompanionProgress', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const episodes = require('node:vm').runInNewContext(source.slice(start, end) + '; COMPANION_EPISODES');
  assert.equal(Object.keys(episodes).length, 12);
  let count = 0;
  for (const [companionId, entries] of Object.entries(episodes)) {
    assert.equal(entries.length, 3, companionId);
    for (const entry of entries) {
      const normalized = scenes.normalizeEpisode(entry);
      assert.equal(normalized.id, entry.id);
      assert.equal(normalized.unlock, entry.unlock);
      assert.equal(normalized.scenes.length, 1);
      assert.equal(normalized.scenes[0].text, entry.text);
      count += 1;
    }
  }
  assert.equal(count, 36);
});

test('raw episodes are normalized before progress is calculated', () => {
  const raw = {
    id: 'raw-progress',
    title: '未検証の場面',
    text: '旧本文を表示する',
    scenes: [{ id: 'duplicate', text: 'one' }, { id: 'duplicate', text: 'two' }]
  };
  assert.deepEqual(scenes.getProgress(raw, 0), { current: 1, total: 1, percent: 100 });
  assert.equal(scenes.getScene(raw, 0).text, '旧本文を表示する');
});

test('scene-only episodes retain a readable legacy text fallback with real line breaks', () => {
  const result = scenes.normalizeEpisode({
    id: 'scene-only',
    title: '本文なし',
    scenes: [{ id: 's1', text: '第一場面' }, { id: 's2', text: '第二場面' }]
  });
  assert.equal(result.text, '第一場面\n\n第二場面');
});
