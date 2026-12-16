const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const path = require('node:path');

test.beforeEach(async ({ page }) => {
  await page.route('https://**/*', route => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('aster-tutorial-complete', '1');
    localStorage.setItem('aster-tutorial-seen', '1');
  });
});

async function createStudyRecord(page, content = 'ブラウザ回帰テスト') {
  await page.evaluate(() => go('record'));
  await expect(page.locator('#rDate')).toBeVisible();
  const today = await page.evaluate(() => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  });
  await page.locator('#rDate').fill(today);
  const firstSubject = await page.locator('#rSubject option').evaluateAll(options =>
    options.find(option => !option.disabled && option.value)?.value
  );
  expect(firstSubject).toBeTruthy();
  await page.locator('#rSubject').selectOption(firstSubject);
  await page.locator('#rContent').fill(content);
  await page.locator('#rMinutes').fill('45');
  await page.locator('#recordForm button[type="submit"]').click();
  await expect(page.locator('#recordList')).toContainText(content);
}

test('study record survives a full browser reload', async ({ page }) => {
  await page.goto('/');
  await createStudyRecord(page);

  const storedBeforeReload = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1')));
  expect(storedBeforeReload.records).toHaveLength(1);
  expect(storedBeforeReload.records[0].minutes).toBe(45);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.evaluate(() => go('record'));
  await expect(page.locator('#recordList')).toContainText('ブラウザ回帰テスト');
  const storedAfterReload = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1')));
  expect(storedAfterReload.records[0].id).toBe(storedBeforeReload.records[0].id);
});

test('JSON backup exports and restores a saved study record', async ({ page }) => {
  await page.goto('/');
  await createStudyRecord(page, 'バックアップ往復テスト');
  await page.evaluate(() => go('settings'));

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportBackup').click();
  const download = await downloadPromise;
  const backupPath = path.join(test.info().outputDir, download.suggestedFilename());
  await download.saveAs(backupPath);
  const backup = JSON.parse(await fs.readFile(backupPath, 'utf8'));
  expect(backup.records).toHaveLength(1);
  expect(backup.records[0].content).toBe('バックアップ往復テスト');

  await page.evaluate(() => localStorage.removeItem('aster-data-v1'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.evaluate(() => go('settings'));
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#importFile').setInputFiles(backupPath);
  await expect(page.locator('#toast')).toContainText('バックアップを安全に復元したよ', { timeout: 5000 });
  await page.evaluate(() => go('record'));
  await expect(page.locator('#recordList')).toContainText('バックアップ往復テスト');
});

test('malformed backup is rejected without replacing the current local dataset', async ({ page }) => {
  await page.goto('/');
  await createStudyRecord(page, '保護対象の既存記録');
  await page.evaluate(() => go('settings'));

  const invalidBackup = {
    records: [{ id: 'broken-record', date: 'not-a-date', subject: '数学', content: '壊れた記録', minutes: 45 }],
    reports: [],
    bosses: []
  };
  await page.locator('#importFile').setInputFiles({
    name: 'invalid-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(invalidBackup))
  });
  await expect(page.locator('#toast')).toContainText('復元できないファイル', { timeout: 5000 });

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1')));
  expect(stored.records).toHaveLength(1);
  expect(stored.records[0].content).toBe('保護対象の既存記録');
  await page.evaluate(() => go('record'));
  await expect(page.locator('#recordList')).toContainText('保護対象の既存記録');
});
