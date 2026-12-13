const { test, expect } = require('@playwright/test');
const http = require('node:http');

const DATABASE = 'aster-state-transaction-poc';
const STORE = 'canonical-state';
const RECOVERY_STORE = 'recovery-candidates';
const START_CHANNEL = 'aster-state-transaction-poc-start';

async function startOriginServer() {
  const server = http.createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end('<!doctype html><html><head><meta charset="utf-8"><title>ASTER IDB POC</title></head><body>ASTER IndexedDB transaction test origin</body></html>');
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  return {
    url: `http://127.0.0.1:${address.port}/`,
    close: () => new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    })
  };
}

async function openConnection(page) {
  return page.evaluate(async ({ database, store, recoveryStore }) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(database, 2);
      request.onupgradeneeded = () => {
        const upgradeDb = request.result;
        if (!upgradeDb.objectStoreNames.contains(store)) upgradeDb.createObjectStore(store);
        if (!upgradeDb.objectStoreNames.contains(recoveryStore)) upgradeDb.createObjectStore(recoveryStore);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB open failed'));
      request.onblocked = () => reject(new Error('IndexedDB open blocked'));
    });
    window.__asterStatePocConnection = db;
    return { name: db.name, version: db.version, stores: [...db.objectStoreNames] };
  }, { database: DATABASE, store: STORE, recoveryStore: RECOVERY_STORE });
}

async function seedState(page) {
  await page.evaluate(async ({ store }) => {
    const tx = window.__asterStatePocConnection.transaction(store, 'readwrite');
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
    const tx = window.__asterStatePocConnection.transaction(store, 'readonly');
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

async function readRecoveryCandidates(page) {
  return page.evaluate(async ({ recoveryStore }) => {
    const tx = window.__asterStatePocConnection.transaction(recoveryStore, 'readonly');
    const request = tx.objectStore(recoveryStore).getAll();
    const candidates = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Recovery candidate read failed'));
    });
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || new Error('Recovery read transaction aborted'));
      tx.onerror = () => {};
    });
    return candidates;
  }, { recoveryStore: RECOVERY_STORE });
}

async function armRevisionCommit(page, expectedRevision, candidate) {
  await page.evaluate(({ store, recoveryStore, expectedRevision, candidate, channelName }) => {
    const channel = new BroadcastChannel(channelName);
    window.__asterStatePocCommitPromise = new Promise((resolve, reject) => {
      channel.onmessage = event => {
        if (event.data !== 'go') return;
        channel.close();
        const db = window.__asterStatePocConnection;
        // Every writer overlaps on the canonical store and includes recovery storage
        // so a stale candidate can be preserved atomically with conflict detection.
        const tx = db.transaction([store, recoveryStore], 'readwrite');
        const objectStore = tx.objectStore(store);
        const recoveryObjectStore = tx.objectStore(recoveryStore);
        let outcome = 'conflict';
        let recoveryWriteSucceeded = false;
        const read = objectStore.get('current');
        read.onsuccess = () => {
          const current = read.result;
          if (current && current.revision === expectedRevision) {
            objectStore.put({ revision: current.revision + 1, value: candidate }, 'current');
            outcome = 'committed';
            return;
          }
          const recoveryWrite = recoveryObjectStore.put({
            mutationId: candidate,
            expectedRevision,
            observedRevision: current?.revision ?? null,
            candidate
          }, candidate);
          recoveryWrite.onsuccess = () => { recoveryWriteSucceeded = true; };
        };
        tx.oncomplete = () => resolve({
          outcome,
          recoveryPersisted: outcome === 'conflict' && recoveryWriteSucceeded
        });
        tx.onabort = () => reject(tx.error || new Error('Commit transaction aborted'));
        tx.onerror = () => {};
      };
    });
  }, {
    store: STORE,
    recoveryStore: RECOVERY_STORE,
    expectedRevision,
    candidate,
    channelName: START_CHANNEL
  });
}

async function collectCommitResult(page) {
  return page.evaluate(() => window.__asterStatePocCommitPromise);
}

async function closeConnection(page) {
  await page.evaluate(() => {
    window.__asterStatePocConnection?.close();
    window.__asterStatePocConnection = null;
  }).catch(() => {});
}

