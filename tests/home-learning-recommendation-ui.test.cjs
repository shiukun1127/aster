const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('learning recommendations render inside the active Home v4 goal panel', () => {
  const activeHomeStart = html.indexOf('<div class="aster-home-v4"');
  const legacyHomeStart = html.indexOf('<div class="aster-home aster-home-legacy">');
  assert.ok(activeHomeStart >= 0 && legacyHomeStart > activeHomeStart);
  const activeHome = html.slice(activeHomeStart, legacyHomeStart);
  assert.match(activeHome, /id="homeV4Recommendations"/);
  assert.doesNotMatch(activeHome, /id="homeCommandRecommendations"/);
});

test('Home recommendation renderer targets the visible v4 component, not the hidden legacy shell', () => {
  const start = html.indexOf('const recommendationRoot=document.getElementById(');
  assert.ok(start >= 0);
  const renderer = html.slice(start, start + 1800);
  assert.match(renderer, /getElementById\('homeV4Recommendations'\)/);
  assert.match(renderer, /data-action="addHomeRecommendation"/);
  assert.match(renderer, /data-index="0"/);
  assert.doesNotMatch(renderer, /getElementById\('homeCommandRecommendations'\)/);
});

test('visible recommendation action keeps the existing delegated save handler', () => {
  assert.match(html, /case 'addHomeRecommendation': event\.preventDefault\(\); addHomeLearningRecommendation\(Number\(control\.dataset\.index\)\); break;/);
  assert.match(html, /if\(!save\(\)\)\{db\.studyTasks\.pop\(\);return toast\('保存できなかったよ。計画は変更していないよ'\)\}/);
});
