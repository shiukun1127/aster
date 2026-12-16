const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function sourceLine(name) {
  const start = html.indexOf('function ' + name + '(');
  assert.notEqual(start, -1, name + ' must exist in app source');
  const next = html.indexOf('\nfunction ', start + 1);
  return html.slice(start, next === -1 ? undefined : next);
}

test('story read progress rolls back and reader opens only after a successful save', () => {
  const line = sourceLine('openStory');
  assert.match(line, /if\(!save\(\)\)\{if\(previousRead===undefined\)delete db\.storyRead;else db\.storyRead=previousRead;return\}/);
  assert.ok(line.indexOf('if(!save())') < line.indexOf('showStoryReader()'));
});

test('archive episode read progress rolls back and reader opens only after a successful save', () => {
  const line = sourceLine('openArchiveEpisode');
  assert.match(line, /if\(readSnapshot\.changed&&!save\(\)\)\{rollbackCompanionEpisodeRead\(readSnapshot\);return\}/);
  assert.ok(line.indexOf('rollbackCompanionEpisodeRead(readSnapshot);return') < line.indexOf('showStoryReader()'));
});

test('companion episode cursor and read progress roll back before the reader opens after a failed save', () => {
  const line = sourceLine('openCompanionStory');
  assert.match(line, /if\(!save\(\)\)\{if\(previousIndex===undefined\)delete db\.companionEpisodeIndex;else db\.companionEpisodeIndex=previousIndex;rollbackCompanionEpisodeRead\(readSnapshot\);return\}/);
  assert.ok(line.indexOf('if(!save())') < line.indexOf('showStoryReader()'));
});

test('companion dialogue counters and bond scenes roll back after a failed save', () => {
  const line = sourceLine('talkCompanion');
  assert.match(line, /if\(!save\(\)\)\{if\(next\)\{/);
  assert.ok(line.indexOf('if(!save())') < line.indexOf("toast(ch.name"));
  assert.match(line, /db\.companionBondScenes=previousScenes/);
  assert.match(line, /db\.companionTalks=previousTalks/);
});

test('home dialogue index rolls back and UI updates only after a successful save', () => {
  const line = sourceLine('homePartyTalk');
  assert.match(line, /if\(!save\(\)\)\{if\(previousIndex===undefined\)delete db\.homeDialogueIndex;else db\.homeDialogueIndex=previousIndex;return\}/);
  assert.ok(line.indexOf('if(!save())') < line.indexOf("getElementById('homeSpeaker')"));
});

test('no generated event-handler attribute interpolates data into executable JavaScript', () => {
  const eventAttributes = [...html.matchAll(/\bon[a-z]+\s*=\s*(['"])([\s\S]*?)\1/g)].map(match => match[2]);
  assert.deepEqual(eventAttributes.filter(value => value.includes('+')), []);
  assert.match(html, /data-action="editRecord" data-id="'\+esc\(r\.id\)\+'"/);
  assert.match(html, /data-action="toggleCurriculumUnit"/);
  assert.match(html, /data-action="toggleStudyTask"/);
  assert.match(html, /document\.addEventListener\('click',event=>/);
});
