const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('aster-tutorial-complete', '1');
    localStorage.setItem('aster-tutorial-seen', '1');
  });
});

test('world map shows selected region details and routes into its study action', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('map'));

  await page.locator('#stage0').click();
  await expect(page.locator('#mapRegionTitle')).toHaveText('はじまりの村');
  await expect(page.locator('#mapRegionAction')).toBeEnabled();
  await page.locator('#mapRegionAction').click();
  await expect(page.locator('#record')).toHaveClass(/active/);

  await page.evaluate(() => go('map'));
  await page.locator('#stage1').click();
  await expect(page.locator('#mapRegionTitle')).toHaveText('知識の森');
  await expect(page.locator('#mapRegionAction')).toBeDisabled();
});
