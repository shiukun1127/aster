const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveSceneAssets } = require('../js/story-asset-resolver.js');

const companionIds = ['lilia', 'kael'];
const manifest = {
  schemaVersion: 1,
  characters: {
    lilia: {
      expressions: {
        neutral: { src: 'characters/lilia/neutral.png', status: 'ready' },
        happy: { src: 'characters/lilia/happy.png', status: 'ready' },
        planned: { src: 'characters/lilia/planned.png', status: 'planned' }
      }
    },
    kael: { expressions: {} }
  },
  backgrounds: {
    tower: { src: 'backgrounds/tower.png', status: 'ready' },
    planned: { src: 'backgrounds/planned.png', status: 'planned' }
  }
};

test('resolves a ready requested expression and background', () => {
  const result = resolveSceneAssets(
    { speakerId: 'lilia', expressionId: 'happy', backgroundId: 'tower' },
    manifest,
    companionIds
  );
  assert.equal(result.speakerId, 'lilia');
  assert.deepEqual(result.portrait, {
    status: 'ready', src: 'characters/lilia/happy.png',
    expressionId: 'happy', usedFallback: false, reason: null
  });
  assert.equal(result.background.src, 'backgrounds/tower.png');
  assert.equal(result.background.usedFallback, false);
});

test('unknown or planned expression falls back to ready neutral portrait', () => {
  for (const expressionId of ['missing', 'planned']) {
    const result = resolveSceneAssets({ speakerId: 'lilia', expressionId }, manifest, companionIds);
    assert.equal(result.portrait.status, 'ready');
    assert.equal(result.portrait.expressionId, 'neutral');
    assert.equal(result.portrait.usedFallback, true);
  }
});

test('unknown speaker uses generic treatment without exposing arbitrary manifest keys', () => {
  const result = resolveSceneAssets(
    { speakerId: 'attacker-controlled-id', expressionId: 'happy' },
    manifest,
    companionIds
  );
  assert.equal(result.speakerId, null);
  assert.equal(result.portrait.status, 'generic');
  assert.equal(result.portrait.reason, 'unknown-speaker');
});

test('speaker without a ready neutral portrait uses generic treatment', () => {
  const result = resolveSceneAssets({ speakerId: 'kael' }, manifest, companionIds);
  assert.equal(result.portrait.status, 'generic');
  assert.equal(result.portrait.reason, 'no-ready-portrait');
});

test('missing or planned background keeps the current background', () => {
  for (const backgroundId of ['missing', 'planned']) {
    const result = resolveSceneAssets({ speakerId: 'lilia', backgroundId }, manifest, companionIds);
    assert.equal(result.background.status, 'keep-current');
    assert.equal(result.background.src, null);
    assert.equal(result.background.usedFallback, true);
  }
});

test('failed image paths use the same fallback without retrying or mutating manifest', () => {
  const before = structuredClone(manifest);
  const result = resolveSceneAssets(
    { speakerId: 'lilia', expressionId: 'happy', backgroundId: 'tower' },
    manifest,
    companionIds,
    { failedPaths: ['characters/lilia/happy.png', 'characters/lilia/neutral.png', 'backgrounds/tower.png'] }
  );
  assert.equal(result.portrait.status, 'generic');
  assert.equal(result.portrait.reason, 'no-ready-portrait');
  assert.equal(result.background.status, 'keep-current');
  assert.deepEqual(manifest, before);
});

test('missing expression defaults to neutral and all inputs remain immutable', () => {
  const scene = { speakerId: 'lilia', expressionId: null, backgroundId: null };
  const before = structuredClone(scene);
  const result = resolveSceneAssets(scene, manifest, new Set(companionIds));
  assert.equal(result.portrait.expressionId, 'neutral');
  assert.equal(result.portrait.reason, 'default-neutral');
  assert.deepEqual(scene, before);
});
