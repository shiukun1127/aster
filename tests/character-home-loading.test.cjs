const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function sourceSection(startMarker, endMarker) {
  const start = html.indexOf(startMarker);
  assert.notEqual(start, -1, 'missing source marker: ' + startMarker);
  const end = html.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(end, -1, 'missing end marker: ' + endMarker);
  return html.slice(start, end);
}

test('home hero keeps its full presentation while compact roster uses card presentation', () => {
  const home = sourceSection('function renderHomeParty(', 'function homeDialogueLines(');
  const miniStart = home.indexOf("let mini=document.getElementById('homePartyMini')");
  assert.notEqual(miniStart, -1, 'compact home roster marker must exist');
  const speakerStart = home.indexOf("let speaker=document.getElementById('homeSpeaker')", miniStart);
  assert.notEqual(speakerStart, -1, 'compact roster section must end before speaker rendering');

  const hero = home.slice(0, miniStart);
  const mini = home.slice(miniStart, speakerStart);

  assert.match(hero, /let slots=\[others\[0\]\|\|null,lead,others\[1\]\|\|null\]/);
  assert.match(hero, /characterArt\(ch\)/, 'hero artwork keeps the default full/eager presentation');
  assert.match(mini, /characterArt\(ch,'card'\)/, 'compact roster must explicitly request lazy card presentation');
  assert.doesNotMatch(mini, /characterArt\(ch\)(?!,'card')/, 'compact roster must not fall back to eager default');
});

test('card presentation remains lazy through the shared artwork resolver', () => {
  const resolver = sourceSection('function characterArt(', 'function renderHomeParty(');
  assert.match(resolver, /const loading=kind==='full'\?'eager':'lazy'/);
  assert.match(resolver, /loading=\"'\+loading\+'\"/);
  assert.match(resolver, /decoding=\"async\"/);
  assert.match(resolver, /onerror=/);
});
