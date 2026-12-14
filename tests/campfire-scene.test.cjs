const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('home exposes an explicitly non-canon playable Lilia side story', () => {
  assert.match(html, /SIDE STORY · NOT CANON/);
  assert.match(html, /onclick="startCampfireScene\(\)"/);
  assert.match(html, /id="campfireModal"[^>]*role="presentation"/);
  assert.match(html, /role="dialog" aria-modal="true"/);
  assert.match(html, /aria-labelledby="campfireTitle"/);
});

test('the three choices have distinct story outcomes and replay remains available', () => {
  assert.match(html, /星図を一緒に眺める/);
  assert.match(html, /蜂蜜の香り/);
  assert.match(html, /今日は休んで、明日考えよう/);
  assert.match(html, /別の選択を試す/);
});

test('choice memory is isolated to auxiliary storage and validated before writing', () => {
  const body = html.match(/function chooseCampfireScene\(choice\)\{([\s\S]*?)\n\}/);
  assert.ok(body, 'choice handler must exist');
  assert.match(body[1], /hasOwnProperty\.call\(CAMPFIRE_CHOICES,choice\)/);
  assert.match(body[1], /writeAuxiliaryStorage\(CAMPFIRE_MEMORY_KEY/);
  assert.match(body[1], /if\(!writeAuxiliaryStorage\(CAMPFIRE_MEMORY_KEY,[\s\S]*?\)\)return;/);
  assert.doesNotMatch(body[1], /\bdb\./);
});

test('choice content uses text nodes and dialog supports keyboard dismissal and focus return', () => {
  assert.match(html, /body\.textContent=choice\.text/);
  assert.match(html, /button\.textContent=choice\.label/);
  assert.match(html, /event\.key==='Escape'/);
  assert.match(html, /campfireReturnFocus\.focus\(\)/);
  assert.match(html, /event\.key!=='Tab'/);
  assert.doesNotMatch(html, /choices\.innerHTML/);
});
