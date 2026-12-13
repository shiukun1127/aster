const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('starting the focus timer restores the previous state when persistence fails', () => {
  const body = source.match(/function startStudyTimer\(\)\{([^\n]+)\}/)?.[1] || '';
  assert.match(body, /let previous=\{\.\.\.focusTimer\}/);
  assert.match(body, /if\(!persistFocusTimer\(\)\)\{focusTimer=previous;renderFocusTimer\(\);return\}/);
  assert.ok(body.indexOf('if(!persistFocusTimer())') < body.indexOf('setInterval(renderFocusTimer,500)'));
});

test('pausing the focus timer restores the running state when persistence fails', () => {
  const body = source.match(/function pauseStudyTimer\(\)\{([^\n]+)\}/)?.[1] || '';
  assert.match(body, /let previous=\{\.\.\.focusTimer\}/);
  assert.match(body, /if\(!persistFocusTimer\(\)\)\{focusTimer=previous;renderFocusTimer\(\);return\}/);
  assert.ok(body.indexOf('if(!persistFocusTimer())') < body.indexOf('clearInterval(focusTicker)'));
});

test('finishing the focus timer does not discard elapsed time if its storage key cannot be removed', () => {
  const body = source.match(/function finishStudyTimer\(\)\{([^\n]+)\}/)?.[1] || '';
  assert.match(body, /try\{localStorage\.removeItem\(TIMER_KEY\)\}catch\(e\)/);
  assert.ok(body.indexOf('catch(e)') < body.indexOf('focusTimer={status:'));
  assert.ok(body.indexOf('catch(e)') < body.indexOf("toast(minutes+'分を記録欄に反映したよ"));
});
