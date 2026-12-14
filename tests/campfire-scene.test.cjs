const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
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

test('valid choice writes only the auxiliary key and advances after persistence succeeds', () => {
  const writes = [];
  const context = {
    CAMPFIRE_CHOICES: { map: {}, tea: {}, rest: {} },
    CAMPFIRE_MEMORY_KEY: 'aster-campfire-memory-v1',
    writeAuxiliaryStorage: (key, value) => { writes.push([key, value]); return true; },
    renderCampfireScene: () => {},
    focusCampfireFirst: () => {},
    campfireStep: 'intro',
    Date
  };
  const start = html.indexOf('function chooseCampfireScene(choice){');
  const end = html.indexOf('\n}', start);
  const source = start >= 0 && end >= 0 ? html.slice(start, end + 2) : '';
  assert.ok(source, 'choice handler must exist');
  const choose = vm.runInNewContext(source[0] + '; chooseCampfireScene', context);
  choose('tea');
  assert.equal(context.campfireStep, 'tea');
  assert.equal(writes.length, 1);
  assert.equal(writes[0][0], 'aster-campfire-memory-v1');
  assert.equal(JSON.parse(writes[0][1]).choice, 'tea');
  assert.equal(Object.hasOwn(context, 'db'), false);
});

test('invalid choices are ignored and failed auxiliary writes do not advance the scene', () => {
  let writes = 0;
  const start = html.indexOf('function chooseCampfireScene(choice){');
  const end = html.indexOf('\n}', start);
  const source = start >= 0 && end >= 0 ? html.slice(start, end + 2) : '';
  assert.ok(source, 'choice handler must exist');
  const context = {
    CAMPFIRE_CHOICES: { map: {}, tea: {}, rest: {} },
    CAMPFIRE_MEMORY_KEY: 'aster-campfire-memory-v1',
    writeAuxiliaryStorage: () => { writes += 1; return false; },
    renderCampfireScene: () => {},
    focusCampfireFirst: () => {},
    campfireStep: 'intro',
    Date
  };
  const choose = vm.runInNewContext(source[0] + '; chooseCampfireScene', context);
  choose('not-a-choice');
  assert.equal(writes, 0);
  choose('rest');
  assert.equal(writes, 1);
  assert.equal(context.campfireStep, 'intro');
});
