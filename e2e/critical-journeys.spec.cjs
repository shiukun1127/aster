const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const JSZip = require('jszip');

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
  await expect.poll(() => page.evaluate(() => typeof window.JSZip)).toBe('function');
  await expect(page.locator('.brand').first()).toHaveText('ASTER');
  await expect(page.locator('.aster-v4-bottom button[aria-label="記録"]:visible')).toBeVisible();
  await expect(page.locator('#recordForm')).toHaveCount(1);

  // The record page initializes the review scheduler during startup. Exercise
  // its filter handlers so initialization regressions are caught in Chromium.
  await page.locator('.aster-v4-bottom button[aria-label="記録"]:visible').click();
  await expect(page.locator('#reviewPlanner')).toBeVisible();
  await expect(page.locator('[data-review-filter="due"]')).toHaveClass(/active/);
  await page.locator('[data-review-filter="all"]').click();
  await expect(page.locator('[data-review-filter="all"]')).toHaveClass(/active/);
  await page.locator('[data-review-filter="due"]').click();
  await expect(page.locator('[data-review-filter="due"]')).toHaveClass(/active/);

  expect(pageErrors).toEqual([]);
});


test('the approved prologue plays in the app and records the existing chapter read key', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('map'));
  const prologue = page.locator('#storyChapters [data-action="openStory"][data-id="prologue"]');
  await expect(prologue).toBeVisible();
  await prologue.click();

  await expect(page.locator('#storyModal')).toHaveClass(/show/);
  await expect(page.locator('#storyTitle')).toHaveText('第一章 はじまりの村');
  await expect(page.locator('#storyText')).toContainText('星色のローブをまとった魔法使い――リリア');
  await expect(page.locator('#storyText')).toContainText('王立図書館の司書ミラ');
  await expect(page.locator('#storyText')).toContainText('星の少ない夜に始まった旅');

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(stored.storyRead).toContain('prologue');
  await page.locator('#storyModal .story-book button').click();
  await expect(page.locator('#storyModal')).not.toHaveClass(/show/);
});

test('the active Home dialogue button cycles through distinct selected-companion moments', async ({ page }) => {
  await page.goto('/');
  const speaker = page.locator('.aster-v4-dialogue > b');
  const dialogue = page.locator('#asterHomeDialogue');
  const talk = page.getByRole('button', { name: '仲間の会話を聞く' });
  await expect(speaker).toHaveText('リリア');
  const lines = new Set();
  for (let i = 0; i < 4; i += 1) {
    await talk.click();
    await expect(speaker).toHaveText('リリア');
    await expect(dialogue).toContainText('「');
    lines.add((await dialogue.textContent()).trim());
  }
  expect(lines.size).toBeGreaterThanOrEqual(3);
});

test('Lilia first meeting is playable, branches are remembered, and canonical study data stays isolated', async ({ page }) => {
  await page.goto('/');
  const coreBefore = await page.evaluate(() => localStorage.getItem('aster-data-v1'));
  await expect(page.locator('#liliaPrologueOpen')).toBeVisible();
  await page.locator('#liliaPrologueOpen').click();

  const modal = page.locator('#liliaPrologueModal');
  await expect(modal).toHaveClass(/show/);
  await expect(page.locator('#liliaPrologueTitle')).toHaveText('星図の空白と、最初の出会い');
  await expect(page.locator('#liliaPrologueChoices button')).toHaveCount(2);
  await page.locator('[data-lilia-first="ask"]').click();
  await expect(page.locator('#liliaPrologueText')).toContainText('北の空でいちばん明るい星');
  const firstMemory = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-lilia-prologue-memory-v1')));
  expect(firstMemory.firstChoice).toBe('ask');
  expect(firstMemory.stage).toBe('firstResponse');

  // A mid-story reload must resume from the persisted branch response.
  await page.reload();
  await page.locator('#liliaPrologueOpen').click();
  await expect(page.locator('#liliaPrologueTitle')).toHaveText('リリアの星図');
  await expect(page.locator('#liliaPrologueText')).toContainText('北の空でいちばん明るい星');

  await page.locator('[data-lilia-next="route"]').click();
  await expect(page.locator('#liliaPrologueChoices button')).toHaveCount(2);
  await page.locator('[data-lilia-route="river"]').click();
  await expect(page.locator('#liliaPrologueText')).toContainText('ナギ');
  const routeMemory = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-lilia-prologue-memory-v1')));
  expect(routeMemory.routeChoice).toBe('river');
  expect(routeMemory.stage).toBe('routeResponse');

  await page.locator('[data-lilia-next="ending"]').click();
  await expect(page.locator('#liliaPrologueTitle')).toHaveText('旅のはじまり');
  const completed = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-lilia-prologue-memory-v1')));
  expect(completed.completedAt).toBeTruthy();
  await page.locator('[data-lilia-finish]').click();
  await expect(modal).not.toHaveClass(/show/);
  await expect(page.locator('#liliaPrologueMemory')).toContainText('川沿いの小道');
  await expect(page.locator('#asterHomeDialogue')).toContainText('川沿いの星');
  expect(await page.evaluate(() => localStorage.getItem('aster-data-v1'))).toBe(coreBefore);

  await page.reload();
  await expect(page.locator('#liliaPrologueMemory')).toContainText('川沿いの小道');
  await expect(page.locator('#asterHomeDialogue')).toContainText('川沿いの星');
});

