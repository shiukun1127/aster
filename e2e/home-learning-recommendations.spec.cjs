const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
  await page.addInitScript(() => {
    const d = new Date();
    const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    localStorage.setItem('aster-tutorial-complete', '1');
    localStorage.setItem('aster-tutorial-seen', '1');
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [],
      studyTasks: [],
      reviews: [{
        id: 'home-recommendation-review',
        subject: '数学',
        title: '二次関数の復習',
        dueDate: today,
        step: 0,
        completed: false
      }]
    }));
  });
});

test('Home recommendation preview is read-only until explicitly added to today plan', async ({ page }) => {
  await page.goto('/');
  const recommendations = page.locator('#homeCommandRecommendations');
  const addButton = recommendations.locator('[data-action="addHomeRecommendation"]');
  await expect(addButton).toHaveCount(1);
  await expect(addButton).toContainText('今日の計画に追加');

  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1')));
  expect(before.studyTasks || []).toHaveLength(0);

  await addButton.click();
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1')));
  expect(after.studyTasks).toHaveLength(1);
  expect(after.studyTasks[0]).toMatchObject({
    date: expect.any(String),
    subject: '数学',
    title: '二次関数の復習',
    minutes: 25,
    done: false
  });
  await expect(page.locator('#homeCommandTasks')).toContainText('二次関数の復習');

  // A repeated action cannot create another task for the same subject/title/date.
  await page.evaluate(() => asterAddHomeRecommendation(0));
  const repeated = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1')));
  expect(repeated.studyTasks).toHaveLength(1);
});

test('failed Home recommendation save preserves the existing task list', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'aster-data-v1') throw new Error('simulated storage failure');
      return original.call(this, key, value);
    };
  });

  await page.locator('#homeCommandRecommendations [data-action="addHomeRecommendation"]').click();
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1')));
  expect(state.studyTasks || []).toHaveLength(0);
});