async function broadcastStart(page) {
  await page.evaluate(channelName => {
    const channel = new BroadcastChannel(channelName);
    channel.postMessage('go');
    channel.close();
  }, START_CHANNEL);
}

test('separate same-origin pages serialize revision-checked writes and preserve the losing candidate', async ({ page, context }) => {
  const originServer = await startOriginServer();
  const secondPage = await context.newPage();
  const coordinatorPage = await context.newPage();
  try {
    await Promise.all([page.goto(originServer.url), secondPage.goto(originServer.url), coordinatorPage.goto(originServer.url)]);
    await openConnection(page);
    await seedState(page);
    await closeConnection(page);
    const [firstConnection, secondConnection] = await Promise.all([
      openConnection(page),
      openConnection(secondPage)
    ]);
    expect(firstConnection.name).toBe(DATABASE);
    expect(secondConnection.name).toBe(DATABASE);
    expect(firstConnection.version).toBe(2);
    expect(secondConnection.version).toBe(2);
    expect(firstConnection.stores).toContain(STORE);
    expect(firstConnection.stores).toContain(RECOVERY_STORE);
    expect(secondConnection.stores).toContain(STORE);
    expect(secondConnection.stores).toContain(RECOVERY_STORE);

    const rounds = 12;
    for (let revision = 0; revision < rounds; revision += 1) {
      const candidateA = 'tab-a-' + revision;
      const candidateB = 'tab-b-' + revision;
      await Promise.all([
        armRevisionCommit(page, revision, candidateA),
        armRevisionCommit(secondPage, revision, candidateB)
      ]);
      // Both pages are armed before one same-origin BroadcastChannel releases them.
      await broadcastStart(coordinatorPage);
      const [first, second] = await Promise.all([
        collectCommitResult(page),
        collectCommitResult(secondPage)
      ]);

      expect([first.outcome, second.outcome].filter(x => x === 'committed')).toHaveLength(1);
      expect([first.outcome, second.outcome].filter(x => x === 'conflict')).toHaveLength(1);
      const loser = first.outcome === 'conflict' ? first : second;
      expect(loser.recoveryPersisted).toBe(true);

      const canonical = await readState(page);
      expect(canonical.revision).toBe(revision + 1);
      const winner = first.outcome === 'committed' ? candidateA : candidateB;
      const losingCandidate = first.outcome === 'conflict' ? candidateA : candidateB;
      expect(canonical.value).toBe(winner);

      const recoveries = await readRecoveryCandidates(page);
      expect(recoveries).toHaveLength(revision + 1);
      const recoveryForRound = recoveries.filter(item => item.expectedRevision === revision);
      expect(recoveryForRound).toHaveLength(1);
      expect(recoveryForRound[0]).toEqual({
        mutationId: losingCandidate,
        expectedRevision: revision,
        observedRevision: revision + 1,
        candidate: losingCandidate
      });
    }
    expect((await readState(secondPage)).revision).toBe(rounds);
  } finally {
    await Promise.all([closeConnection(page), closeConnection(secondPage)]);
    await Promise.all([secondPage.close(), coordinatorPage.close()]);
    await originServer.close();
  }
});

test('an aborted state transaction does not publish its candidate', async ({ page }) => {
  const originServer = await startOriginServer();
  try {
    await page.goto(originServer.url);
    await openConnection(page);
    await seedState(page);

    const outcome = await page.evaluate(async ({ store }) => {
    const tx = window.__asterStatePocConnection.transaction(store, 'readwrite');
    const objectStore = tx.objectStore(store);
    let completeFired = false;
    const terminal = new Promise(resolve => {
      tx.oncomplete = () => {
        completeFired = true;
        resolve({ status: 'complete', completeFired });
      };
      tx.onabort = () => resolve({ status: 'aborted', completeFired });
      tx.onerror = () => {};
    });
    const read = objectStore.get('current');
    read.onsuccess = () => {
      objectStore.put({ revision: 999, value: 'must-not-commit' }, 'current');
      tx.abort();
    };
    read.onerror = () => {};
    return terminal;
  }, { store: STORE });

    expect(outcome).toEqual({ status: 'aborted', completeFired: false });
    expect(await readState(page)).toEqual({ revision: 0, value: 'seed' });
    await closeConnection(page);
  } finally {
    await closeConnection(page);
    await originServer.close();
  }
});