test('Lilia alternate choices connect to the existing canonical prologue reader', async ({ page }) => {
  await page.goto('/');
  await page.locator('#liliaPrologueOpen').click();
  await page.locator('[data-lilia-first="greet"]').click();
  await expect(page.locator('#liliaPrologueText')).toContainText('わたしはリリア');
  await page.locator('[data-lilia-next="route"]').click();
  await page.locator('[data-lilia-route="lamp"]').click();
  await expect(page.locator('#liliaPrologueText')).toContainText('カイル');
  await page.locator('[data-lilia-next="ending"]').click();
  await page.locator('[data-lilia-full]').click();

  await expect(page.locator('#liliaPrologueModal')).not.toHaveClass(/show/);
  await expect(page.locator('#storyModal')).toHaveClass(/show/);
  await expect(page.locator('#storyTitle')).toHaveText('第一章 はじまりの村');
  await expect(page.locator('#storyText')).toContainText('星色のローブをまとった魔法使い――リリア');
  const canonical = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(canonical.storyRead).toContain('prologue');
  const memory = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-lilia-prologue-memory-v1')));
  expect(memory.firstChoice).toBe('greet');
  expect(memory.routeChoice).toBe('lamp');
  expect(memory.completedAt).toBeTruthy();
});

test('Lilia first-meeting dialog traps focus, closes with Escape, and restores the Home opener', async ({ page }) => {
  await page.goto('/');
  const opener = page.locator('#liliaPrologueOpen');
  await opener.click();
  const modal = page.locator('#liliaPrologueModal');
  await expect(modal).toHaveClass(/show/);
  await expect(page.locator('#liliaPrologueTitle')).toBeFocused();

  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('[data-lilia-first="greet"]')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('.lilia-prologue-close')).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(modal).not.toHaveClass(/show/);
  await expect(opener).toBeFocused();
});

test('Lilia story does not advance when its auxiliary memory cannot be saved', async ({ page }) => {
  await page.addInitScript(() => {
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'aster-lilia-prologue-memory-v1') throw new Error('simulated auxiliary storage failure');
      return originalSetItem.call(this, key, value);
    };
  });
  await page.goto('/');
  await page.locator('#liliaPrologueOpen').click();
  await page.locator('[data-lilia-first="greet"]').click();
  await expect(page.locator('#liliaPrologueChoices button')).toHaveCount(2);
  await expect(page.locator('#liliaPrologueText')).toContainText('北の空にあるはずの星');
  expect(await page.evaluate(() => localStorage.getItem('aster-lilia-prologue-memory-v1'))).toBeNull();
});

test('a study record survives a real browser reload', async ({ page }) => {
  await page.goto('/');
  await page.locator('.aster-v4-bottom button[aria-label="記録"]:visible').click();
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
  await page.locator('.aster-v4-bottom button[aria-label="記録"]:visible').click();
  await expect(page.locator('#recordList')).toContainText('E2E persistence check');
  const savedAfterReload = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(savedAfterReload.records).toHaveLength(1);
  expect(savedAfterReload.records[0].content).toBe('E2E persistence check');
});

test('a saved record can be edited and deleted', async ({ page }) => {
  await page.goto('/');
  await page.locator('.aster-v4-bottom button[aria-label="記録"]:visible').click();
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


test('hostile backup identifiers stay inert when rendered into record actions', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('settings'));

  const hostileId = "record');window.__asterInjected=1;//";
  const backup = {
    records: [{
      id: hostileId,
      date: '2026-12-13',
      subject: '英語',
      content: 'Hostile identifier browser check',
      minutes: 25,
      memo: '',
      difficulty: 'normal'
    }],
    reports: [],
    bosses: []
  };

  page.once('dialog', dialog => dialog.accept());
  await page.locator('#importFile').setInputFiles({
    name: 'hostile-id-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup))
  });

  await page.evaluate(() => go('record'));
  const edit = page.locator('#recordList [data-action="editRecord"]');
  await expect(edit).toBeVisible();
  await expect(edit).not.toHaveAttribute('onclick', /.+/);
  await expect(edit).toHaveAttribute('data-id', hostileId);

  await edit.click();
  const injected = await page.evaluate(() => window.__asterInjected === 1);
  expect(injected).toBe(false);
  await expect(page.locator('#rContent')).toHaveValue('Hostile identifier browser check');

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(stored.records[0].id).toBe(hostileId);
});


test('a failed localStorage write rolls back a new study record in the live browser', async ({ page }) => {
  await page.goto('/');
  await page.locator('.aster-v4-bottom button[aria-label="記録"]:visible').click();
  await page.locator('#rDate').fill('2026-12-13');
  await page.locator('#rSubject').selectOption({ label: '数学' });
  await page.locator('#rContent').fill('Quota failure must not commit');
  await page.locator('#rMinutes').fill('35');

  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'aster-data-v1') throw new DOMException('quota exceeded', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });

  await page.locator('#saveRecord').click();
  await expect(page.locator('#rContent')).toHaveValue('Quota failure must not commit');
  await expect(page.locator('#recordList')).not.toContainText('Quota failure must not commit');
  const raw = await page.evaluate(() => localStorage.getItem('aster-data-v1'));
  expect(raw).toBeNull();
});

