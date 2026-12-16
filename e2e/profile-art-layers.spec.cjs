const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
  await page.addInitScript(() => {
    const today = new Date();
    const date = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    localStorage.setItem('aster-tutorial-complete', '1');
    localStorage.setItem('aster-tutorial-seen', '1');
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [{ id: 'unlock-record', date, subject: '数学', content: 'プロフィール表示確認', minutes: 180, companions: ['lilia'] }],
      partyMembers: ['lilia', 'kael'],
      favoriteCompanion: 'lilia',
      studyTasks: [],
      reports: [],
      bosses: [],
      inventory: []
    }));
  });
});

test('profile stage renders separate cached backdrop and character foreground layers', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => openCompanionProfile('kael'));
  const stage = page.locator('#profilePortrait');
  await expect(stage).toHaveAttribute('data-character-id', 'kael');
  await expect(stage.locator('.profile-stage-backdrop img')).toHaveAttribute('src', './assets/profile-scenes/archive-ambient.svg');
  await expect(stage.locator('.profile-stage-character svg')).toHaveCount(1);
  await expect(page.locator('#profileName')).toHaveText('カイル');
  const layerOrder = await stage.evaluate(el => {
    const backdrop = el.querySelector('.profile-stage-backdrop');
    const foreground = el.querySelector('.profile-stage-character');
    return [getComputedStyle(backdrop).zIndex, getComputedStyle(foreground).zIndex];
  });
  expect(Number(layerOrder[0])).toBeLessThan(Number(layerOrder[1]));
});

test('profile-only hero artwork is not reused for roster thumbnails', async ({ page }) => {
  await page.goto('/');
  const art = await page.evaluate(() => {
    const kael = PARTY.find(member => member.id === 'kael');
    return {
      hero: profileArchiveArt(kael, 'profile'),
      roster: profileArchiveArt(kael, 'roster')
    };
  });
  expect(art.hero).toContain('./assets/characters/kael/profile.png');
  expect(art.roster).not.toContain('./assets/characters/kael/profile.png');
});
