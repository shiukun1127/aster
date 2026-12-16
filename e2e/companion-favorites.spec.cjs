const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
  await page.addInitScript(() => {
    const today = new Date();
    const date = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    localStorage.setItem('aster-tutorial-complete', '1');
    localStorage.setItem('aster-tutorial-seen', '1');
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [{ id: 'unlock-record', date, subject: '数学', content: '既存データ', minutes: 180, companions: ['lilia'] }],
      partyMembers: ['lilia', 'kael'],
      favoriteCompanion: 'lilia',
      companionFavorites: [],
      studyTasks: [],
      reports: [],
      bosses: [],
      inventory: []
    }));
  });
});

test('profile favorites remain independent from party membership and Home leader', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('party'));
  await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="kael"]').click();
  const favorite = page.locator('#profileFavoriteButton');
  await expect(favorite).toBeEnabled();
  await favorite.click();

  let state = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1')));
  expect(state.companionFavorites).toEqual(['kael']);
  expect(state.partyMembers).toEqual(['lilia', 'kael']);
  expect(state.favoriteCompanion).toBe('lilia');

  await page.locator('#profilePartyAction').click();
  state = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1')));
  expect(state.companionFavorites).toEqual(['kael']);
  expect(state.partyMembers).toEqual(['lilia']);
  expect(state.favoriteCompanion).toBe('lilia');
  await expect(page.locator('#profileFavoriteButton')).toHaveAttribute('aria-pressed', 'true');
});
