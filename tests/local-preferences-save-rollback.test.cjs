const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('home background rolls back when the main database cannot be saved', () => {
  const body = source.split('\n').find(line => line.startsWith('function setHomeBackground')) || '';
  assert.match(body, /let previous=db\.homeBackground/);
  assert.match(body, /if\(!save\(\)\)\{db\.homeBackground=previous;applyHomeBackground\(\);return\}/);
  assert.ok(body.indexOf('if(!save())') < body.indexOf("toast('ホーム背景を変更したよ"));
});

test('home goal labels do not update the UI after a failed localStorage write', () => {
  const body = source.match(/function editAsterGoals\(\)\{([\s\S]*?)\nfunction asterGoalKey/)?.[1] || '';
  assert.match(body, /try\{localStorage\.setItem\(ASTER_HOME_GOAL_LABELS_KEY,JSON\.stringify\(next\)\)\}catch\(e\)/);
  assert.ok(body.includes("current.join('\\n')"));
  assert.ok(body.indexOf('catch(e)') < body.indexOf('updateAsterHome()'));
});

test('daily goal completion handles storage quota errors without claiming success', () => {
  const body = source.match(/function toggleAsterGoal\(index\)\{([^\n]+)\}/)?.[1] || '';
  assert.match(body, /try\{localStorage\.setItem\(asterGoalKey\(\),JSON\.stringify\(done\)\)\}catch\(e\)/);
  assert.ok(body.indexOf('catch(e)') < body.indexOf('updateAsterHome()'));
  assert.ok(body.indexOf('catch(e)') < body.indexOf("toast(done.includes(n)?'目標をひとつ達成！'"));
});

test('tutorial completion remains open and reports failure when persistence fails', () => {
  const body = source.match(/function closeTutorial\(skipped\)\{([\s\S]*?)\nasync function enableNotifications/)?.[1] || '';
  assert.match(body, /try\{localStorage\.setItem\('aster-tutorial-complete','1'\);localStorage\.setItem\('aster-tutorial-seen','1'\)\}catch\(e\)/);
  assert.ok(body.indexOf('catch(e)') < body.indexOf("document.getElementById('tutorialModal').classList.remove('show')"));
});

// Keep this suite focused on persistence failure behavior, not UI rendering.
