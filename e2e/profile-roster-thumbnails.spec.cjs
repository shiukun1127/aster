const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
  await page.addInitScript(() => {
    const today = new Date();
    const date = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    localStorage.setItem('aster-tutorial-complete', '1');
    localStorage.setItem('aster-tutorial-seen', '1');
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [{ id: 'unlock-record', date, subject: '数学', content: '仲間一覧表示確認', minutes: 180, companions: ['lilia'] }],
      partyMembers: ['lilia', 'kael'],
      favoriteCompanion: 'lilia',
      studyTasks: [],
      reports: [],
      bosses: [],
      inventory: []
    }));
  });
});

test('companion archive roster displays identity thumbnails for all twelve entries', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => openCompanionProfile('lilia'));
  const avatars = page.locator('#profileRoster .roster-avatar');
  await expect(avatars).toHaveCount(12);
  await expect(page.locator('#profileRoster [data-id="lilia"] .roster-avatar img')).toHaveAttribute('src', './assets/lilia.webp');
  await expect(page.locator('#profileRoster [data-id="kael"] .roster-avatar svg')).toHaveCount(1);
  await expect(page.locator('#profileRoster [data-id="kael"]')).toHaveAttribute('aria-current', 'false');
  await expect(page.locator('#profileRoster [data-id="lilia"]')).toHaveAttribute('aria-current', 'true');
});
