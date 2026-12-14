const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  // The app's visual assets and optional JSZip CDN are not needed for these
  // local-first journeys; keep the browser test deterministic and offline.
  await page.route('https://**/*', route => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('aster-tutorial-complete', '1');
    localStorage.setItem('aster-tutorial-seen', '1');
  });
});

test('fresh launch renders the home screen and primary navigation', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await expect(page.locator('#home')).toHaveClass(/active/);
  await expect(page.locator('.brand').first()).toHaveText('ASTER');
  await expect(page.locator('.aster-v4-bottom button[aria-label="記録"]')).toBeVisible();
  await expect(page.locator('#recordForm')).toHaveCount(1);

  // The record page initializes the review scheduler during startup. Exercise
  // its filter handlers so initialization regressions are caught in Chromium.
  await page.locator('.aster-v4-bottom button[aria-label="記録"]').click();
  await expect(page.locator('#reviewPlanner')).toBeVisible();
  await expect(page.locator('[data-review-filter="due"]')).toHaveClass(/active/);
  await page.locator('[data-review-filter="all"]').click();
  await expect(page.locator('[data-review-filter="all"]')).toHaveClass(/active/);
  await page.locator('[data-review-filter="due"]').click();
  await expect(page.locator('[data-review-filter="due"]')).toHaveClass(/active/);

  expect(pageErrors).toEqual([]);
});

test('a study record survives a real browser reload', async ({ page }) => {
  await page.goto('/');
  await page.locator('.aster-v4-bottom button[aria-label="記録"]').click();
  await expect(page.locator('#record')).toHaveClass(/active/);

  await page.locator('#rDate').fill('2026-12-13');
  await page.locator('#rSubject').selectOption({ label: '英語' });
  await page.locator('#rContent').fill('E2E persistence check');
  await page.locator('#rMinutes').fill('45');
  await page.locator('#rDifficulty').selectOption('normal');
  await page.locator('#rMemo').fill('Playwright browser journey');
  await page.locator('#saveRecord').click();

  await expect(page.locator('#recordList')).toContainText('E2E persistence check');
  const savedBeforeReload = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(savedBeforeReload.records).toHaveLength(1);
  expect(savedBeforeReload.records[0].minutes).toBe(45);

  await page.reload();
  await page.locator('.aster-v4-bottom button[aria-label="記録"]').click();
  await expect(page.locator('#recordList')).toContainText('E2E persistence check');
  const savedAfterReload = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(savedAfterReload.records).toHaveLength(1);
  expect(savedAfterReload.records[0].content).toBe('E2E persistence check');
});

test('a saved record can be edited and deleted', async ({ page }) => {
  await page.goto('/');
  await page.locator('.aster-v4-bottom button[aria-label="記録"]').click();
  await page.locator('#rDate').fill('2026-12-13');
  await page.locator('#rSubject').selectOption({ label: '数学' });
  await page.locator('#rContent').fill('Initial browser record');
  await page.locator('#rMinutes').fill('30');
  await page.locator('#saveRecord').click();

  await page.getByRole('button', { name: '編集' }).click();
  await page.locator('#rContent').fill('Updated browser record');
  await page.locator('#saveRecord').click();
  await expect(page.locator('#recordList')).toContainText('Updated browser record');

  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: '削除' }).click();
  await expect(page.locator('#recordList')).toContainText('まだ記録がないよ');
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(state.records).toHaveLength(0);
});
