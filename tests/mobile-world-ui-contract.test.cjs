'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function has(pattern, message) {
  assert.match(html, pattern, message);
}

test('portrait home shortcuts route to existing ASTER destinations', () => {
  has(/class="home-mobile-actions"/, 'mobile shortcut group exists');
  has(/onclick="go\('party'\)"/, 'companion shortcut routes to party');
  has(/onclick="startCampfireScene\(\)"/, 'story shortcut opens the playable scene');
  has(/onclick="go\('record'\)"/, 'study shortcut routes to the record page');
});

test('home does not render the global navigation over its own illustrated navigation', () => {
  has(/body:has\(#home\.active\) \.aster-image-nav\{display:none!important\}/,
    'global navigation is hidden while the dedicated home navigation is active');
  has(/<nav class="aster-v4-bottom" aria-label="メインメニュー">/,
    'home keeps its own illustrated navigation');
  has(/<nav class="nav aster-image-nav" aria-label="メインナビゲーション">/,
    'other pages keep the global navigation');
});

test('global navigation keeps all six primary mobile destinations', () => {
  for (const page of ['home', 'party', 'record', 'quest', 'map', 'shop']) {
    has(new RegExp('data-page="' + page + '"'), page + ' navigation entry exists');
  }
});

test('mobile companion roster and profile use responsive surfaces', () => {
  has(/\.party-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/,
    'companion cards use a two-column mobile grid');
  has(/\.profile-sheet\{width:100%;max-height:94dvh/,
    'profile sheet fits the mobile viewport');
  has(/env\(safe-area-inset-bottom\)/,
    'mobile surfaces respect the bottom safe area');
});

test('talking to a companion opens the illustrated conversation sheet', () => {
  has(/id="companionDialogueModal"/, 'conversation dialog exists');
  has(/function showCompanionDialogue\(ch,line,bond\)/, 'conversation presenter exists');
  has(/function talkCompanion\(id\)[\s\S]*?showCompanionDialogue\(ch,line,bond\)/,
    'existing companion dialogue is presented in the conversation UI');
  has(/id="companionDialoguePortrait"/, 'conversation includes the character portrait');
  has(/id="companionDialogueBond"/, 'conversation includes bond level');
});

test('conversation and story sheets can be dismissed accessibly', () => {
  has(/function closeCompanionDialogue\(event\)/, 'conversation close handler exists');
  has(/event\.key==='Escape'.*closeCompanionDialogue\(\)/, 'conversation supports Escape dismissal');
  has(/aria-modal="true" aria-labelledby="companionDialogueName"/,
    'conversation declares modal semantics');
  has(/aria-modal="true" aria-labelledby="campfireTitle"/,
    'campfire story declares modal semantics');
});

test('quest, study, and story surfaces have compact-screen rules', () => {
  has(/#quest>\.section h2/, 'quest heading has a mobile treatment');
  has(/\.timer-controls\{display:grid;grid-template-columns:1fr 1fr;/, 'timer actions reflow for mobile');
  has(/\.story-book\{width:100%;max-height:91dvh/,
    'story book becomes a mobile bottom sheet');
  has(/\.campfire-card\{width:100%;max-height:92dvh/,
    'playable campfire scene becomes a mobile bottom sheet');
});

test('reduced-motion preferences are respected', () => {
  has(/@media\(prefers-reduced-motion:reduce\)/,
    'reduced-motion media query exists');
});

test('mobile companion portraits preserve the complete character composition', () => {
  has(/\.party-portrait \.character-art-image,[\s\S]*?\.profile-portrait \.character-art-image\{[\s\S]*?object-fit:contain/,
    'party and profile character artwork use contain instead of cropping the full-body image');
  has(/\.profile-portrait \.character-art-image\{[\s\S]*?max-width:280px/,
    'profile portrait remains bounded within the sheet');
  has(/@media\(max-width:380px\)[\s\S]*?\.party-portrait \.character-art-image\{[\s\S]*?padding:6px 4px 0/,
    'narrow iPhone layouts retain portrait breathing room');
});
