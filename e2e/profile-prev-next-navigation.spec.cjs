const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
  await page.addInitScript(() => {
    const today = new Date();
    const date = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    localStorage.setItem('aster-tutorial-complete', '1');
    localStorage.setItem('aster-tutorial-seen', '1');
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [{ id: 'unlock-record', date, subject: '数学', content: 'プロフィール移動確認', minutes: 180, companions: ['lilia'] }],
      partyMembers: ['lilia', 'kael'],
      favoriteCompanion: 'lilia',
      studyTasks: [],
      reports: [],
      bosses: [],
      inventory: []
    }));
  });
});

test('previous and next controls keep the archive hero, position, and roster selection synchronized', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => openCompanionProfile('lilia'));
  await expect(page.locator('#profilePosition')).toHaveText('01 / 12');
  await expect(page.locator('#profilePrevButton')).toBeDisabled();
  await page.locator('#profileNextButton').click();
  await expect(page.locator('#profileName')).toHaveText('カイル');
  await expect(page.locator('#profilePosition')).toHaveText('02 / 12');
  await expect(page.locator('#profileRoster [data-id="kael"]')).toHaveAttribute('aria-current', 'true');
  await page.locator('#profilePrevButton').click();
  await expect(page.locator('#profileName')).toHaveText('リリア');
  await expect(page.locator('#profilePosition')).toHaveText('01 / 12');
});