test('a stale second tab cannot overwrite data saved by the first tab', async ({ page }) => {
  await page.goto('/');
  const second = await page.context().newPage();
  await second.addInitScript(() => {
    localStorage.setItem('aster-tutorial-complete', '1');
    localStorage.setItem('aster-tutorial-seen', '1');
  });
  await second.route('https://**/*', route => route.abort());
  await second.goto('/');

  await page.locator('.aster-v4-bottom button[aria-label="記録"]:visible').click();
  await page.locator('#rDate').fill('2026-12-13');
  await page.locator('#rSubject').selectOption({ label: '英語' });
  await page.locator('#rContent').fill('First tab committed');
  await page.locator('#rMinutes').fill('40');
  await page.locator('#saveRecord').click();
  await expect(page.locator('#recordList')).toContainText('First tab committed');

  await expect(second.locator('#storageSafetyNotice')).toBeVisible();
  await second.locator('.aster-v4-bottom button[aria-label="記録"]:visible').click();
  await second.locator('#rDate').fill('2026-12-13');
  await second.locator('#rSubject').selectOption({ label: '数学' });
  await second.locator('#rContent').fill('Stale tab must not overwrite');
  await second.locator('#rMinutes').fill('55');
  await second.locator('#saveRecord').click();

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(stored.records).toHaveLength(1);
  expect(stored.records[0].content).toBe('First tab committed');
  await page.reload();
  await page.locator('.aster-v4-bottom button[aria-label="記録"]:visible').click();
  await expect(page.locator('#recordList')).toContainText('First tab committed');
  await expect(page.locator('#recordList')).not.toContainText('Stale tab must not overwrite');
  await second.close();
});

test('an invalid JSON backup leaves the existing browser data untouched', async ({ page }) => {
  await page.goto('/');
  await page.locator('.aster-v4-bottom button[aria-label="記録"]:visible').click();
  await page.locator('#rDate').fill('2026-12-13');
  await page.locator('#rSubject').selectOption({ label: '英語' });
  await page.locator('#rContent').fill('Keep this existing record');
  await page.locator('#rMinutes').fill('30');
  await page.locator('#saveRecord').click();

  const before = await page.evaluate(() => localStorage.getItem('aster-data-v1'));
  await page.evaluate(() => go('settings'));
  await page.locator('#importFile').setInputFiles({
    name: 'invalid-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      records: [{ id: 'duplicate', date: '2026-12-13', subject: '英語', content: 'A', minutes: 30 },
                { id: 'duplicate', date: '2026-12-13', subject: '英語', content: 'B', minutes: 30 }],
      reports: [],
      bosses: []
    }))
  });
  const after = await page.evaluate(() => localStorage.getItem('aster-data-v1'));
  expect(after).toBe(before);
});


test('JSON backup downloads a verified file that contains the saved record', async ({ page }) => {
  await page.goto('/');
  await page.locator('.aster-v4-bottom button[aria-label="記録"]:visible').click();
  await page.locator('#rDate').fill('2026-12-13');
  await page.locator('#rSubject').selectOption({ label: '日本史' });
  await page.locator('#rContent').fill('Verified JSON export');
  await page.locator('#rMinutes').fill('50');
  await page.locator('#saveRecord').click();

  await page.evaluate(() => go('settings'));
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportBackup').click();
  const download = await downloadPromise;
  const bytes = await fs.promises.readFile(await download.path());
  const backup = JSON.parse(bytes.toString('utf8'));
  expect(download.suggestedFilename()).toMatch(/^aster-backup-\d{4}-\d{2}-\d{2}\.json$/);
  expect(backup.records).toHaveLength(1);
  expect(backup.records[0].content).toBe('Verified JSON export');
  await expect(page.locator('#backupExportStatus')).toContainText('内容検証済み');
});

test('a real photo ZIP imports into IndexedDB and exports with verified contents', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('settings'));

  const imageBytes = Buffer.from('ASTER photo archive browser verification');
  const sourceZip = new JSZip();
  sourceZip.file('trip/one.jpg', imageBytes);
  const sourceBuffer = await sourceZip.generateAsync({ type: 'nodebuffer' });

  await page.locator('#photoZip').setInputFiles({
    name: 'aster-photos-import.zip',
    mimeType: 'application/zip',
    buffer: sourceBuffer
  });
  await page.locator('#importPhotos').click();
  await expect(page.locator('#photoImportStatus')).toContainText('1枚を追加したよ。合計 1枚');

  const names = await page.evaluate(async () => {
    await openPhotoDB();
    return await new Promise(resolve => {
      const request = photoTransaction().getAll();
      request.onsuccess = () => resolve(request.result.map(item => item.name));
    });
  });
  expect(names).toEqual(['trip/one.jpg']);

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportPhotos').click();
  const download = await downloadPromise;
  const exportedBytes = await fs.promises.readFile(await download.path());
  const exportedZip = await JSZip.loadAsync(exportedBytes, { checkCRC32: true });
  const exportedNames = Object.values(exportedZip.files).filter(file => !file.dir).map(file => file.name);
  expect(exportedNames).toEqual(['trip/one.jpg']);
  expect(await exportedZip.file('trip/one.jpg').async('nodebuffer')).toEqual(imageBytes);
  await expect(page.locator('#photoImportStatus')).toContainText('ZIP検証済み');
});


