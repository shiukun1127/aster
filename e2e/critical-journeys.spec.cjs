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


test('Lilia campfire side story supports all choices, replay, and auxiliary-only memory across reload', async ({ page }) => {
  await page.goto('/');
  const mainBefore = await page.evaluate(() => localStorage.getItem('aster-data-v1'));
  const opener = page.getByRole('button', { name: /物語をひらく/ });
  await expect(opener).toBeVisible();
  await opener.click();
  const dialog = page.locator('#campfireModal [role="dialog"]');
  await expect(dialog).toBeVisible();

  const cases = [
    ['map', '星図を一緒に眺める'],
    ['tea', '温かいミルクティーを用意する'],
    ['rest', '今日は休んで、明日考えよう']
  ];
  for (let i = 0; i < cases.length; i += 1) {
    const [id, label] = cases[i];
    await dialog.locator('[data-campfire-choice="' + id + '"]').click();
    await expect(page.locator('#campfireTitle')).toHaveText(label);
    await expect(dialog.getByRole('button', { name: /別の選択を試す/ })).toBeVisible();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-campfire-memory-v1')));
    expect(saved.choice).toBe(id);
    if (i < cases.length - 1) await dialog.getByRole('button', { name: /別の選択を試す/ }).click();
  }
  expect(await page.evaluate(() => localStorage.getItem('aster-data-v1'))).toBe(mainBefore);
  await dialog.getByRole('button', { name: '閉じる' }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(page.locator('#campfireMemory')).toContainText('前回の選択：今日は休んで、明日考えよう');
});

test('Lilia campfire dialog supports Escape and restores focus to its opener', async ({ page }) => {
  await page.goto('/');
  const opener = page.getByRole('button', { name: /物語をひらく/ });
  await opener.click();
  const dialog = page.locator('#campfireModal [role="dialog"]');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-campfire-choice="map"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test('companion archive search finds companions by name and role metadata', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('party'));

  const search = page.getByRole('searchbox', { name: '仲間を検索' });
  await expect(search).toBeVisible();
  await expect(page.locator('#companionIndexCount')).toHaveText('12 / 12人');

  await search.fill('カイル');
  await expect(page.locator('#companionIndexCount')).toHaveText('1 / 12人');
  await expect(page.locator('#partyGrid .party-card')).toHaveCount(1);
  await expect(page.locator('#partyGrid .party-card')).toContainText('カイル');

  await search.fill('王立図書館');
  await expect(page.locator('#companionIndexCount')).toHaveText('1 / 12人');
  await expect(page.locator('#partyGrid .party-card')).toContainText('ミラ');

  await page.getByRole('button', { name: '検索をクリア' }).click();
  await expect(search).toHaveValue('');
  await expect(page.locator('#companionIndexCount')).toHaveText('12 / 12人');
});

test('companion archive filters and empty-state recovery stay synchronized', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('party'));

  const filter = name => page.locator('.companion-filters [data-filter="' + name + '"]');
  await filter('available').click();
  await expect(filter('available')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#companionIndexCount')).toHaveText('2 / 12人');
  await expect(page.locator('#partyGrid .party-card')).toHaveCount(2);

  await filter('locked').click();
  await expect(filter('locked')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#companionIndexCount')).toHaveText('10 / 12人');
  await expect(page.locator('#partyGrid .party-card')).toHaveCount(10);

  await filter('party').click();
  await expect(filter('party')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#companionIndexCount')).toHaveText('1 / 12人');
  await expect(page.locator('#partyGrid .party-card')).toHaveCount(1);
  await expect(page.locator('#partyGrid .party-card')).toContainText('リリア');

  await page.getByRole('searchbox', { name: '仲間を検索' }).fill('該当する仲間はいない検索語');
  await expect(page.locator('.companion-index-empty')).toBeVisible();
  await expect(page.locator('#companionIndexCount')).toHaveText('0 / 12人');
  await page.getByRole('button', { name: '図鑑をすべて表示' }).click();

  await expect(page.locator('#companionSearch')).toHaveValue('');
  await expect(filter('all')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#companionIndexCount')).toHaveText('12 / 12人');
  await expect(page.locator('#partyGrid .party-card')).toHaveCount(12);
});

test('companion profile opens its personal story and persists episode progression', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('party'));

  await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
  await expect(page.locator('#profileModal')).toHaveClass(/show/);
  await expect(page.locator('#profileName')).toHaveText('リリア');

  const profileStory = page.locator('#profileStoryButton');
  await expect(profileStory).toBeEnabled();
  await profileStory.click();

  await expect(page.locator('#storyModal')).toHaveClass(/show/);
  await expect(page.locator('#storyTitle')).toHaveText('星図の空白');
  await expect(page.locator('#storyText')).toContainText('星詠みの塔の書庫');
  await expect(page.locator('#profileModal')).toHaveClass(/show/);

  await page.locator('#storyModal .story-reader-close').click();
  await expect(page.locator('#storyModal')).not.toHaveClass(/show/);

  const afterProfileRead = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(afterProfileRead.companionEpisodeIndex.lilia).toBe(1);
});

test('companion conversation links into the same personal story without leaving overlapping dialogs', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => go('party'));

  await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
  await page.locator('#profileTalkButton').click();

  await expect(page.locator('#profileModal')).not.toHaveClass(/show/);
  await expect(page.locator('#companionDialogueModal')).toHaveClass(/show/);
  await expect(page.locator('#companionDialogueName')).toHaveText('リリア');
  await expect(page.locator('#companionDialogueBond')).toHaveText('BOND Lv.1');

  const storyBridge = page.locator('#companionDialogueStory');
  await expect(storyBridge).toBeEnabled();
  await storyBridge.click();

  await expect(page.locator('#companionDialogueModal')).not.toHaveClass(/show/);
  await expect(page.locator('#storyModal')).toHaveClass(/show/);
  await expect(page.locator('#storyTitle')).toHaveText('星図の空白');
  await expect(page.locator('#storyText')).toContainText('この空白の向こうに何があるのか');

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(stored.companionEpisodeIndex.lilia).toBe(1);
});


