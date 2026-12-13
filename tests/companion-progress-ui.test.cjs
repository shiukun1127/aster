'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const progress = require('../js/companion-progress.js');
const scenes = require('../js/story-scenes.js');

function harness(options = {}) {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const start = html.indexOf('function initializeCompanionProgress(){');
  const end = html.indexOf('function openCompanionProfile(id)', start);
  assert.notEqual(start, -1);
  assert.ok(end > start);
  const nodes = {
    storyAdvanceButton: { style: { display: 'none' }, textContent: '' },
    storySceneProgress: { style: { display: 'none' }, textContent: '' },
    storyEyebrow: { textContent: '' },
    storyTitle: { textContent: '' },
    storyText: { textContent: '' },
    storyModal: { classList: { add() {}, remove() {} } },
    storyArchive: { innerHTML: '' }
  };
  const context = {
    ASTERCompanionProgress: progress,
    ASTERStoryScenes: scenes,
    db: options.db || { companionProgress: { version: 1, episodes: {} } },
    activeCompanionEpisodeId: null,
    activeCompanionEpisode: null,
    activeCompanionSceneIndex: 0,
    PARTY: [{ id: 'lilia', name: 'リリア', job: '魔法使い', role: 'Mage', unlock: 0 }],
    COMPANION_EPISODES: options.episodes || { lilia: [
      { id: 'lilia-1', eyebrow: 'EP 01', title: '星の地図', text: '本文1', unlock: 0 },
      { id: 'lilia-2', eyebrow: 'EP 02', title: '夜の灯り', text: '本文2', unlock: 10 }
    ] },
    document: { getElementById: id => nodes[id] || null },
    total: () => 100,
    save: () => options.save ? options.save() : true,
    toast: message => { context.lastToast = message; },
    closeStory: () => { context.closed = true; },
    characterArt: () => '<span>art</span>',
    portraitSvg: () => '<span>portrait</span>',
    esc: value => String(value),
    fmt: value => String(value)
  };
  vm.runInNewContext(html.slice(start, end) + ';globalThis.__testApi={initializeCompanionProgress,setActiveCompanionEpisode,completeActiveCompanionEpisode,advanceCompanionScene,renderStoryArchive,openArchiveEpisode}', context);
  const closeStart = html.indexOf('function closeStory(e){');
  const closeEnd = html.indexOf('const TUTORIAL_STEPS', closeStart);
  assert.ok(closeEnd > closeStart);
  vm.runInNewContext(html.slice(closeStart, closeEnd), context);
  return { context, nodes, api: context.__testApi };
}

test('legacy archive read flags migrate to opened-only state', () => {
  const { api, context } = harness({ db: { storyRead: { 'lilia-1': true }, companionProgress: { version: 1, episodes: {} } } });
  api.initializeCompanionProgress();
  const status = progress.getStatus(context.db.companionProgress, 'lilia-1', true);
  assert.equal(status.opened, true);
  assert.equal(status.completed, false);
  assert.equal(status.canReplay, false);
});

test('opening an episode records opened state but requires explicit completion', () => {
  const { api, context, nodes } = harness();
  api.openArchiveEpisode('lilia', 0);
  let status = progress.getStatus(context.db.companionProgress, 'lilia-1', true);
  assert.equal(status.opened, true);
  assert.equal(status.completed, false);
  assert.equal(nodes.storyAdvanceButton.style.display, 'block');
  assert.equal(nodes.storyAdvanceButton.textContent, '読み終えた！');
  assert.equal(nodes.storySceneProgress.textContent, 'SCENE 1 / 1');
  assert.equal(nodes.storyTitle.textContent, '星の地図');
  api.completeActiveCompanionEpisode();
  status = progress.getStatus(context.db.companionProgress, 'lilia-1', true);
  assert.equal(status.completed, true);
  assert.equal(context.activeCompanionEpisodeId, null);
  assert.equal(nodes.storyAdvanceButton.style.display, 'none');
  assert.match(nodes.storyArchive.innerHTML, /✓ 読了/);
});

test('failed open save restores progress and does not activate the reader', () => {
  const { api, context, nodes } = harness({ save: () => false });
  api.openArchiveEpisode('lilia', 0);
  assert.equal(progress.getStatus(context.db.companionProgress, 'lilia-1', true).opened, false);
  assert.equal(context.activeCompanionEpisodeId, null);
  assert.equal(nodes.storyAdvanceButton.style.display, 'none');
});

test('failed completion save keeps the episode opened but not completed', () => {
  let calls = 0;
  const { api, context } = harness({ save: () => ++calls === 1 });
  api.openArchiveEpisode('lilia', 0);
  api.completeActiveCompanionEpisode();
  const status = progress.getStatus(context.db.companionProgress, 'lilia-1', true);
  assert.equal(status.opened, true);
  assert.equal(status.completed, false);
  assert.equal(context.activeCompanionEpisodeId, 'lilia-1');
});

test('multi-scene episodes advance in order and complete only on the final scene', () => {
  const { api, context, nodes } = harness({ episodes: { lilia: [
    { id: 'lilia-multi', eyebrow: 'EP MULTI', title: '二つの場面', text: '旧本文', unlock: 0,
      scenes: [{ id: 'first', text: '第一場面' }, { id: 'second', text: '第二場面' }] }
  ] } });
  api.openArchiveEpisode('lilia', 0);
  assert.equal(nodes.storyText.textContent, '第一場面');
  assert.equal(nodes.storySceneProgress.textContent, 'SCENE 1 / 2');
  assert.equal(nodes.storyAdvanceButton.textContent, '次の場面へ →');
  api.advanceCompanionScene();
  assert.equal(nodes.storyText.textContent, '第二場面');
  assert.equal(nodes.storySceneProgress.textContent, 'SCENE 2 / 2');
  assert.equal(nodes.storyAdvanceButton.textContent, '読み終えた！');
  assert.equal(progress.getStatus(context.db.companionProgress, 'lilia-multi', true).completed, false);
  api.advanceCompanionScene();
  assert.equal(progress.getStatus(context.db.companionProgress, 'lilia-multi', true).completed, true);
});

test('closing early keeps an episode opened and allows it to be resumed', () => {
  const { api, context, nodes } = harness();
  api.openArchiveEpisode('lilia', 0);
  context.closeStory();
  let status = progress.getStatus(context.db.companionProgress, 'lilia-1', true);
  assert.equal(status.opened, true);
  assert.equal(status.completed, false);
  assert.equal(context.activeCompanionEpisodeId, null);
  assert.equal(nodes.storyAdvanceButton.style.display, 'none');
  api.openArchiveEpisode('lilia', 0);
  assert.equal(nodes.storyText.textContent, '本文1');
  assert.equal(progress.getStatus(context.db.companionProgress, 'lilia-1', true).completed, false);
});