test('offline reload keeps local JSZip available and photo ZIP import/export functional', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#home')).toHaveClass(/active/);
  await expect.poll(() => page.evaluate(() => typeof window.JSZip)).toBe('function');

  await page.evaluate(() => go('settings'));
  const imageBytes = Buffer.from('ASTER offline photo archive verification');
  const sourceZip = new JSZip();
  sourceZip.file('offline/one.jpg', imageBytes);
  await page.locator('#photoZip').setInputFiles({
    name: 'aster-offline-photos.zip',
    mimeType: 'application/zip',
    buffer: await sourceZip.generateAsync({ type: 'nodebuffer' })
  });
  await page.locator('#importPhotos').click();
  await expect(page.locator('#photoImportStatus')).toContainText('1枚を追加したよ。合計 1枚');

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportPhotos').click();
  const download = await downloadPromise;
  const bytes = await fs.promises.readFile(await download.path());
  const exported = await JSZip.loadAsync(bytes, { checkCRC32: true });
  expect(Object.values(exported.files).filter(file => !file.dir).map(file => file.name)).toEqual(['offline/one.jpg']);
  expect(await exported.file('offline/one.jpg').async('nodebuffer')).toEqual(imageBytes);
});

test('a failed IndexedDB photo import transaction preserves the existing archive', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('settings'));

  const firstZip = new JSZip();
  firstZip.file('existing.jpg', Buffer.from('existing photo'));
  await page.locator('#photoZip').setInputFiles({
    name: 'existing.zip',
    mimeType: 'application/zip',
    buffer: await firstZip.generateAsync({ type: 'nodebuffer' })
  });
  await page.locator('#importPhotos').click();
  await expect(page.locator('#photoImportStatus')).toContainText('1枚を追加したよ。合計 1枚');

  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (storeNames, mode, options) {
      const transaction = original.call(this, storeNames, mode, options);
      if (mode === 'readwrite') queueMicrotask(() => {
        try { transaction.abort(); } catch (_) {}
      });
      return transaction;
    };
  });

  const secondZip = new JSZip();
  secondZip.file('new.jpg', Buffer.from('new photo'));
  await page.locator('#photoZip').setInputFiles({
    name: 'new.zip',
    mimeType: 'application/zip',
    buffer: await secondZip.generateAsync({ type: 'nodebuffer' })
  });
  await page.locator('#importPhotos').click();
  await expect(page.locator('#photoImportStatus')).toContainText('読み込みに失敗したよ');

  const names = await page.evaluate(async () => {
    await openPhotoDB();
    return await new Promise(resolve => {
      const request = photoTransaction().getAll();
      request.onsuccess = () => resolve(request.result.map(item => item.name));
    });
  });
  expect(names).toEqual(['existing.jpg']);
});


test('a valid JSON backup round-trips through export and restore without losing records', async ({ page }) => {
  await page.goto('/');
  await page.locator('.aster-v4-bottom button[aria-label="記録"]:visible').click();
  await page.locator('#rDate').fill('2026-12-13');
  await page.locator('#rSubject').selectOption({ label: '英語' });
  await page.locator('#rContent').fill('JSON round-trip verification');
  await page.locator('#rMinutes').fill('45');
  await page.locator('#saveRecord').click();

  await page.evaluate(() => go('settings'));
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportBackup').click();
  const download = await downloadPromise;
  const backupBytes = await fs.promises.readFile(await download.path());
  const backup = JSON.parse(backupBytes.toString('utf8'));
  expect(backup.records).toHaveLength(1);
  expect(backup.records[0].content).toBe('JSON round-trip verification');

  await page.evaluate(() => localStorage.removeItem('aster-data-v1'));
  await page.reload();
  await page.evaluate(() => go('settings'));
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#importFile').setInputFiles({
    name: 'aster-round-trip.json',
    mimeType: 'application/json',
    buffer: backupBytes
  });
  await expect(page.locator('#toast')).toContainText('バックアップを安全に復元したよ');

  await page.evaluate(() => go('record'));
  await expect(page.locator('#recordList')).toContainText('JSON round-trip verification');
  const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(restored.records).toHaveLength(1);
  expect(restored.records[0].content).toBe('JSON round-trip verification');
});


test('saving a study session linked from the daily plan completes that task and updates quest progress', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('record'));
  const today = await page.evaluate(() => new Date().toISOString().slice(0, 10));
  await page.locator('#taskDate').fill(today);
  await page.locator('#taskSubject').selectOption({ label: '数学' });
  await page.locator('#taskTitle').fill('数学Ⅱ 微分の例題');
  await page.locator('#taskMinutes').fill('30');
  await page.locator('#studyTaskForm button[type="submit"]').click();
  await expect(page.locator('#studyTaskList')).toContainText('数学Ⅱ 微分の例題');

  const taskId = await page.locator('#studyTaskList [data-action="recordStudyTask"]').getAttribute('data-id');
  await page.locator('#studyTaskList [data-action="recordStudyTask"]').click();
  await expect(page.locator('#recordStudyTaskId')).toHaveValue(taskId);
  await page.locator('#rMinutes').fill('25');
  await page.locator('#saveRecord').click();

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(stored.records).toHaveLength(1);
  expect(stored.records[0].content).toBe('数学Ⅱ 微分の例題');
  expect(stored.studyTasks[0].done).toBe(true);
  expect(stored.studyTasks[0].completedAt).toBeTruthy();
  await page.evaluate(() => go('quest'));
  await expect(page.locator('#dailyQuests')).toContainText('達成');
});



