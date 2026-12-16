const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
  await page.addInitScript(() => {
    const pad = value => String(value).padStart(2, '0');
    const iso = date => date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
    const today = new Date();
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const mondayDate = iso(monday);
    const todayDate = iso(today);
    const sunday = new Date(monday);
    sunday.setDate(sunday.getDate() + 6);
    const records = [
      { id: 'weekly-math', date: mondayDate, subject: '数学', content: '週間ログ検証', minutes: 40 },
      { id: 'weekly-history', date: todayDate, subject: '日本史', content: '週間ログ検証', minutes: 35 }
    ];
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (tomorrow <= sunday) records.push({ id: 'weekly-future', date: iso(tomorrow), subject: '倫理', content: '未来日の記録は集計しない', minutes: 90 });

    localStorage.setItem('aster-tutorial-complete', '1');
    localStorage.setItem('aster-tutorial-seen', '1');
    localStorage.setItem('aster-data-v1', JSON.stringify({ records }));
  });
});

test('weekly adventure summarizes saved records and opens the selected calendar day', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('quest'));

  await expect(page.locator('#weeklyAdventureMinutes')).toHaveText('1時間15分');
  const expectedActiveDays = await page.evaluate(() => new Date().getDay() === 1 ? 1 : 2);
  await expect(page.locator('#weeklyAdventureDays')).toHaveText(expectedActiveDays + ' / 7');
  await expect(page.locator('#weeklyAdventureSubjects')).toHaveText('2');
  await expect(page.locator('#weeklySubjectBreakdown .weekly-subject-row')).toHaveCount(2);

  const subjectRows = page.locator('#weeklySubjectBreakdown .weekly-subject-row');
  await expect(subjectRows.nth(0)).toContainText('数学');
  await expect(subjectRows.nth(0)).toContainText('40分');
  await expect(subjectRows.nth(1)).toContainText('日本史');
  await expect(subjectRows.nth(1)).toContainText('35分');

  const dayButtons = page.locator('.weekly-adventure-day');
  await expect(dayButtons).toHaveCount(7);
  const today = await page.evaluate(() => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  });
  await page.getByRole('button', { name: new RegExp(today) }).click();
  await expect(page.locator('#calendar')).toHaveClass(/active/);
});
