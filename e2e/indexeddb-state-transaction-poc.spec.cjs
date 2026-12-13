const { test, expect } = require('@playwright/test');

const DATABASE = 'aster-state-transaction-poc';
const STORE = 'canonical-state';

async function openConnection(page) {
  return page.evaluate(async ({ database, store }) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(database, 1);
      request.onupgradeneeded = () => {
        const upgradeDb = request.result;
        if (!upgradeDb.objectStoreNames.contains(store)) {
          upgradeDb.createObjectStore(store);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB open failed'));
      request.onblocked = () => reject(new Error('IndexedDB open blocked'));
    });
    window.__asterStatePocConnection = db;
    return { name: db.name, version: db.version, stores: [...db.objectStoreNames] };
  }, { database: DATABASE, store: STORE });
}

async function seedState(page) {
  await page.evaluate(async ({ store }) => {
    const db = window.__asterStatePocConnection;
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put({ revision: 0, value: 'seed' }, 'current');
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || new Error('Seed transaction aborted'));
      tx.onerror = () => {};
    });
  }, { store: STORE });
}

async function readState(page) {
  return page.evaluate(async ({ store }) => {
    const db = window.__asterStatePocConnection;
    const tx = db.transaction(store, 'readonly');
    const request = tx.objectStore(store).get('current');
    const value = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('State read failed'));
    });
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || new Error('Read transaction aborted'));
      tx.onerror = () => {};
    });
    return value;
  }, { store: STORE });
}

async function attemptRevisionCommit(page, expectedRevision, candidate) {
  return page.evaluate(async ({ store, expectedRevision, candidate }) => {
    const db = window.__asterStatePocConnection;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      const objectStore = tx.objectStore(store);
      let outcome = 'conflict';
      const read = objectStore.get('current');

      read.onsuccess = () => {
        const current = read.result;
        if (!current || current.revision !== expectedRevision) return;
        objectStore.put({
          revision: current.revision + 1,
          value: candidate
        }, 'current');
        outcome = 'committed';
      };

      read.onerror = () => {
        // The transaction's abort handler reports the terminal failure.
      };
      tx.oncomplete = () => resolve({ outcome });
      tx.onabort = () => reject(tx.error || new Error('Commit transaction aborted'));
      tx.onerror = () => {};
    });
  }, { store: STORE, expectedRevision, candidate });
}

async function closeConnection(page) {
  await page.evaluate(() => {
    window.__asterStatePocConnection?.close();
    window.__asterStatePocConnection = null;
  }).catch(() => {});
}

test('separate same-origin pages serialize revision-checked readwrite transactions', async ({ page, context }) => {
  const secondPage = await context.newPage();
  try {
    await Promise.all([page.goto('/'), secondPage.goto('/')]);
    await openConnection(page);
    await seedState(page);
    // Close and reopen on both pages so the test uses two independent connections.
    await closeConnection(page);
    const [firstConnection, secondConnection] = await Promise.all([
      openConnection(page),
      openConnection(secondPage)
    ]);
    expect(firstConnection.name).toBe(DATABASE);
    expect(secondConnection.name).toBe(DATABASE);
    expect(firstConnection.stores).toContain(STORE);
    expect(secondConnection.stores).toContain(STORE);

    const rounds = 12;
    for (let revision = 0; revision < rounds; revision += 1) {
      const [first, second] = await Promise.all([
        attemptRevisionCommit(page, revision, 'tab-a-' + revision),
        attemptRevisionCommit(secondPage, revision, 'tab-b-' + revision)
      ]);

      expect([first.outcome, second.outcome].filter(x => x === 'committed')).toHaveLength(1);
      expect([first.outcome, second.outcome].filter(x => x === 'conflict')).toHaveLength(1);

      const canonical = await readState(page);
      expect(canonical.revision).toBe(revision + 1);
      const winner = first.outcome === 'committed' ? 'tab-a-' : 'tab-b-';
      expect(canonical.value).toBe(winner + revision);
    }
    expect((await readState(secondPage)).revision).toBe(rounds);
  } finally {
    await Promise.all([closeConnection(page), closeConnection(secondPage)]);
    await secondPage.close();
  }
});

test('an aborted state transaction does not publish its candidate', async ({ page }) => {
  await page.goto('/');
  await openConnection(page);
  await seedState(page);

  const outcome = await page.evaluate(async ({ store }) => {
    const db = window.__asterStatePocConnection;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      const objectStore = tx.objectStore(store);
      let completeFired = false;
      tx.oncomplete = () => {
        completeFired = true;
        resolve({ status: 'complete', completeFired });
      };
      tx.onabort = () => resolve({ status: 'aborted', completeFired });
      tx.onerror = () => {};
      const read = objectStore.get('current');
      read.onsuccess = () => {
        objectStore.put({ revision: 999, value: 'must-not-commit' }, 'current');
        tx.abort();
      };
      read.onerror = () => reject(read.error || new Error('Initial read failed'));
    });
  }, { store: STORE });

  expect(outcome).toEqual({ status: 'aborted', completeFired: false });
  expect(await readState(page)).toEqual({ revision: 0, value: 'seed' });
  await closeConnection(page);
});