test('a plan-linked focus timer restores its task association after a browser reload', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('record'));
  const today = await page.evaluate(() => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  });
  await page.locator('#taskDate').fill(today);
  await page.locator('#taskSubject').selectOption({ label: '数学' });
  await page.locator('#taskTitle').fill('タイマー再読込テスト');
  await page.locator('#taskMinutes').fill('30');
  await page.locator('#studyTaskForm button[type="submit"]').click();

  const taskId = await page.locator('#studyTaskList [data-action="recordStudyTask"]').getAttribute('data-id');
  await page.locator('#studyTaskList [data-action="recordStudyTask"]').click();
  await page.locator('#timerStart').click();
  await expect(page.locator('#timerState')).toHaveText('計測中');

  // Advance the persisted timestamp deterministically; the browser reload must
  // restore both the elapsed session and its plan-task association.
  await page.evaluate(() => {
    const key = 'aster-focus-timer-v1';
    const timer = JSON.parse(localStorage.getItem(key));
    timer.startedAt = Date.now() - 65000;
    localStorage.setItem(key, JSON.stringify(timer));
  });
  await page.reload();
  await page.evaluate(() => go('record'));
  await expect(page.locator('#timerState')).toHaveText('一時停止');
  await expect(page.locator('#timerFinish')).toBeEnabled();
  await page.locator('#timerFinish').click();

  await expect(page.locator('#recordStudyTaskId')).toHaveValue(taskId);
  await expect(page.locator('#rContent')).toHaveValue('タイマー再読込テスト');
  await expect(page.locator('#rSubject')).toHaveValue('数学');
  await page.locator('#saveRecord').click();

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(stored.records).toHaveLength(1);
  expect(stored.records[0].content).toBe('タイマー再読込テスト');
  expect(stored.records[0].minutes).toBeGreaterThanOrEqual(1);
  expect(stored.studyTasks[0]).toMatchObject({ id: taskId, done: true });
  expect(stored.studyTasks[0].completedAt).toBeTruthy();
  await page.evaluate(() => go('quest'));
  await expect(page.locator('#dailyQuests')).toContainText('達成');
});


test('a failed save for a plan-linked study record preserves both the record list and task state', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const pad = value => String(value).padStart(2, '0');
    const now = new Date();
    const today = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join('-');
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [], reports: [], bosses: [],
      studyTasks: [{ id: 'linked-rollback-task', date: today, subject: '数学', title: '保存失敗の確認', minutes: 25, done: false }]
    }));
  });
  await page.reload();
  await page.evaluate(() => go('record'));
  await page.locator('#studyTaskList [data-action="recordStudyTask"]').click();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'aster-data-v1') throw new DOMException('quota exceeded', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await page.locator('#saveRecord').click();
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(state.records).toEqual([]);
  expect(state.studyTasks[0]).toMatchObject({ id: 'linked-rollback-task', done: false });
  expect(state.studyTasks[0].completedAt).toBeUndefined();
});


test('practice result capture stores validated unit evidence and refreshes Home recommendations', async ({ page }) => {
  await page.addInitScript(() => {
    const now = new Date();
    const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [], reports: [], bosses: [], studyTasks: [], reviews: [],
      practiceEvents: [],
      curricula: [{
        id: 'math-book', subject: '数学', name: '青チャート 数学II',
        units: [{ id: 'diff-unit', name: '微分', done: false }]
      }]
    }));
  });
  await page.goto('/');
  await page.evaluate(() => go('record'));
  await page.locator('#practiceUnitRef').selectOption('math-book|diff-unit');
  await expect(page.locator('#practiceSubject')).toHaveValue('数学');
  await page.locator('#practiceQuestionCount').fill('10');
  await page.locator('#practiceCorrectCount').fill('2');
  await page.locator('#practiceRetryCount').fill('1');
  await page.locator('#practiceHintCount').fill('0');
  await page.locator('#practiceEvidenceForm').getByRole('button', { name: '演習結果を保存' }).click();

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(stored.practiceEvents).toHaveLength(1);
  expect(stored.practiceEvents[0]).toMatchObject({
    subject: '数学', questionCount: 10, correctCount: 2, retryCount: 1,
    curriculumRefs: [{ curriculumId: 'math-book', unitId: 'diff-unit', curriculumName: '青チャート 数学II', unitName: '微分' }],
    unitBreakdown: [{ curriculumId: 'math-book', unitId: 'diff-unit', questionCount: 10, correctCount: 2 }]
  });
  await expect(page.locator('#practiceEvidenceList')).toContainText('2/10問');
  await page.evaluate(() => go('home'));
  await expect(page.locator('#homeV4Recommendations')).toBeVisible();
  await expect(page.locator('#homeV4Recommendations')).toContainText('微分');
});

