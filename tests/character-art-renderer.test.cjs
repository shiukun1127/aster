const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function sourceSection(startMarker, endMarker) {
  const start = html.indexOf(startMarker);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  const end = html.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(end, -1, `missing end marker: ${endMarker}`);
  return html.slice(start, end);
}

test('character artwork registry contains only local relative asset paths', () => {
  const match = html.match(/const CHARACTER_ART_ASSETS=Object\\.freeze\\((\\{[^;]+\\})\\);/);
  assert.ok(match, 'frozen CHARACTER_ART_ASSETS registry must exist');

  const entries = [...match[1].matchAll(/([a-z][a-z0-9_-]*):'([^']+)'/g)];
  assert.ok(entries.length > 0, 'registry must contain at least one committed asset');

  for (const [, characterId, assetPath] of entries) {
    assert.match(characterId, /^[a-z][a-z0-9_-]*$/);
    assert.match(assetPath, /^\\.\\/assets\\/[a-z0-9_./-]+$/);
    assert.doesNotMatch(assetPath, /^https?:/i);
    assert.doesNotMatch(assetPath, /user-attachments/i);
  }

  assert.ok(entries.some(([, id]) => id === 'lilia'), 'existing Lilia local asset must remain registered');
});

test('shared resolver has safe missing-character and missing-asset fallbacks', () => {
  const resolver = sourceSection('function characterArt(', 'function renderHomeParty(');

  assert.match(resolver, /if\\(!ch\\)return ''/);
  assert.match(resolver, /if\\(!src\\)return portraitSvg\\(ch\\)/);
  assert.match(resolver, /onerror=/);
  assert.match(resolver, /portraitSvg\\(PARTY\\.find/);
  assert.match(resolver, /alt=/);
  assert.match(resolver, /decoding="async"/);
  assert.match(resolver, /loading=/);
});

test('party cards and profiles use the shared character artwork resolver', () => {
  const party = sourceSection('function renderParty(', 'function chooseCompanion(');
  const profile = sourceSection('function openCompanionProfile(', 'function openCompanionStory(');

  assert.match(party, /characterArt\\(ch,'card'\\)/);
  assert.doesNotMatch(party, /portraitSvg\\(ch\\)/);

  assert.match(profile, /characterArt\\(ch,'profile'\\)/);
  assert.doesNotMatch(profile, /portraitSvg\\(ch\\)/);
});

test('story archive and home party views use the shared resolver', () => {
  const archive = sourceSection('function renderStoryArchive(', 'function openArchiveEpisode(');
  const home = sourceSection('function renderHomeParty(', 'function homeDialogueLines(');

  assert.match(archive, /characterArt\\(ch,'card'\\)/);
  assert.doesNotMatch(archive, /portraitSvg\\(ch\\)/);

  assert.match(home, /characterArt\\(ch/);
  assert.doesNotMatch(home, /portraitSvg\\(ch\\)/);
});
