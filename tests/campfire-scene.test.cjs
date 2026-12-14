const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function sourceLine(name) {
  const line = html.split('\n').find(value => value.startsWith('function ' + name + '('));
  assert.ok(line, name + ' must exist in app source');
  return line;
}

test('the home screen exposes an explicitly non-canon playable side story', () => {
  assert.match(html, /SIDE STORY · NOT CANON/);
  assert.match(html, /onclick="startCampfireScene\(\)"/);
  assert.match(html, /id="campfireModal"[^>]*role="presentation"/);
  assert.match(html, /aria-modal="true"/);
  assert.match(html, /id="campfireChoices"/);
});

test('the side story offers three distinct choices grounded in Lilia profile details', () => {
  assert.match(html, /星図を一緒に眺める/);
  assert.match(html, /蜂蜜の香り/);
  assert.match(html, /今日は休んで、明日考えよう/);
  assert.match(html, /別の選択を試す/);
});

test('a valid side-story choice is saved only in auxiliary storage', () => {
  const writes = [];
  const context = {
    CAMPFIRE_CHOICES: { map: { label: '星図' }, tea: { label: 'お茶' }, rest: { label: '休息' } },
    writeAuxiliaryStorage: (key, value) => { writes.push([key, value]); return true; },
    renderCampfireScene: () => {},
    campfireStep: 'intro',
  };
  const choose = vm.runInNewContext(sourceLine('chooseCampfireScene') + '; chooseCampfireScene', context);
  choose('tea');
  assert.equal(context.campfireStep, 'tea');
  assert.equal(writes.length, 1);
  assert.equal(writes[0][0], 'aster-campfire-memory-v1');
  const saved = JSON.parse(writes[0][1]);
  assert.equal(saved.choice, 'tea');
  assert.ok(Number.isFinite(Date.parse(saved.playedAt)));
  assert.equal(Object.prototype.hasOwnProperty.call(context, 'db'), false);
});

test('invalid side-story choices are ignored without writing', () => {
  let writes = 0;
  const context = {
    CAMPFIRE_CHOICES: { map: { label: '星図' }, tea: { label: 'お茶' }, rest: { label: '休息' } },
    writeAuxiliaryStorage: () => { writes += 1; return true; },
    renderCampfireScene: () => {},
    campfireStep: 'intro',
  };
  const choose = vm.runInNewContext(sourceLine('chooseCampfireScene') + '; chooseCampfireScene', context);
  choose('unknown');
  assert.equal(writes, 0);
  assert.equal(context.campfireStep, 'intro');
});

test('failed auxiliary persistence does not advance the scene', () => {
  const context = {
    CAMPFIRE_CHOICES: { map: { label: '星図' }, tea: { label: 'お茶' }, rest: { label: '休息' } },
    writeAuxiliaryStorage: () => false,
    renderCampfireScene: () => {},
    campfireStep: 'intro',
  };
  const choose = vm.runInNewContext(sourceLine('chooseCampfireScene') + '; chooseCampfireScene', context);
  choose('rest');
  assert.equal(context.campfireStep, 'intro');
});