test('weekly learning report counts review completions by history date, not only current due date', async ({ page }) => {
  await page.addInitScript(() => {
    const dateAt = offset => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    };
    const today = dateAt(0);
    const nextWeek = dateAt(7);
    const lastWeek = dateAt(-8);
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [], reports: [], bosses: [], studyTasks: [],
      reviews: [
        {
          id: 'review-completed-this-week', subject: '数学', title: '今週実施した復習',
          dueDate: nextWeek, step: 1, completed: false,
          history: [{ date: today, dueDate: today }]
        },
        {
          id: 'review-due-this-week', subject: '英語', title: '今週期限の復習',
          dueDate: today, step: 0, completed: false, history: []
        },
        {
          id: 'review-completed-last-week', subject: '国語', title: '先週実施した復習',
          dueDate: nextWeek, step: 1, completed: false,
          history: [{ date: lastWeek, dueDate: lastWeek }]
        }
      ]
    }));
  });
  await page.goto('/');
  await page.evaluate(() => go('report'));
  await expect(page.locator('#weeklyReport')).toContainText('復習実施 1回');
  await expect(page.locator('#weeklyReport')).toContainText('期間内の復習予定 1件');
});


test('completing a legacy review without history records it and refreshes Home and weekly report', async ({ page }) => {
  const today = await page.evaluate(() => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  });
  await page.addInitScript((date) => {
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [], reports: [], bosses: [], studyTasks: [],
      reviews: [{
        id: 'legacy-review', subject: '数学', title: '履歴未設定の復習',
        dueDate: date, step: 0, completed: false
      }]
    }));
  }, today);
  await page.goto('/');
  await expect(page.locator('#homeV4Recommendations')).toContainText('履歴未設定の復習');
  await page.evaluate(() => go('record'));
  await page.locator('[data-action="completeReview"][data-id="legacy-review"]').click();

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(stored.reviews[0].history).toHaveLength(1);
  expect(stored.reviews[0].history[0]).toMatchObject({ date: today, dueDate: today });
  expect(stored.reviews[0]).toMatchObject({ step: 1, completed: false });
  await expect(page.locator('#homeV4Recommendations')).not.toContainText('履歴未設定の復習');

  await page.evaluate(() => go('report'));
  await expect(page.locator('#weeklyReport')).toContainText('復習実施 1回');
});

test('a failed review completion save restores a legacy review without adding history', async ({ page }) => {
  await page.addInitScript(() => {
    const d = new Date();
    const today = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [], reports: [], bosses: [], studyTasks: [],
      reviews: [{
        id: 'legacy-review-rollback', subject: '英語', title: '保存失敗する復習',
        dueDate: today, step: 0, completed: false
      }]
    }));
  });
  await page.goto('/');
  await page.evaluate(() => go('record'));
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'aster-data-v1') throw new DOMException('quota exceeded', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await page.locator('[data-action="completeReview"][data-id="legacy-review-rollback"]').click();

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(stored.reviews[0]).toMatchObject({ step: 0, completed: false });
  expect(stored.reviews[0].history).toBeUndefined();
  await expect(page.locator('#reviewPlanner')).toContainText('保存失敗する復習');
});


test('a failed practice-evidence save leaves the evidence log and active Home recommendation unchanged', async ({ page }) => {
  await page.addInitScript(() => {
    const now = new Date();
    const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [], reports: [], bosses: [], studyTasks: [], reviews: [],
      practiceEvents: [],
      curricula: [{
        id: 'math-book', subject: '数学', name: '青チャート 数学II',
        units: [{ id: 'diff-unit', name: '微分' }]
      }]
    }));
  });
  await page.goto('/');
  await page.evaluate(() => go('record'));
  await page.locator('#practiceUnitRef').selectOption('math-book|diff-unit');
  await page.locator('#practiceQuestionCount').fill('10');
  await page.locator('#practiceCorrectCount').fill('2');
  await page.locator('#practiceRetryCount').fill('1');
  await page.locator('#practiceHintCount').fill('0');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'aster-data-v1') throw new DOMException('quota exceeded', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await page.locator('#practiceEvidenceForm').getByRole('button', { name: '演習結果を保存' }).click();

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(stored.practiceEvents).toEqual([]);
  await expect(page.locator('#practiceSessionCount')).toHaveText('0件');
  await page.evaluate(() => go('home'));
  await expect(page.locator('#homeV4Recommendations')).toBeVisible();
  await expect(page.locator('#homeV4Recommendations')).toContainText('演習や復習を記録すると');
  await expect(page.locator('#homeV4Recommendations')).not.toContainText('微分');
});


test('Home v4 shows read-only due-review recommendations and adds a chosen item exactly once', async ({ page }) => {
  await page.addInitScript(() => {
    const now = new Date();
    const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [], reports: [], studyTasks: [], bosses: [], reviews: [{
        id: 'home-review-1', subject: '数学', title: '微分の基本問題', dueDate: today,
        completed: false, step: 0, history: []
      }]
    }));
  });

  await page.goto('/');
  const recommendation = page.locator('#homeV4Recommendations');
  await expect(recommendation).toContainText('微分の基本問題');

  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}').studyTasks);
  expect(before).toEqual([]);

  const add = recommendation.getByRole('button', { name: '今日の計画に追加' });
  await expect(add).toBeVisible();
  await add.click();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(saved.studyTasks).toHaveLength(1);
  expect(saved.studyTasks[0]).toMatchObject({
    subject: '数学',
    title: '微分の基本問題',
    minutes: 25,
    done: false
  });

  await expect(recommendation).toContainText('演習や復習を記録すると');
  await page.evaluate(() => addHomeLearningRecommendation(0));
  const afterDuplicateAttempt = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}').studyTasks);
  expect(afterDuplicateAttempt).toHaveLength(1);
});

