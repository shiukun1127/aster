'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

test('home companion dialogue rotates partner and three beats on latest main', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const start = html.indexOf('function homeDialogueLines(ch){');
  const end = html.indexOf('function homePartyTalk(){', start);
  assert.notEqual(start, -1);
  assert.ok(end > start);
  const helper = html.slice(start, end);
  const context = {
    db: { homeDialogueIndex: 0, goal: 180 },
    PARTY: [
      { id: 'lilia', name: 'リリア' },
      { id: 'kael', name: 'カイル' },
      { id: 'nagi', name: 'ナギ' },
      { id: 'theo', name: 'テオ' }
    ],
    partyMembers: () => ['lilia', 'kael', 'nagi', 'theo'],
    mins: () => 0,
    iso: () => '2026-12-13'
  };
  vm.runInNewContext(helper + '; globalThis.homeDialogueLines = homeDialogueLines', context);
  const kael = context.homeDialogueLines(context.PARTY[0]);
  context.db.homeDialogueIndex = 3;
  const nagi = context.homeDialogueLines(context.PARTY[0]);
  context.db.homeDialogueIndex = 6;
  const theo = context.homeDialogueLines(context.PARTY[0]);
  assert.equal(kael.length, 3);
  assert.equal(nagi.length, 3);
  assert.equal(theo.length, 3);
  assert.match(kael[0], /カイル/);
  assert.match(nagi[0], /ナギ/);
  assert.match(theo[0], /テオ/);
  assert.notEqual(kael[0], kael[1]);
  assert.notEqual(kael[1], kael[2]);
});

test('home companion dialogue retains goal-based fallback when no supported pair exists', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const start = html.indexOf('function homeDialogueLines(ch){');
  const end = html.indexOf('function homePartyTalk(){', start);
  const context = {
    db: { homeDialogueIndex: 0, goal: 180 },
    PARTY: [{ id: 'serena', name: 'セレナ' }, { id: 'akari', name: 'アカリ' }],
    partyMembers: () => ['serena', 'akari'],
    mins: () => 180,
    iso: () => '2026-12-13'
  };
  vm.runInNewContext(html.slice(start, end) + '; globalThis.homeDialogueLines = homeDialogueLines', context);
  const lines = context.homeDialogueLines(context.PARTY[0]);
  assert.equal(lines.length, 3);
  assert.match(lines[0], /目標達成/);
});
