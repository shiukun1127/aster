const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const escMatch = html.match(/function esc\(s\)\{[^\n]*\}/);
const argMatch = html.match(/function inlineJsonArg\(value\)\{[^\n]*\}/);
assert.ok(escMatch, 'HTML escaping helper must exist');
assert.ok(argMatch, 'inline JSON argument helper must exist');

const esc = vm.runInNewContext(escMatch[0] + '; esc');
const inlineJsonArg = vm.runInNewContext(argMatch[0] + '; inlineJsonArg', { esc });

function decodeHtmlEntities(value) {
  return value.replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

test('persisted IDs round-trip as inert JSON string arguments', () => {
  for (const value of [
    'normal-id',
    "x');alert(1)//",
    'double"quote',
    'amp&<tag>',
    'line\nbreak',
    '\u2028\u2029',
    "apostrophe'",
  ]) {
    assert.equal(JSON.parse(decodeHtmlEntities(inlineJsonArg(value))), value);
  }
});

test('all audited renderers serialize persisted IDs before inline handler insertion', () => {
  const names = ['recordCards', 'renderBosses', 'renderMistakes', 'renderCurricula', 'renderReviews', 'renderStudyTasks'];
  for (const name of names) {
    const start = html.indexOf('function ' + name + '(');
    assert.notEqual(start, -1, name + ' must exist');
    const next = html.indexOf('\nfunction ', start + 1);
    const source = html.slice(start, next === -1 ? html.length : next);
    assert.match(source, /inlineJsonArg\(/, name + ' must serialize IDs');
    assert.doesNotMatch(source, /\\'\s*\+\s*[a-z]\.id\s*\+\s*'\\'/, name + ' must not concatenate raw IDs into handler strings');
  }
});