async function seedCompanionProgress(page, records, episodeIndex = {}) {
  await page.addInitScript(({ records, episodeIndex }) => {
    if (localStorage.getItem('__asterCompanionProgressSeeded')) return;
    const state = JSON.parse(localStorage.getItem('aster-data-v1') || '{}');
    state.records = records;
    state.companionEpisodeIndex = episodeIndex;
    localStorage.setItem('aster-data-v1', JSON.stringify(state));
    localStorage.setItem('__asterCompanionProgressSeeded', '1');
  }, { records, episodeIndex });
}

test('companion episode 2 unlocks exactly at 180 total study minutes', async ({ page }) => {
  const today = new Date().toISOString().slice(0, 10);
  await seedCompanionProgress(page, [{
    id: 'lilia-study-179', date: today, subject: '英語', content: 'Story unlock boundary',
    minutes: 179, difficulty: 'normal', memo: '', companions: ['lilia']
  }], { lilia: 1 });
  await page.goto('/');
  await page.evaluate(() => go('party'));
  await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
  await page.locator('#profileStoryButton').click();
  await expect(page.locator('#storyTitle')).toHaveText('星図の空白');
  await page.locator('#storyModal .story-reader-close').click();

  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('aster-data-v1'));
    state.records[0].minutes = 180;
    state.companionEpisodeIndex = { lilia: 1 };
    localStorage.setItem('aster-data-v1', JSON.stringify(state));
  });
  await page.reload();
  await page.evaluate(() => go('party'));
  await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
  await page.locator('#profileStoryButton').click();
  await expect(page.locator('#storyTitle')).toHaveText('失敗した星読み');
});

test('companion episode 3 unlocks exactly at 600 total study minutes', async ({ page }) => {
  const today = new Date().toISOString().slice(0, 10);
  await seedCompanionProgress(page, [{
    id: 'lilia-study-599', date: today, subject: '日本史', content: 'Final story unlock boundary',
    minutes: 599, difficulty: 'normal', memo: '', companions: ['lilia']
  }], { lilia: 2 });
  await page.goto('/');
  await page.evaluate(() => go('party'));
  await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
  await page.locator('#profileStoryButton').click();
  await expect(page.locator('#storyTitle')).toHaveText('失敗した星読み');
  await page.locator('#storyModal .story-reader-close').click();

  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('aster-data-v1'));
    state.records[0].minutes = 600;
    state.companionEpisodeIndex = { lilia: 2 };
    localStorage.setItem('aster-data-v1', JSON.stringify(state));
  });
  await page.reload();
  await page.evaluate(() => go('party'));
  await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
  await page.locator('#profileStoryButton').click();
  await expect(page.locator('#storyTitle')).toHaveText('帰る場所の星座');
});

