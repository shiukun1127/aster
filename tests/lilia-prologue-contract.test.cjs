const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

test('Home exposes the approved Lilia portrait and a playable first-meeting entry point', () => {
  assert.match(html, /id="liliaPrologueOpen"[^>]+onclick="startLiliaPrologue\(\)"/);
  assert.match(html, /id="liliaPrologueModal"/);
  assert.match(html, /src="\.\/assets\/lilia\.webp" alt="リリア"/);
  assert.match(worker, /\.\/assets\/lilia\.webp/);
});

test('the first meeting offers two opening choices and two route choices with distinct character responses', () => {
  assert.match(html, /星図のことを尋ねる/);
  assert.match(html, /まずは挨拶をする/);
  assert.match(html, /灯りのある道を進む/);
  assert.match(html, /川沿いの小道を進む/);
  assert.match(html, /カイルが先に立ち/);
  assert.match(html, /ナギが枝の間から手を振る/);
});

test('interactive story progress uses its own auxiliary key and never writes the canonical study database', () => {
  assert.match(html, /const LILIA_PROLOGUE_MEMORY_KEY='aster-lilia-prologue-memory-v1'/);
  assert.match(html, /writeAuxiliaryStorage\(LILIA_PROLOGUE_MEMORY_KEY,JSON\.stringify\(value\)\)/);
  const firstStart = html.indexOf('function chooseLiliaFirst(id){');
  const routeStart = html.indexOf('function chooseLiliaRoute(id){', firstStart);
  const advanceStart = html.indexOf('function advanceLiliaPrologue(stage){');
  const startStart = html.indexOf('function startLiliaPrologue(){', advanceStart);
  assert.ok(firstStart >= 0 && routeStart > firstStart && advanceStart > routeStart && startStart > advanceStart);
  const firstChoice = html.slice(firstStart, routeStart);
  const routeChoice = html.slice(routeStart, advanceStart);
  const advance = html.slice(advanceStart, startStart);
  for (const handler of [firstChoice, routeChoice, advance]) {
    assert.match(handler, /saveLiliaPrologueMemory\(next\)/);
    assert.doesNotMatch(handler, /\bsave\s*\(/);
  }
});

test('the chosen route is reflected in Home dialogue and the existing canonical prologue reader is reused', () => {
  const homeStart = html.indexOf('function renderHomeParty(){');
  const homeEnd = html.indexOf('function homeDialogueLines(', homeStart);
  assert.ok(homeStart >= 0 && homeEnd > homeStart);
  assert.match(html.slice(homeStart, homeEnd), /readLiliaPrologueMemory\(\)/);
  assert.match(html, /openStory\('prologue'\)/);
  assert.match(html, /aster-shell-v79/ === null ? /never/ : /aster-shell-v79/);
});
