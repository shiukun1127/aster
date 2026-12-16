const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const jszipBundle = fs.readFileSync(path.join(path.dirname(require.resolve('jszip')), '../dist/jszip.min.js'), 'utf8');

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
  await page.route('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js', route =>
    route.fulfill({ contentType: 'application/javascript', body: jszipBundle })
  );
  await page.addInitScript(() => {
    const d = new Date();
    const date = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    localStorage.setItem('aster-tutorial-complete', '1');
    localStorage.setItem('aster-tutorial-seen', '1');
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [{
        id: 'profile-accessibility-seed',
        date,
        subject: '数学',
        content: 'プロフィール回帰テスト',
        minutes: 600,
        difficulty: 'normal',
        companions: ['lilia']
      }, {
        id: 'profile-other-companion',
        date,
        subject: '英語',
        content: 'カイルの学習記録',
        minutes: 120,
        difficulty: 'normal',
        companions: ['kael']
      }]
    }));
  });
});

test('profile and story dialogs trap focus, restore focus, and share episode read state', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('party'));
  const opener = page.locator('[data-action="openCompanionProfile"][data-id="lilia"]:visible').first();
  await expect(opener).toBeVisible();
  await opener.click();

  const profileDialog = page.locator('#profileModal [role="dialog"]');
  const profileClose = page.locator('#profileModal [data-action="closeProfile"]');
  await expect(profileDialog).toBeVisible();
  await expect(profileClose).toBeFocused();

  await page.keyboard.press('Shift+Tab');
  await expect.poll(() => page.evaluate(() => {
    const dialog = document.querySelector('#profileModal [role="dialog"]');
    return !!dialog && dialog.contains(document.activeElement);
  })).toBe(true);

  await page.evaluate(() => {
    const dialog = document.querySelector('#profileModal [role="dialog"]');
    const items = [...dialog.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
      .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
    items[items.length - 1].focus();
  });
  await page.keyboard.press('Tab');
  await expect(profileClose).toBeFocused();

  await page.locator('#profileModal [data-tab="story"]').click();
  const episodeButton = page.locator('#profileDetails [data-action="openArchiveEpisode"]').first();
  await expect(episodeButton).toBeEnabled();
  await episodeButton.click();

  const storyDialog = page.locator('#storyModal [role="dialog"]');
  await expect(storyDialog).toBeVisible();
  await expect(storyDialog).toHaveAttribute('aria-modal', 'true');
  const readState = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('aster-data-v1'));
    return state.archiveStoryRead && state.archiveStoryRead['lilia-1'];
  });
  expect(readState).toBe(true);

  await page.keyboard.press('Tab');
  await expect(page.locator('#storyModal button')).toBeFocused();
  // Escape must dismiss the topmost story dialog before the profile dialog.
  await page.keyboard.press('Escape');
  await expect(page.locator('#storyModal')).not.toHaveClass(/show/);
  await expect(page.locator('#storyModal')).toHaveCSS('visibility', 'hidden');
  await expect(storyDialog).toBeHidden();
  await expect(profileClose).toBeFocused();
  await expect(page.locator('#profileDetails')).toContainText('読了');

  await page.evaluate(() => openCompanionStory('lilia'));
  await expect(storyDialog).toBeVisible();
  const rotatedState = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1')));
  expect(rotatedState.archiveStoryRead['lilia-1']).toBe(true);
  expect(rotatedState.companionEpisodeIndex.lilia).toBe(1);
  await page.keyboard.press('Escape');
  await expect(storyDialog).toBeHidden();
  await expect(profileClose).toBeFocused();

  await page.locator('#profileModal [data-tab="records"]').click();
  await expect(page.locator('#profileDetails')).toContainText('プロフィール回帰テスト');
  await expect(page.locator('#profileDetails')).not.toContainText('カイルの学習記録');

  await page.keyboard.press('Escape');
  await expect(page.locator('#profileModal')).toBeHidden();
  await expect(opener).toBeFocused();
});

test('favorites remain independent from the three-person party and home leader', async ({ page }) => {
  await page.goto('/');
  const state = await page.evaluate(() => {
    profileSelectCompanion('kael');
    profileToggleFavorite();
    togglePartyMember('kael');
    togglePartyMember('nagi');
    togglePartyMember('theo'); // rejected: the party is already full
    chooseCompanion('theo'); // rejected: not a party member
    chooseCompanion('kael');
    togglePartyMember('kael'); // removing the leader selects a remaining member
    togglePartyMember('lilia');
    togglePartyMember('nagi'); // rejected: the party must retain one member
    return JSON.parse(localStorage.getItem('aster-data-v1'));
  });
  expect(state.companionFavorites).toEqual(['kael']);
  expect(state.partyMembers).toEqual(['nagi']);
  expect(state.favoriteCompanion).toBe('nagi');
});
