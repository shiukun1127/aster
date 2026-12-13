const { test, expect } = require('@playwright/test');
const http = require('node:http');

const DATABASE = 'aster-state-transaction-poc';
const STORE = 'canonical-state';
const RECOVERY_STORE = 'recovery-candidates';
const OPERATIONS_STORE = 'operations';
const IDENTITY_NAMESPACE = 'poc-installation';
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
  return page.evaluate(async ({ database, store, recoveryStore, operationsStore }) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(database, 3);
      request.onupgradeneeded = () => {
        const upgradeDb = request.result;
        if (!upgradeDb.objectStoreNames.contains(store)) upgradeDb.createObjectStore(store);
        if (!upgradeDb.objectStoreNames.contains(recoveryStore)) upgradeDb.createObjectStore(recoveryStore);
        if (!upgradeDb.objectStoreNames.contains(operationsStore)) upgradeDb.createObjectStore(operationsStore);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB open failed'));
      request.onblocked = () => reject(new Error('IndexedDB open blocked'));
    });
    window.__asterStatePocConnection = db;
    return { name: db.name, version: db.version, stores: [...db.objectStoreNames] };
  }, { database: DATABASE, store: STORE, recoveryStore: RECOVERY_STORE, operationsStore: OPERATIONS_STORE });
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

async function armRevisionCommit(
  page,
  expectedRevision,
  candidate,
  mutationId = candidate,
  fingerprint = candidate
) {
  await page.evaluate(async ({
    store,
    recoveryStore,
    operationsStore,
    identityNamespace,
    expectedRevision,
    candidate,
    mutationId,
    fingerprint,
    channelName
  }) => {
    const db = window.__asterStatePocConnection;
    const operationKey = [identityNamespace, mutationId];
    const recoveryKey = [identityNamespace, mutationId];

    // Stage the immutable candidate before the canonical commit attempt. Repeated
    // staging with the same identity/fingerprint is idempotent.
    const stageTx = db.transaction([recoveryStore, operationsStore], 'readwrite');
    const stageRecovery = stageTx.objectStore(recoveryStore);
    const stageOperations = stageTx.objectStore(operationsStore);
    let idReuseRejected = false;
    const existingOperation = stageOperations.get(operationKey);
    existingOperation.onsuccess = () => {
      if (existingOperation.result) {
        if (existingOperation.result.fingerprint !== fingerprint) idReuseRejected = true;
        return;
      }
      const existingPending = stageRecovery.get(recoveryKey);
      existingPending.onsuccess = () => {
        if (existingPending.result) {
          if (existingPending.result.fingerprint !== fingerprint) idReuseRejected = true;
          return;
        }
        stageRecovery.put({
          identityNamespace,
          mutationId,
          fingerprint,
          expectedRevision,
          candidate,
          status: 'pending'
        }, recoveryKey);
      };
    };
    await new Promise((resolve, reject) => {
      stageTx.oncomplete = resolve;
      stageTx.onabort = () => reject(stageTx.error || new Error('Candidate staging aborted'));
      stageTx.onerror = () => {};
    });

    if (idReuseRejected) {
      window.__asterStatePocCommitPromise = Promise.resolve({ outcome: 'id-reuse-rejected' });
      return;
    }

    const channel = new BroadcastChannel(channelName);
    window.__asterStatePocCommitPromise = new Promise((resolve, reject) => {
      channel.onmessage = event => {
        if (event.data !== 'go') return;
        channel.close();
        // All commit writers overlap on state, recovery, and operations stores.
        const tx = db.transaction([store, recoveryStore, operationsStore], 'readwrite');
        const objectStore = tx.objectStore(store);
        const recoveryObjectStore = tx.objectStore(recoveryStore);
        const operationsObjectStore = tx.objectStore(operationsStore);
        let outcome = 'conflict';
        let recordedRevision = null;

        const existing = operationsObjectStore.get(operationKey);
        existing.onsuccess = () => {
          if (existing.result) {
            outcome = existing.result.fingerprint === fingerprint ? 'replayed' : 'id-reuse-rejected';
            recordedRevision = existing.result.committedRevision ?? existing.result.observedRevision ?? null;
            return;
          }

          const read = objectStore.get('current');
          read.onsuccess = () => {
            const current = read.result;
            if (current && current.revision === expectedRevision) {
              const nextRevision = current.revision + 1;
              objectStore.put({ revision: nextRevision, value: candidate }, 'current');
              operationsObjectStore.put({
                identityNamespace,
                mutationId,
                fingerprint,
                outcome: 'committed',
                committedRevision: nextRevision
              }, operationKey);
              recoveryObjectStore.delete(recoveryKey);
              outcome = 'committed';
              recordedRevision = nextRevision;
              return;
            }

            recoveryObjectStore.put({
              identityNamespace,
              mutationId,
              fingerprint,
              expectedRevision,
              observedRevision: current?.revision ?? null,
              candidate,
              status: 'conflict'
            }, recoveryKey);
            operationsObjectStore.put({
              identityNamespace,
              mutationId,
              fingerprint,
              outcome: 'conflict',
              observedRevision: current?.revision ?? null
            }, operationKey);
            recordedRevision = current?.revision ?? null;
          };
        };
        tx.oncomplete = () => resolve({ outcome, recordedRevision });
        tx.onabort = () => reject(tx.error || new Error('Commit transaction aborted'));
        tx.onerror = () => {};
      };
    });
  }, {
    store: STORE,
    recoveryStore: RECOVERY_STORE,
    operationsStore: OPERATIONS_STORE,
    identityNamespace: IDENTITY_NAMESPACE,
    expectedRevision,
    candidate,
    mutationId,
    fingerprint,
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
