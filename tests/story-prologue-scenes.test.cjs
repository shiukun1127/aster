'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const storyScenes = require('../js/story-scenes.js');
const prologue = require('../js/prologue-scenes.js');

test('prologue keeps the stable episode contract and complete legacy fallback', () => {
  assert.equal(prologue.id, 'prologue');
  assert.equal(prologue.title, '第一章 はじまりの村');
  assert.equal(prologue.unlock, 0);
  assert.equal(prologue.eyebrow, 'PROLOGUE');
  assert.equal(typeof prologue.text, 'string');
  assert.ok(prologue.text.length > 1000);
  assert.ok(prologue.text.includes('星の少ない夜、地図にも載らない小さな村'));
  assert.ok(prologue.text.includes('一羽のフクロウが、古い地図筒をくわえて降りてくる'));
  assert.ok(prologue.text.includes('星の少ない夜に始まった旅は、まだ名前のない景色へと続いていく。'));
});

test('prologue library dialogue is a short, ordered, linear scene sequence', () => {
  const episode = storyScenes.normalizeEpisode(prologue);
  assert.equal(episode.scenes.length, 3);
  assert.deepEqual(
    episode.scenes.map(scene => scene.id),
    [
      'prologue-library-lilia-01',
      'prologue-library-kael-01',
      'prologue-library-mira-01'
    ]
  );
  assert.deepEqual(
    episode.scenes.map(scene => scene.speakerId),
    ['lilia', 'kael', 'mira']
  );
  assert.ok(episode.scenes.every(scene => scene.text.trim().length > 0));
  assert.equal(storyScenes.getScene(episode, 0).speakerId, 'lilia');
  assert.equal(storyScenes.getScene(episode, 1).speakerId, 'kael');
  assert.equal(storyScenes.getScene(episode, 2).speakerId, 'mira');
  assert.equal(storyScenes.getScene(episode, 3), null);
});

test('scene data is immutable and does not invent presentation assets', () => {
  assert.ok(Object.isFrozen(prologue));
  assert.ok(Object.isFrozen(prologue.scenes));
  assert.ok(prologue.scenes.every(Object.isFrozen));
  assert.ok(prologue.scenes.every(scene =>
    !Object.hasOwn(scene, 'backgroundId') &&
    !Object.hasOwn(scene, 'expressionId')
  ));
});
