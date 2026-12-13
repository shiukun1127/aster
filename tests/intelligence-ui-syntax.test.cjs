const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('all classic inline scripts in index.html parse successfully', () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length > 0, 'expected inline script blocks');
  for (const [, attributes, body] of scripts) {
    if (/\bsrc\s*=/.test(attributes) || /\btype\s*=\s*["'](?:application\/json|module)["']/i.test(attributes) || !body.trim()) continue;
    assert.doesNotThrow(() => new vm.Script(body), 'inline script should parse');
  }
});

test('dashboard recall outcome handler uses HTML-safe quoting inside its template string', () => {
  assert.match(html, /onclick="completeReview\(this\.dataset\.id,&quot;recalled&quot;\);renderHomeCommandCenter\(\)">自力で思い出せた/);
});