test('companion bond progress counts only study records assigned to that companion', async ({ page }) => {
  const today = new Date().toISOString().slice(0, 10);
  await seedCompanionProgress(page, [
    { id: 'lilia-bond', date: today, subject: '英語', content: 'Lilia bond time', minutes: 119, difficulty: 'normal', memo: '', companions: ['lilia'] },
    { id: 'kael-bond', date: today, subject: '数学', content: 'Kael bond time', minutes: 240, difficulty: 'normal', memo: '', companions: ['kael'] }
  ]);
  await page.goto('/');
  await page.evaluate(() => go('party'));
  await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
  await expect(page.locator('#profileBondLevel')).toHaveText('絆 Lv.1');
  await expect(page.locator('#profileBondDetail')).toHaveText('次の絆レベルまで 1分 · 合計 119分');

  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('aster-data-v1'));
    state.records.find(record => record.id === 'lilia-bond').minutes = 120;
    localStorage.setItem('aster-data-v1', JSON.stringify(state));
  });
  await page.reload();
  await page.evaluate(() => go('party'));
  await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
  await expect(page.locator('#profileBondLevel')).toHaveText('絆 Lv.2');
  await expect(page.locator('#profileBondDetail')).toHaveText('次の絆レベルまで 120分 · 合計 120分');
});


test('companion bond milestone scenes unlock once at levels 2, 4, 6, 8, and 10', async ({ page }) => {
  const today = new Date().toISOString().slice(0, 10);
  const milestones = [
    { level: 2, minutes: 120, line: 'ねえ、君と勉強の話をしていると、知らない星を見つけたみたいにわくわくするんだ。今度は私の星図も一緒に読んでね！' },
    { level: 4, minutes: 360, line: '実はね、星図の読み方に自信がなかったの。でも君が小さな発見を大切にするのを見て、私も自分の目を信じてみようって思えたんだ。' },
    { level: 6, minutes: 600, line: '君と見つけた知識のかけら、ひとつずつ線でつないでみたよ。ばらばらだった星が、ちゃんと星座になったの！' },
    { level: 8, minutes: 840, line: 'うまくいかない日も、君は問いを手放さなかったね。私もその姿に何度も勇気をもらったよ。' },
    { level: 10, minutes: 1080, line: 'いつか完成させる星図の名前、もう決めたんだ。「帰る場所の星図」。君と歩いた道も、そこに描かせてね。' }
  ];

  await seedCompanionProgress(page, [{
    id: 'lilia-bond-milestones', date: today, subject: '英語', content: 'Companion bond milestones',
    minutes: 120, difficulty: 'normal', memo: '', companions: ['lilia']
  }]);
  await page.goto('/');
  await page.evaluate(() => go('party'));

  for (const milestone of milestones) {
    if (milestone.minutes !== 120) {
      await page.evaluate(minutes => {
        const state = JSON.parse(localStorage.getItem('aster-data-v1'));
        state.records.find(record => record.id === 'lilia-bond-milestones').minutes = minutes;
        localStorage.setItem('aster-data-v1', JSON.stringify(state));
      }, milestone.minutes);
      await page.reload();
      await page.evaluate(() => go('party'));
    }

    await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
    await page.locator('#profileTalkButton').click();
    await expect(page.locator('#companionDialogueModal')).toHaveClass(/show/);
    await expect(page.locator('#companionDialogueBond')).toHaveText('BOND Lv.' + milestone.level);
    await expect(page.locator('#companionDialogueText')).toHaveText(milestone.line);

    const afterMilestone = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
    expect(afterMilestone.companionBondScenes.lilia).toContain(milestone.level);
    expect(afterMilestone.companionBondScenes.lilia.filter(level => level === milestone.level)).toHaveLength(1);

    await page.locator('#companionDialogueModal .companion-dialogue-close').click();
    await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
    await page.locator('#profileTalkButton').click();
    await expect(page.locator('#companionDialogueModal')).toHaveClass(/show/);
    await expect(page.locator('#companionDialogueText')).not.toHaveText(milestone.line);

    const afterRepeat = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
    expect(afterRepeat.companionBondScenes.lilia.filter(level => level === milestone.level)).toHaveLength(1);
    expect(afterRepeat.companionTalks.lilia).toBe(milestones.indexOf(milestone) + 1);
    await page.locator('#companionDialogueModal .companion-dialogue-close').click();
  }

  await page.reload();
  await page.evaluate(() => go('party'));
  await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
  await page.locator('#profileTalkButton').click();
  await expect(page.locator('#companionDialogueText')).not.toHaveText(milestones[4].line);
  const afterReload = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(afterReload.companionBondScenes.lilia).toEqual([2, 4, 6, 8, 10]);
  expect(afterReload.companionTalks.lilia).toBe(6);
});

