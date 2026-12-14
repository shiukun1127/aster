'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function loadRenderParty() {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const start = html.indexOf('function renderParty(){');
  const end = html.indexOf('function chooseCompanion(id)', start);
  assert.notEqual(start, -1);
  assert.ok(end > start);
  const nodes = {
    partyGrid: { innerHTML: '' },
    partyGreeting: { textContent: '' },
    partyRoster: { innerHTML: '' },
    companionSearch: { value: '' },
    companionFilter: { value: 'all' },
    companionRoleFilter: { value: '', options: [{ value: '' }], innerHTML: '' },
    companionResultCount: { textContent: '' }
  };
  const context = {
    document: { getElementById: id => nodes[id] || null },
    db: { favoriteCompanion: 'lilia', partyMembers: ['lilia'] },
    PARTY: [
      { id: 'lilia', name: 'リリア', role: 'Mage', job: '見習い魔法使い', desc: '星図を読む', cloth: '#fff', mark: '✦', unlock: 0 },
      { id: 'nagi', name: 'ナギ', role: 'Ranger', job: '森の案内人', desc: '風を読む', cloth: '#fff', mark: '✧', unlock: 30 },
      { id: 'kael', name: 'カイル', role: 'Knight', job: '守護騎士', desc: '仲間を守る', cloth: '#fff', mark: '◆', unlock: 60 }
    ],
    COMPANION_PROFILES: {
      lilia: { title: '星を探す', personality: '好奇心旺盛', likes: '星', secret: '秘密A' },
      nagi: { title: '森を歩く', personality: '自由', likes: '風', secret: '秘密B' },
      kael: { title: '道を守る', personality: '慎重', likes: '剣', secret: '秘密C' }
    },
    total: () => 30,
    partyMembers: () => ['lilia'],
    fmt: n => String(n),
    companionBond: () => ({ level: 1, minutes: 0, percent: 0 }),
    renderStoryArchive: () => {},
    portraitSvg: () => '<svg></svg>',
    characterArt: () => '<img alt="companion">',
    esc: value => String(value).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]))
  };
  vm.runInNewContext(html.slice(start, end) + '; globalThis.renderParty = renderParty', context);
  return { context, nodes };
}

test('companion encyclopedia search filters names and profile text without changing party state', () => {
  const { context, nodes } = loadRenderParty();
  nodes.companionSearch.value = '風';
  context.renderParty();
  assert.match(nodes.partyGrid.innerHTML, /ナギ/);
  assert.doesNotMatch(nodes.partyGrid.innerHTML, /カイル/);
  assert.equal(nodes.companionResultCount.textContent, '1 / 3 人');
  assert.deepEqual(Array.from(context.db.partyMembers), ['lilia']);
});

test('companion encyclopedia status filter supports locked and unlocked groups', () => {
  const { context, nodes } = loadRenderParty();
  nodes.companionFilter.value = 'locked';
  context.renderParty();
  assert.match(nodes.partyGrid.innerHTML, /カイル/);
  assert.doesNotMatch(nodes.partyGrid.innerHTML, /ナギ/);
  assert.equal(nodes.companionResultCount.textContent, '1 / 3 人');
});
