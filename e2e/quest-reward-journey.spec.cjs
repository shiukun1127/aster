const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('aster-tutorial-complete', '1');
    localStorage.setItem('aster-tutorial-seen', '1');
  });
});

async function createTodayRecord(page) {
  const today = await page.evaluate(() => {
    const date = new Date();
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  });
  await page.evaluate(() => go('record'));
  await page.locator('#rDate').fill(today);
  await page.locator('#rSubject').selectOption({ label: '英語' });
  await page.locator('#rContent').fill('Quest reward browser journey');
  await page.locator('#rMinutes').fill('25');
  await page.locator('#rDifficulty').selectOption('normal');
  await page.locator('#saveRecord').click();
  await expect(page.locator('#recordList')).toContainText('Quest reward browser journey');
}

test('a completed daily quest pays once and survives reload', async ({ page }) => {
  await page.goto('/');
  await createTodayRecord(page);
  await page.evaluate(() => go('quest'));

  const claim = page.locator('#dailyQuests [data-action="questClaim"][data-key$=":first"]');
  await expect(claim).toBeVisible();
  await claim.click();

  const modal = page.locator('#questRewardModal');
  await expect(modal).toHaveClass(/show/);
  await expect(page.locator('#questRewardExp')).toHaveText('+20');
  await expect(page.locator('#questRewardCoins')).toHaveText('+5');
  await expect(page.locator('#questRewardClose')).toBeFocused();

  const claimed = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('aster-data-v1') || '{}');
    return Object.entries(state.claimed || {}).find(([key]) => key.endsWith(':first'));
  });
  expect(claimed).toBeTruthy();
  expect(claimed[1]).toEqual({ exp: 20, coins: 5 });

  await page.locator('#questRewardClose').click();
  await expect(modal).not.toHaveClass(/show/);
  await expect(page.locator('#dailyQuests')).toContainText('受取済み');
  await page.reload();
  await page.evaluate(() => go('quest'));
  await expect(page.locator('#dailyQuests [data-action="questClaim"][data-key$=":first"]')).toHaveCount(0);
  await expect(page.locator('#dailyQuests')).toContainText('受取済み');
});

test('a failed reward save does not show a celebration or consume the claim', async ({ page }) => {
  await page.goto('/');
  await createTodayRecord(page);
  await page.evaluate(() => go('quest'));

  const claim = page.locator('#dailyQuests [data-action="questClaim"][data-key$=":first"]');
  await expect(claim).toBeVisible();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'aster-data-v1') {
        throw new DOMException('quota exceeded', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  });

  await claim.click();
  await expect(page.locator('#questRewardModal')).not.toHaveClass(/show/);
  await expect(page.locator('#dailyQuests [data-action="questClaim"][data-key$=":first"]')).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(Object.keys(stored.claimed || {}).some(key => key.endsWith(':first'))).toBe(false);
});