test('a failed save while adding a Home v4 recommendation leaves the existing plan untouched', async ({ page }) => {
  await page.addInitScript(() => {
    const now = new Date();
    const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [], reports: [], studyTasks: [{ id: 'keep-task', date: today, subject: '英語', title: '既存の予定', minutes: 20, done: false }],
      bosses: [], reviews: [{ id: 'review-failure', subject: '数学', title: '復習の保存失敗確認', dueDate: today, completed: false, step: 0, history: [] }]
    }));
  });
  await page.goto('/');
  await page.evaluate(() => go('home'));
  const recommendation = page.locator('#homeV4Recommendations');
  await expect(recommendation).toContainText('復習の保存失敗確認');
  const add = recommendation.getByRole('button', { name: '今日の計画に追加' });
  await expect(add).toBeVisible();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'aster-data-v1') throw new DOMException('quota exceeded', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await add.click();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(stored.studyTasks).toHaveLength(1);
  expect(stored.studyTasks[0].id).toBe('keep-task');
  await expect(recommendation).toContainText('復習の保存失敗確認');
});


test('home task and review actions keep hostile persisted IDs inert', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const pad = value => String(value).padStart(2, '0');
    const now = new Date();
    const today = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join('-');
    const state = JSON.parse(localStorage.getItem('aster-data-v1') || '{}');
    state.studyTasks = [{
      id: 'task" onclick="window.__asterInjected=1', date: today, subject: '英語',
      title: 'Home task hostile ID', minutes: 25, done: false, createdAt: now.toISOString()
    }];
    state.reviews = [{
      id: 'review" onclick="window.__asterInjected=2', subject: '英語',
      title: 'Home review hostile ID', dueDate: today, step: 0,
      completed: false, createdAt: now.toISOString(), history: []
    }];
    localStorage.setItem('aster-data-v1', JSON.stringify(state));
  });
  await page.reload();
  await page.evaluate(() => go('home'));

  const task = page.locator('#homeCommandTasks input[data-action="toggleStudyTask"]');
  const review = page.locator('#homeCommandReviews button[data-action="completeHomeReview"]');
  await expect(task).toHaveCount(1);
  await expect(review).toHaveCount(1);
  expect(await task.evaluate(el => el.getAttributeNames().filter(name => name.toLowerCase().startsWith('on')))).toEqual([]);
  expect(await review.evaluate(el => el.getAttributeNames().filter(name => name.toLowerCase().startsWith('on')))).toEqual([]);

  // The dashboard checkbox is visually hidden and styled through its label.
  // Trigger the native checkbox click so the delegated data-action handler is exercised.
  await task.evaluate(el => el.click());
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1')).studyTasks[0].done)).toBe(true);
  // The review action can be visually hidden by the dashboard layout; invoke its native click
  // while retaining the real delegated click handler and hostile-ID regression coverage.
  await review.evaluate(el => el.click());
  await expect.poll(() => page.evaluate(() => {
    const review = JSON.parse(localStorage.getItem('aster-data-v1')).reviews[0];
    return { step: review.step, completed: review.completed, historyLength: review.history.length, dueDate: review.dueDate };
  })).toMatchObject({ step: 1, completed: false, historyLength: 1 });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1')).reviews[0].dueDate > new Date().toISOString().slice(0, 10))).toBe(true);
  expect(await page.evaluate(() => window.__asterInjected || null)).toBeNull();
});


test('home recommendation carries unit evidence into the plan and cools down after adding', async ({ page }) => {
  await page.addInitScript(() => {
    const now = new Date();
    const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [], reports: [], bosses: [], studyTasks: [], reviews: [], mockTargets: {},
      practiceEvents: [{
        id: 'home-recommendation-evidence',
        date: today,
        occurredAt: today + 'T09:15:30.000Z',
        subject: '英語',
        questionCount: 10,
        correctCount: 3,
        retryCount: 1,
        hintCount: 0,
        curriculumRefs: [{
          curriculumId: 'english-book',
          unitId: 'relative-clause',
          curriculumName: '英語長文',
          unitName: '関係詞'
        }],
        unitBreakdown: [{
          curriculumId: 'english-book',
          unitId: 'relative-clause',
          questionCount: 10,
          correctCount: 3
        }]
      }]
    }));
  });

  await page.goto('/');
  const recommendations = page.locator('#homeV4Recommendations');
  await expect(recommendations).toContainText('英語長文：関係詞の演習');
  await recommendations.getByRole('button', { name: '今日の計画に追加' }).click();

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(stored.studyTasks).toHaveLength(1);
  expect(stored.studyTasks[0]).toMatchObject({
    subject: '英語',
    title: '英語長文：関係詞の演習',
    recommendationSource: 'practice',
    curriculumRefs: [{ curriculumId: 'english-book', unitId: 'relative-clause' }],
    evidence: { type: 'practice-accuracy', questionCount: 10, correctCount: 3 },
    recommendationReasons: expect.arrayContaining([expect.stringMatching(/正答率/)])
  });
  await expect(recommendations).toContainText('演習や復習を記録すると');
  await page.reload();
  await expect(page.locator('#homeV4Recommendations')).toContainText('演習や復習を記録すると');
});