test('companion bond recalculates after a study record is edited and deleted', async ({ page }) => {
  const today = new Date().toISOString().slice(0, 10);
  await seedCompanionProgress(page, [{
    id: 'lilia-edit-delete-bond', date: today, subject: '英語', content: 'Bond recalculation lifecycle',
    minutes: 119, difficulty: 'normal', memo: '', companions: ['lilia']
  }]);

  await page.goto('/');
  await page.evaluate(() => go('party'));
  await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
  await expect(page.locator('#profileBondLevel')).toHaveText('絆 Lv.1');
  await expect(page.locator('#profileBondDetail')).toContainText('合計 119分');

  // Editing the existing record must preserve its companion assignment and
  // immediately recalculate the bond from 119 to 120 minutes.
  await page.evaluate(() => go('record'));
  await page.locator('#recordList [data-action="editRecord"][data-id="lilia-edit-delete-bond"]').click();
  await expect(page.locator('#editId')).toHaveValue('lilia-edit-delete-bond');
  await expect(page.locator('#rMinutes')).toHaveValue('119');
  await page.locator('#rMinutes').fill('120');
  await page.locator('#saveRecord').click();
  await expect(page.locator('#recordList')).toContainText('Bond recalculation lifecycle');

  let afterEditUp = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(afterEditUp.records).toHaveLength(1);
  expect(afterEditUp.records[0].minutes).toBe(120);
  expect(afterEditUp.records[0].companions).toEqual(['lilia']);

  await page.evaluate(() => go('party'));
  await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
  await expect(page.locator('#profileBondLevel')).toHaveText('絆 Lv.2');
  await expect(page.locator('#profileBondDetail')).toContainText('合計 120分');

  // Moving below the threshold must lower the displayed level again.
  await page.evaluate(() => go('record'));
  await page.locator('#recordList [data-action="editRecord"][data-id="lilia-edit-delete-bond"]').click();
  await page.locator('#rMinutes').fill('119');
  await page.locator('#saveRecord').click();
  await page.evaluate(() => go('party'));
  await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
  await expect(page.locator('#profileBondLevel')).toHaveText('絆 Lv.1');
  await expect(page.locator('#profileBondDetail')).toContainText('合計 119分');

  // Deleting the only assigned record must remove its contribution entirely.
  await page.evaluate(() => go('record'));
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#recordList [data-action="deleteRecord"][data-id="lilia-edit-delete-bond"]').click();
  await expect(page.locator('#recordList')).toContainText('まだ記録がないよ');
  const afterDelete = await page.evaluate(() => JSON.parse(localStorage.getItem('aster-data-v1') || '{}'));
  expect(afterDelete.records).toHaveLength(0);

  await page.evaluate(() => go('party'));
  await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
  await expect(page.locator('#profileBondLevel')).toHaveText('絆 Lv.1');
  await expect(page.locator('#profileBondDetail')).toContainText('合計 0分');

  await page.reload();
  await page.evaluate(() => go('party'));
  await page.locator('#partyGrid [data-action="openCompanionProfile"][data-id="lilia"]').click();
  await expect(page.locator('#profileBondLevel')).toHaveText('絆 Lv.1');
  await expect(page.locator('#profileBondDetail')).toContainText('合計 0分');
});
