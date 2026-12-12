const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('all story entry points use the shared safe text renderer', () => {
  assert.match(html, /function playStoryEpisode\(episode\)/);
  for (const name of ['openStory', 'openArchiveEpisode', 'openCompanionStory']) {
    const start = html.indexOf('function ' + name + '(');
    assert.notEqual(start, -1, 'Missing ' + name);
    const next = html.indexOf('\nfunction ', start + 1);
    const body = html.slice(start, next === -1 ? html.length : next);
    assert.match(body, /playStoryEpisode\(/, name + ' must use the shared renderer');
  }
  assert.match(html, /body\.textContent=String\(episode\.text\?\?''\)/);
  assert.doesNotMatch(html.slice(html.indexOf('function playStoryEpisode('), html.indexOf('\nfunction openStory(')), /innerHTML/);
});

test('the 12 companions retain three structured episodes and numeric unlock thresholds', () => {
  const start = html.indexOf('const COMPANION_EPISODES=');
  const end = html.indexOf('function renderStoryArchive', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const data = vm.runInNewContext(html.slice(start, end) + '; COMPANION_EPISODES');
  assert.equal(Object.keys(data).length, 12);
  for (const [id, episodes] of Object.entries(data)) {
    assert.equal(episodes.length, 3, id + ' should retain all three episodes');
    for (const episode of episodes) {
      assert.equal(typeof episode.id, 'string');
      assert.equal(typeof episode.title, 'string');
      assert.equal(typeof episode.eyebrow, 'string');
      assert.equal(typeof episode.text, 'string');
      assert.equal(typeof episode.unlock, 'number');
    }
  }
});

test('the shared renderer writes story text as textContent and opens the existing modal', () => {
  const start = html.indexOf('function playStoryEpisode(');
  const end = html.indexOf('\n\nconst TUTORIAL_STEPS', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const modal = { opened: false, classList: { contains(name) { return name === 'show' && modal.opened; }, add(name) { if (name === 'show') modal.opened = true; }, remove(name) { if (name === 'show') modal.opened = false; } }, querySelector() { return closeButton; }, querySelectorAll() { return [closeButton]; } };
  const closeButton = { focus() { document.activeElement = closeButton; } };
  const trigger = { isConnected: true, focus() { document.activeElement = trigger; } };
  const nodes = {
    storyModal: modal,
    storyEyebrow: { textContent: '' },
    storyTitle: { textContent: '' },
    storyText: { textContent: '' }
  };
  const document = { activeElement: trigger, getElementById(id) { return nodes[id] || null; } };
  const context = { document };
  const result = vm.runInNewContext(html.slice(start, end) + '; playStoryEpisode({eyebrow:"TEST",title:"Sample",text:"<b>literal</b>"})', context);
  assert.equal(result, true);
  assert.equal(nodes.storyEyebrow.textContent, 'TEST');
  assert.equal(nodes.storyTitle.textContent, 'Sample');
  assert.equal(nodes.storyText.textContent, '<b>literal</b>');
  assert.equal(modal.opened, true);
  assert.equal(document.activeElement, closeButton);
  let tabPrevented = false;
  modal.onkeydown({ key: 'Tab', shiftKey: true, preventDefault() { tabPrevented = true; } });
  assert.equal(tabPrevented, true);
  assert.equal(document.activeElement, closeButton);
  let prevented = false;
  modal.onkeydown({ key: 'Escape', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(modal.opened, false);
  assert.equal(document.activeElement, trigger);
});

test('legacy array and object read-state formats remain readable and are preserved on save failure', () => {
  assert.match(html, /function storyReadIds\(\)\{if\(Array\.isArray\(db\.storyRead\)\)return db\.storyRead;if\(db\.storyRead&&typeof db\.storyRead==='object'\)return Object\.keys\(db\.storyRead\)\.filter\(id=>db\.storyRead\[id\]\);return \[\]\}/);
  assert.match(html, /if\(!save\(\)\)\{db\.storyRead=previous;return\}/);
  assert.match(html, /function isStoryRead\(id\)\{return storyReadIds\(\)\.includes\(id\)\}/);
});

test('the story dialog is accessible, safe-area aware, and scrollable on mobile', () => {
  assert.match(html, /role="dialog" aria-modal="true" aria-labelledby="storyTitle"/);
  assert.match(html, /env\(safe-area-inset-top\)/);
  assert.match(html, /env\(safe-area-inset-bottom\)/);
  assert.match(html, /overscroll-behavior:contain/);
  assert.match(html, /-webkit-overflow-scrolling:touch/);
  assert.match(html, /if\(e\.key==='Escape'\)\{e\.preventDefault\(\);closeStory\(\);return\}/);
  assert.match(html, /if\(e\.shiftKey&&\(document\.activeElement===first\|\|document\.activeElement===modal\)\)/);
  assert.match(html, /returnFocus\.focus\(\)/);
});

test('legacy story read-state arrays and objects resolve to the same stable ID list', () => {
  const start = html.indexOf('function storyReadIds()');
  const end = html.indexOf('function renderStory()', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const helpers = html.slice(start, end);
  const arrayDb = { storyRead: ['main-1', 'lilia-1'] };
  const arrayResult = vm.runInNewContext(helpers + '; ({ ids: storyReadIds(), main: isStoryRead("main-1") })', { db: arrayDb });
  assert.deepEqual(Array.from(arrayResult.ids), ['main-1', 'lilia-1']);
  assert.equal(arrayResult.main, true);
  const objectDb = { storyRead: { 'lilia-1': true, 'main-1': false, 'akari-2': true } };
  const objectResult = vm.runInNewContext(helpers + '; ({ ids: storyReadIds(), lilia: isStoryRead("lilia-1"), main: isStoryRead("main-1") })', { db: objectDb });
  assert.deepEqual(Array.from(objectResult.ids), ['lilia-1', 'akari-2']);
  assert.equal(objectResult.lilia, true);
  assert.equal(objectResult.main, false);
});

test('the story dialog exposes both its title and readable description to assistive technology', () => {
  assert.match(html, /aria-labelledby="storyTitle" aria-describedby="storyText"/);
});

test('all inline JavaScript blocks in index.html parse successfully', () => {
  const scripts = Array.from(html.matchAll(/<script\\b[^>]*>([\\s\\S]*?)<\\/script>/gi))
    .map(match => match[1])
    .filter(source => source.trim().length > 0);
  assert.ok(scripts.length > 0, 'Expected at least one inline script block');
  scripts.forEach((source, index) => {
    assert.doesNotThrow(() => new vm.Script(source, { filename: 'index.html:inline-script-' + (index + 1) }));
  });
});
