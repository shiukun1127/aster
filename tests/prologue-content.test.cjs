const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const chaptersMatch = html.match(/const STORY_CHAPTERS=\[([\s\S]*?)\n\];/);
assert.ok(chaptersMatch, 'story chapter registry must exist');

test('approved prologue replaces only the existing chapter body and keeps its contract', () => {
  const prologueStart = html.indexOf("{id:'prologue'");
  const forestStart = html.indexOf("},\n{id:'forest'", prologueStart);
  assert.ok(prologueStart >= 0 && forestStart > prologueStart, 'prologue must remain directly before the forest chapter');
  const record = html.slice(prologueStart, forestStart + 1);
  assert.ok(record.startsWith("{id:'prologue',icon:'🏡',name:'第一章 はじまりの村',unlock:0,requirement:'旅の始まり',eyebrow:'PROLOGUE',text:"));
  const textStart = record.indexOf('text:') + 'text:'.length;
  const textLiteral = record.slice(textStart, record.lastIndexOf('}')).trim();
  const body = JSON.parse(textLiteral);
  assert.match(body, /星色のローブをまとった魔法使い――リリア/);
  assert.match(body, /王立図書館の司書ミラ/);
  assert.match(body, /君が見つけたもの、仲間が教えてくれたこと/);
  assert.match(body, /星の少ない夜に始まった旅/);
});
test('story playback continues to render approved chapter text as text, not HTML', () => {
  const openStory = html.match(/function openStory\(id\)\{[^\n]*\}/);
  assert.ok(openStory, 'existing story playback entry point must remain');
  assert.match(openStory[0], /storyText'\)\.textContent=c\.text/);
  assert.doesNotMatch(openStory[0], /storyText'\)\.innerHTML/);
});

test('later chapter identifiers and unlock thresholds remain unchanged', () => {
  assert.match(chaptersMatch[1], /id:'forest',[^\n]*unlock:600/);
  assert.match(chaptersMatch[1], /id:'plains',[^\n]*unlock:1800/);
  assert.match(chaptersMatch[1], /id:'summit',[^\n]*unlock:3600/);
});