test('home recommendation explains an improving unit and the subject mock-goal gap', async ({ page }) => {
  await page.addInitScript(() => {
    const formatDate = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    const now = new Date();
    const today = formatDate(now);
    const oldDate = new Date(now);
    oldDate.setDate(oldDate.getDate() - 10);
    const previous = formatDate(oldDate);
    const makeEvent = (id, date, correctCount) => ({
      id,
      date,
      occurredAt: date + 'T09:15:30.000Z',
      subject: '英語',
      questionCount: 10,
      correctCount,
      retryCount: 1,
      hintCount: 0,
      curriculumRefs: [{
        curriculumId: 'english-book',
        unitId: 'relative-clause',
        curriculumName: '英語長文',
        unitName: '関係詞'
      }],
      unitBreakdown: [{
        curriculumId: 'english-book',
        unitId: 'relative-clause',
        questionCount: 10,
        correctCount
      }]
    });
    localStorage.setItem('aster-data-v1', JSON.stringify({
      records: [],
      reports: [],
      bosses: [{ date: today, subjectScores: { 英語: 60 } }],
      studyTasks: [],
      reviews: [],
      mockTargets: { 英語: 80 },
      practiceEvents: [
        makeEvent('trend-old-home', previous, 2),
        makeEvent('trend-new-home', today, 5)
      ]
    }));
  });

  await page.goto('/');
  const recommendations = page.locator('#homeV4Recommendations');
  await expect(recommendations).toContainText('英語長文：関係詞の演習');
  await expect(recommendations).toContainText('改善');
  await expect(recommendations).toContainText('目標まで20pt');
});


test('deleting a plan-linked study record reopens its completed plan task', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('record'));
  const today = await page.evaluate(() => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  });
  await page.locator('#taskDate').fill(today);
  await page.locator('#taskSubject').selectOption({ label: '数学' });
  await page.locator('#taskTitle').fill('削除連動テスト');
  await page.locator('#taskMinutes').fill('30');
  await page.locator('#studyTaskForm button[type="submit"]').click();
  const taskId = await page.locator('#studyTaskList [data-action="recordStudyTask"]').getAttribute('data-id');
  await page.locator('#studyTaskList [data-action="recordStudyTask"]').click();
  await page.locator('#saveRecord').click();

  let state = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(state.studyTasks[0]).toMatchObject({ id: taskId, done: true, completedRecordId: state.records[0].id });
  expect(state.records).toHaveLength(1);

  page.once('dialog', dialog => dialog.accept());
  await page.locator('#recordList button[data-action="deleteRecord"]').click();
  state = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(state.records).toEqual([]);
  expect(state.studyTasks[0]).toMatchObject({ id: taskId, done: false });
  expect(state.studyTasks[0].completedAt).toBeUndefined();
  expect(state.studyTasks[0].completedRecordId).toBeUndefined();
});

test('editing a plan-linked record to another date or subject reopens the original task', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('record'));
  const dates = await page.evaluate(() => {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const format = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    return { today: format(today), tomorrow: format(tomorrow) };
  });
  await page.locator('#taskDate').fill(dates.today);
  await page.locator('#taskSubject').selectOption({ label: '数学' });
  await page.locator('#taskTitle').fill('編集連動テスト');
  await page.locator('#taskMinutes').fill('30');
  await page.locator('#studyTaskForm button[type="submit"]').click();
  const taskId = await page.locator('#studyTaskList [data-action="recordStudyTask"]').getAttribute('data-id');
  await page.locator('#studyTaskList [data-action="recordStudyTask"]').click();
  await page.locator('#saveRecord').click();

  await page.locator('#recordList button[data-action="editRecord"]').click();
  await page.locator('#rDate').fill(dates.tomorrow);
  await page.locator('#rSubject').selectOption({ label: '英語' });
  await page.locator('#saveRecord').click();

  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(state.records[0]).toMatchObject({ date: dates.tomorrow, subject: '英語' });
  expect(state.studyTasks[0]).toMatchObject({ id: taskId, done: false });
  expect(state.studyTasks[0].completedAt).toBeUndefined();
  expect(state.studyTasks[0].completedRecordId).toBeUndefined();
});

test('a failed linked-record deletion preserves both the record and its completed task association', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('record'));
  const today = await page.evaluate(() => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  });
  await page.locator('#taskDate').fill(today);
  await page.locator('#taskSubject').selectOption({ label: '数学' });
  await page.locator('#taskTitle').fill('削除保存失敗テスト');
  await page.locator('#taskMinutes').fill('30');
  await page.locator('#studyTaskForm button[type="submit"]').click();
  await page.locator('#studyTaskList [data-action="recordStudyTask"]').click();
  await page.locator('#saveRecord').click();

  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(before.studyTasks[0].completedRecordId).toBe(before.records[0].id);
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'aster-data-v1') throw new DOMException('quota exceeded', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#recordList button[data-action="deleteRecord"]').click();

  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(after.records).toHaveLength(1);
  expect(after.studyTasks[0]).toMatchObject({
    done: true,
    completedRecordId: before.records[0].id
  });
});
