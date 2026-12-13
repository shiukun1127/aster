'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const progress = require('../js/companion-progress.js');

function harness(options = {}) {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const start = html.indexOf('function initializeCompanionProgress(){');
  const end = html.indexOf('function openCompanionProfile(id)', start);
  assert.notEqual(start, -1);
  assert.ok(end > start);
  const nodes = {
    storyCompleteButton: { style: { display: 'none' } },
    storyEyebrow: { textContent: '' },
    storyTitle: { textContent: '' },
    storyText: { textContent: '' },
    storyModal: { classList: { add() {}, remove() {} } },
    storyArchive: { innerHTML: '' }
  };
  const context = {
    ASTERCompanionProgress: progress,
    db: options.db || { companionProgress: { version: 1, episodes: {} } },
    activeCompanionEpisodeId: null,
    PARTY: [{ id: 'lilia', name: 'リリア', job: '魔法使い', role: 'Mage', unlock: 0 }],
    COMPANION_EPISODES: { lilia: [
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
  vm.runInNewContext(html.slice(start, end) + ';globalThis.__testApi={initializeCompanionProgress,setActiveCompanionEpisode,completeActiveCompanionEpisode,renderStoryArchive,openArchiveEpisode}', context);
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
  assert.equal(nodes.storyCompleteButton.style.display, 'block');
  assert.equal(nodes.storyTitle.textContent, '星の地図');
  api.completeActiveCompanionEpisode();
  status = progress.getStatus(context.db.companionProgress, 'lilia-1', true);
  assert.equal(status.completed, true);
  assert.equal(context.closed, true);
  assert.match(nodes.storyArchive.innerHTML, /✓ 読了/);
});

test('failed open save restores progress and does not activate the reader', () => {
  const { api, context, nodes } = harness({ save: () => false });
  api.openArchiveEpisode('lilia', 0);
  assert.equal(progress.getStatus(context.db.companionProgress, 'lilia-1', true).opened, false);
  assert.equal(context.activeCompanionEpisodeId, null);
  assert.equal(nodes.storyCompleteButton.style.display, 'none');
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
