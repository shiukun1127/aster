const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('companion artwork loading priority follows the actual display surface', () => {
  const resolver = html.match(/function characterArt\(ch,kind='full'\)\{[\s\S]*?\nfunction renderHomeParty/);
  assert.ok(resolver, 'shared character art resolver and home renderer exist');
  assert.match(resolver[0], /\['full','profile','home-main'\]\.includes\(kind\)/);
  assert.match(resolver[0], /loading="'\+\(eager\?'eager':'lazy'\)\+'/);
  assert.match(resolver[0], /decoding="async"/);
  assert.match(resolver[0], /fetchpriority="high"/);
  assert.match(resolver[0], /portraitSvg\(PARTY\.find/);

  const homeRenderer = html.slice(html.indexOf('function renderHomeParty'), html.indexOf('function homeDialogueLines'));
  assert.match(homeRenderer, /characterArt\(ch,main\?'home-main':'home-side'\)/);
  assert.match(homeRenderer, /characterArt\(ch,'mini'\)/);
  assert.match(homeRenderer, /characterArt\(ch,'legacy'\)/);
});
