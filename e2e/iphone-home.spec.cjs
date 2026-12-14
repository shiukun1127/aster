const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('aster-tutorial-complete', '1');
    localStorage.setItem('aster-tutorial-seen', '1');
  });
});

test('iPhone portrait home keeps its core experience visible and inside the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  await expect(page.locator('#home')).toHaveClass(/active/);
  await expect(page.locator('.aster-home-v4')).toBeVisible();
  await expect(page.locator('.aster-v4-header')).toBeVisible();
  await expect(page.locator('.aster-v8-hero')).toBeVisible();
  await expect(page.locator('.home-mobile-actions')).toBeVisible();
  await expect(page.getByRole('button', { name: /物語を読む/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /仲間と話す/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /学習を始める/ })).toBeVisible();
  await expect(page.locator('.aster-v4-bottom button:visible')).toHaveCount(6);

  const viewport = { width: 390, height: 844 };
  for (const selector of ['.aster-v4-header', '.home-mobile-actions', '.aster-v4-dialogue', '.aster-v4-bottom']) {
    const bounds = await page.locator(selector).boundingBox();
    expect(bounds, selector + ' must have a layout box').not.toBeNull();
    expect(bounds.x, selector + ' left edge').toBeGreaterThanOrEqual(0);
    expect(bounds.y, selector + ' top edge').toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width, selector + ' right edge').toBeLessThanOrEqual(viewport.width + 1);
    expect(bounds.y + bounds.height, selector + ' bottom edge').toBeLessThanOrEqual(viewport.height + 1);
  }

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1);

  await page.getByRole('button', { name: /物語を読む/ }).click();
  await expect(page.locator('#campfireModal')).toHaveClass(/show/);
  await expect(page.locator('#campfireTitle')).toHaveText('星図と、夜のひと休み');
  await page.locator('#campfireModal .campfire-actions button').click();
  await expect(page.locator('#campfireModal')).not.toHaveClass(/show/);
});

test('compact iPhone portrait keeps shortcuts and bottom navigation tappable', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');

  await expect(page.locator('.home-mobile-actions')).toBeVisible();
  await expect(page.getByRole('button', { name: /物語を読む/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /学習を始める/ })).toBeVisible();

  const action = await page.getByRole('button', { name: /学習を始める/ }).boundingBox();
  const nav = await page.locator('.aster-v4-bottom').boundingBox();
  expect(action).not.toBeNull();
  expect(nav).not.toBeNull();
  expect(action.y + action.height).toBeLessThan(nav.y);
  expect(nav.y + nav.height).toBeLessThanOrEqual(668);

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1);
});

test('landscape layout preserves the illustrated 16:9 home stage without clipping', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');

  await expect(page.locator('#home')).toHaveClass(/active/);
  const stage = page.locator('.aster-home-v4');
  await expect(stage).toBeVisible();
  await expect(page.locator('.aster-v8-hero')).toBeVisible();
  await expect(page.locator('.aster-v4-bottom')).toBeVisible();

  const bounds = await stage.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(845);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(391);
  expect(bounds.width / bounds.height).toBeGreaterThan(1.70);
  expect(bounds.width / bounds.height).toBeLessThan(1.82);
});
