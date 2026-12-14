const { test, expect } = require('@playwright/test');
const http = require('node:http');
const crypto = require('node:crypto');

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

function canonicalizeJcs(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Non-finite number is not JSON-safe');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    const parts = [];
    for (const key of Reflect.ownKeys(value)) {
      if (key === 'length') continue;
      if (typeof key !== 'string' || !/^(0|[1-9][0-9]*)$/.test(key) ||
          Number(key) >= value.length || String(Number(key)) !== key) {
        throw new TypeError('Array extra properties are not supported');
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !descriptor.enumerable ||
          !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
        throw new TypeError('Array accessors/non-enumerable properties are not supported');
      }
    }
    for (let index = 0; index < value.length; index += 1) {
      if (!Object.prototype.hasOwnProperty.call(value, index)) {
        throw new TypeError('Sparse arrays are not supported');
      }
      parts.push(canonicalizeJcs(value[index]));
    }
    return '[' + parts.join(',') + ']';
  }
  if (typeof value === 'object') {
    if (Reflect.ownKeys(value).some(key => typeof key === 'symbol')) {
      throw new TypeError('Symbol keys are not supported');
    }
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError('Only plain objects are supported');
    }
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const keys = Object.keys(descriptors).sort();
    const pairs = keys.map(key => {
      const descriptor = descriptors[key];
      if (!descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
        throw new TypeError('Accessors and non-enumerable properties are not supported');
      }
      if (descriptor.value === undefined) throw new TypeError('Undefined is not JSON-safe');
      return JSON.stringify(key) + ':' + canonicalizeJcs(descriptor.value);
    });
    return '{' + pairs.join(',') + '}';
  }
  throw new TypeError('Unsupported JSON value');
}

function requestFingerprint(envelope) {
  return crypto.createHash('sha256').update(canonicalizeJcs(envelope), 'utf8').digest('hex');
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
  }, {
    database: DATABASE,
    store: STORE,
    recoveryStore: RECOVERY_STORE,
    operationsStore: OPERATIONS_STORE
  });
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

async function readStore(page, storeName) {
  return page.evaluate(async ({ storeName }) => {
    const tx = window.__asterStatePocConnection.transaction(storeName, 'readonly');
    const request = tx.objectStore(storeName).getAll();
    const values = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Store read failed'));
    });
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || new Error('Store read transaction aborted'));
      tx.onerror = () => {};
    });
    return values;
  }, { storeName });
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

async function armRevisionCommit(
  page,
  expectedRevision,
  candidate,
  mutationId = candidate,
  fingerprint = candidate,
  resolvesRecoveryId = null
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
    resolvesRecoveryId,
    channelName
  }) => {
    const db = window.__asterStatePocConnection;
    const operationKey = [identityNamespace, mutationId];
    const recoveryKey = [identityNamespace, mutationId];

    // Persist the candidate as pending before the canonical commit attempt.
    // A repeated stage is idempotent for the same operation identity/fingerprint.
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
        // Every commit writer overlaps on state, recovery, and operations stores.
        const tx = db.transaction([store, recoveryStore, operationsStore], 'readwrite');
        const stateStore = tx.objectStore(store);
        const recoveryStoreTx = tx.objectStore(recoveryStore);
        const operationsStoreTx = tx.objectStore(operationsStore);
        let outcome = 'conflict';
        let recordedRevision = null;

        const existing = operationsStoreTx.get(operationKey);
        existing.onsuccess = () => {
          if (existing.result) {
            outcome = existing.result.fingerprint === fingerprint ? 'replayed' : 'id-reuse-rejected';
            recordedRevision = existing.result.committedRevision ?? existing.result.observedRevision ?? null;
            return;
          }

          const read = stateStore.get('current');
          read.onsuccess = () => {
            const current = read.result;
            if (current && current.revision === expectedRevision) {
              const nextRevision = current.revision + 1;
              stateStore.put({ revision: nextRevision, value: candidate }, 'current');
              const operationRecord = {
                identityNamespace,
                mutationId,
                fingerprint,
                expectedRevision,
                outcome: 'committed',
                committedRevision: nextRevision
              };
              if (resolvesRecoveryId) {
                operationRecord.resolvesRecoveryId = [identityNamespace, resolvesRecoveryId];
              }
              operationsStoreTx.put(operationRecord, operationKey);
              recoveryStoreTx.delete(recoveryKey);
              outcome = 'committed';
              recordedRevision = nextRevision;
              return;
            }

            recoveryStoreTx.put({
              identityNamespace,
              mutationId,
              fingerprint,
              expectedRevision,
              observedRevision: current?.revision ?? null,
              candidate,
              status: 'conflict'
            }, recoveryKey);
            operationsStoreTx.put({
              identityNamespace,
              mutationId,
              fingerprint,
              expectedRevision,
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
    resolvesRecoveryId,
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

test('separate same-origin pages serialize revision-checked writes and preserve losing candidates', async ({ page, context }) => {
  const originServer = await startOriginServer();
  const secondPage = await context.newPage();
  const coordinatorPage = await context.newPage();
  try {
    await Promise.all([
      page.goto(originServer.url),
      secondPage.goto(originServer.url),
      coordinatorPage.goto(originServer.url)
    ]);
    await openConnection(page);
    await seedState(page);
    await closeConnection(page);
    const [firstConnection, secondConnection] = await Promise.all([
      openConnection(page),
      openConnection(secondPage)
    ]);
    expect(firstConnection.name).toBe(DATABASE);
    expect(secondConnection.name).toBe(DATABASE);
    expect(firstConnection.version).toBe(3);
    expect(secondConnection.version).toBe(3);
    for (const storeName of [STORE, RECOVERY_STORE, OPERATIONS_STORE]) {
      expect(firstConnection.stores).toContain(storeName);
      expect(secondConnection.stores).toContain(storeName);
    }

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

      const canonical = await readState(page);
      expect(canonical.revision).toBe(revision + 1);
      const winner = first.outcome === 'committed' ? candidateA : candidateB;
      const losingCandidate = first.outcome === 'conflict' ? candidateA : candidateB;
      expect(canonical.value).toBe(winner);

      const recoveries = await readStore(page, RECOVERY_STORE);
      expect(recoveries).toHaveLength(revision + 1);
      const recoveryForRound = recoveries.filter(item => item.expectedRevision === revision);
      expect(recoveryForRound).toHaveLength(1);
      expect(recoveryForRound[0]).toEqual({
        identityNamespace: IDENTITY_NAMESPACE,
        mutationId: losingCandidate,
        fingerprint: losingCandidate,
        expectedRevision: revision,
        observedRevision: revision + 1,
        candidate: losingCandidate,
        status: 'conflict'
      });

      const operations = await readStore(page, OPERATIONS_STORE);
      expect(operations).toHaveLength((revision + 1) * 2);
      const operationsForRound = operations.filter(item => item.expectedRevision === revision);
      expect(operationsForRound).toHaveLength(2);
      expect(operationsForRound.map(item => item.outcome).sort()).toEqual(['committed', 'conflict']);
    }
    expect((await readState(secondPage)).revision).toBe(rounds);
  } finally {
    await Promise.all([closeConnection(page), closeConnection(secondPage)]);
    await Promise.all([secondPage.close(), coordinatorPage.close()]);
    await originServer.close();
  }
});

test('same mutation ID replays idempotently and rejects a different fingerprint', async ({ page, context }) => {
  const originServer = await startOriginServer();
  const secondPage = await context.newPage();
  const coordinatorPage = await context.newPage();
  try {
    await Promise.all([
      page.goto(originServer.url),
      secondPage.goto(originServer.url),
      coordinatorPage.goto(originServer.url)
    ]);
    await openConnection(page);
    await seedState(page);
    await closeConnection(page);
    await Promise.all([openConnection(page), openConnection(secondPage)]);

    await Promise.all([
      armRevisionCommit(page, 0, 'same-payload', 'same-operation', 'fingerprint-v1'),
      armRevisionCommit(secondPage, 0, 'same-payload', 'same-operation', 'fingerprint-v1')
    ]);
    await broadcastStart(coordinatorPage);
    const [first, second] = await Promise.all([
      collectCommitResult(page),
      collectCommitResult(secondPage)
    ]);
    expect([first.outcome, second.outcome].sort()).toEqual(['committed', 'replayed']);
    expect(first.recordedRevision).toBe(1);
    expect(second.recordedRevision).toBe(1);
    expect(await readState(page)).toEqual({ revision: 1, value: 'same-payload' });
    expect(await readStore(page, OPERATIONS_STORE)).toHaveLength(1);
    expect(await readStore(page, RECOVERY_STORE)).toHaveLength(0);

    await armRevisionCommit(page, 1, 'later-payload-1', 'later-operation-1', 'fingerprint-later-1');
    await broadcastStart(coordinatorPage);
    expect((await collectCommitResult(page)).outcome).toBe('committed');

    await armRevisionCommit(page, 2, 'later-payload-2', 'later-operation-2', 'fingerprint-later-2');
    await broadcastStart(coordinatorPage);
    expect((await collectCommitResult(page)).outcome).toBe('committed');
    expect((await readState(page)).revision).toBe(3);

    // A retry after later commits must replay the original operation, not apply again.
    await armRevisionCommit(secondPage, 0, 'same-payload', 'same-operation', 'fingerprint-v1');
    await broadcastStart(coordinatorPage);
    const replay = await collectCommitResult(secondPage);
    expect(replay).toEqual({ outcome: 'replayed', recordedRevision: 1 });
    expect(await readState(page)).toEqual({ revision: 3, value: 'later-payload-2' });

    // Reusing the same identity with different candidate bytes is rejected at staging.
    await armRevisionCommit(secondPage, 0, 'different-payload', 'same-operation', 'fingerprint-v2');
    expect(await collectCommitResult(secondPage)).toEqual({ outcome: 'id-reuse-rejected' });
    expect(await readState(page)).toEqual({ revision: 3, value: 'later-payload-2' });
    expect(await readStore(page, OPERATIONS_STORE)).toHaveLength(3);
  } finally {
    await Promise.all([closeConnection(page), closeConnection(secondPage)]);
    await Promise.all([secondPage.close(), coordinatorPage.close()]);
    await originServer.close();
  }
});

test('versioned request fingerprint binds schema, namespace, revision, format, and candidate', async () => {
  const base = {
    fingerprintFormatVersion: 1,
    schemaVersion: 1,
    identityNamespace: 'install-a',
    expectedRevision: 12,
    candidate: { goal: 'north-star', records: [{ id: 'r1', minutes: 30 }] }
  };
  const original = requestFingerprint(base);
  expect(requestFingerprint({ ...base })).toBe(original);

  for (const changed of [
    { ...base, fingerprintFormatVersion: 2 },
    { ...base, schemaVersion: 2 },
    { ...base, identityNamespace: 'install-b' },
    { ...base, expectedRevision: 13 },
    { ...base, candidate: { ...base.candidate, goal: 'different' } }
  ]) {
    expect(requestFingerprint(changed)).not.toBe(original);
  }

  expect(requestFingerprint({
    ...base,
    candidate: { second: 2, first: 1 }
  })).toBe(requestFingerprint({
    ...base,
    candidate: { first: 1, second: 2 }
  }));
  expect(() => requestFingerprint({ ...base, candidate: { invalid: undefined } })).toThrow();
  expect(() => requestFingerprint({ ...base, candidate: { invalid: Number.NaN } })).toThrow();
  expect(() => requestFingerprint({ ...base, candidate: new Date() })).toThrow();
  const symbolKeyed = { ...base.candidate, [Symbol('unsupported')]: true };
  expect(() => requestFingerprint({ ...base, candidate: symbolKeyed })).toThrow();
  const namedArray = [1, 2];
  namedArray.extra = true;
  expect(() => requestFingerprint({ ...base, candidate: { values: namedArray } })).toThrow();
  const sparseArray = [];
  sparseArray.length = 2;
  sparseArray[1] = 1;
  expect(() => requestFingerprint({ ...base, candidate: { values: sparseArray } })).toThrow();
  const accessor = {};
  Object.defineProperty(accessor, 'value', { enumerable: true, get() { return 1; } });
  expect(() => requestFingerprint({ ...base, candidate: accessor })).toThrow();
});

test('completed pending stage remains recoverable after page interruption', async ({ page, context }) => {
  const originServer = await startOriginServer();
  let recoveryPage;
  try {
    await page.goto(originServer.url);
    await openConnection(page);
    await seedState(page);
    await armRevisionCommit(
      page,
      0,
      'durable-stage-candidate',
      'durable-stage-operation',
      'durable-stage-fingerprint'
    );
    // The pending-stage transaction completed before armRevisionCommit returned.
    // Do not release the canonical commit barrier; close the page as if interrupted.
    await page.close();

    recoveryPage = await context.newPage();
    await recoveryPage.goto(originServer.url);
    await openConnection(recoveryPage);
    const pending = await readStore(recoveryPage, RECOVERY_STORE);
    expect(pending).toEqual([{
      identityNamespace: IDENTITY_NAMESPACE,
      mutationId: 'durable-stage-operation',
      fingerprint: 'durable-stage-fingerprint',
      expectedRevision: 0,
      candidate: 'durable-stage-candidate',
      status: 'pending'
    }]);
  } finally {
    await closeConnection(recoveryPage);
    if (recoveryPage) await recoveryPage.close();
    await originServer.close();
  }
});

test('conflict rebase uses a new mutation ID and preserves original conflict history', async ({ page, context }) => {
  const originServer = await startOriginServer();
  const secondPage = await context.newPage();
  const coordinatorPage = await context.newPage();
  try {
    await Promise.all([
      page.goto(originServer.url),
      secondPage.goto(originServer.url),
      coordinatorPage.goto(originServer.url)
    ]);
    await openConnection(page);
    await seedState(page);
    await closeConnection(page);
    await Promise.all([openConnection(page), openConnection(secondPage)]);

    await Promise.all([
      armRevisionCommit(page, 0, 'conflict-candidate-a', 'conflict-op-a', 'fp-a'),
      armRevisionCommit(secondPage, 0, 'conflict-candidate-b', 'conflict-op-b', 'fp-b')
    ]);
    await broadcastStart(coordinatorPage);
    const [first, second] = await Promise.all([
      collectCommitResult(page),
      collectCommitResult(secondPage)
    ]);
    const losingId = first.outcome === 'conflict' ? 'conflict-op-a' : 'conflict-op-b';
    expect([first.outcome, second.outcome].filter(x => x === 'conflict')).toHaveLength(1);

    const originalRecovery = (await readStore(page, RECOVERY_STORE))
      .find(item => item.mutationId === losingId);
    const originalOperation = (await readStore(page, OPERATIONS_STORE))
      .find(item => item.mutationId === losingId);
    expect(originalRecovery.status).toBe('conflict');
    expect(originalOperation.outcome).toBe('conflict');

    await armRevisionCommit(
      page,
      1,
      'user-resolved-candidate',
      'new-resolution-operation',
      'fp-resolution',
      losingId
    );
    await broadcastStart(coordinatorPage);
    expect((await collectCommitResult(page)).outcome).toBe('committed');
    expect(await readState(page)).toEqual({ revision: 2, value: 'user-resolved-candidate' });

    const recoveriesAfter = await readStore(page, RECOVERY_STORE);
    const operationsAfter = await readStore(page, OPERATIONS_STORE);
    expect(recoveriesAfter.find(item => item.mutationId === losingId)).toEqual(originalRecovery);
    expect(operationsAfter.find(item => item.mutationId === losingId)).toEqual(originalOperation);
    const resolutionOperation = operationsAfter.find(item => item.mutationId === 'new-resolution-operation');
    expect(resolutionOperation.outcome).toBe('committed');
    expect(resolutionOperation.resolvesRecoveryId).toEqual([IDENTITY_NAMESPACE, losingId]);
  } finally {
    await Promise.all([closeConnection(page), closeConnection(secondPage)]);
    await Promise.all([secondPage.close(), coordinatorPage.close()]);
    await originServer.close();
  }
});

test('copied profile re-key leaves imported operation history inert under the old namespace', async ({ browser }) => {
  const originServer = await startOriginServer();
  const originalContext = await browser.newContext();
  const copiedContext = await browser.newContext();
  const originalPage = await originalContext.newPage();
  const copiedPage = await copiedContext.newPage();
  try {
    await Promise.all([originalPage.goto(originServer.url), copiedPage.goto(originServer.url)]);
    await Promise.all([openConnection(originalPage), openConnection(copiedPage)]);

    const copiedState = { identityNamespace: 'copied-installation', revision: 4, value: 'copied-state' };
    const copiedOperation = {
      identityNamespace: 'copied-installation',
      mutationId: 'historical-operation',
      fingerprint: 'historical-fingerprint',
      outcome: 'committed',
      committedRevision: 4
    };
    for (const target of [originalPage, copiedPage]) {
      await target.evaluate(async ({ store, operationsStore, identityNamespace, state, operation }) => {
        const tx = window.__asterStatePocConnection.transaction([store, operationsStore], 'readwrite');
        tx.objectStore(store).put(state, 'current');
        tx.objectStore(operationsStore).put(operation, [identityNamespace, operation.mutationId]);
        await new Promise((resolve, reject) => {
          tx.oncomplete = resolve;
          tx.onabort = () => reject(tx.error || new Error('Clone seed aborted'));
          tx.onerror = () => {};
        });
      }, {
        store: STORE,
        operationsStore: OPERATIONS_STORE,
        identityNamespace: 'copied-installation',
        state: copiedState,
        operation: copiedOperation
      });
    }

    // Explicitly re-key the copied profile; do not import its old operation history
    // into the new executable namespace.
    await copiedPage.evaluate(async ({ store, oldNamespace, newNamespace }) => {
      const tx = window.__asterStatePocConnection.transaction(store, 'readwrite');
      const objectStore = tx.objectStore(store);
      const current = objectStore.get('current');
      current.onsuccess = () => objectStore.put({
        ...current.result,
        identityNamespace: newNamespace
      }, 'current');
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error || new Error('Re-key aborted'));
        tx.onerror = () => {};
      });
    }, { store: STORE, oldNamespace: 'copied-installation', newNamespace: 'rekeyed-installation' });

    const result = await copiedPage.evaluate(async ({ store, operationsStore, oldNamespace, newNamespace }) => {
      const tx = window.__asterStatePocConnection.transaction([store, operationsStore], 'readonly');
      const stateRequest = tx.objectStore(store).get('current');
      const oldOperationRequest = tx.objectStore(operationsStore).get([oldNamespace, 'historical-operation']);
      const newOperationRequest = tx.objectStore(operationsStore).get([newNamespace, 'historical-operation']);
      const values = await Promise.all([
        new Promise((resolve, reject) => {
          stateRequest.onsuccess = () => resolve(stateRequest.result);
          stateRequest.onerror = () => reject(stateRequest.error);
        }),
        new Promise((resolve, reject) => {
          oldOperationRequest.onsuccess = () => resolve(oldOperationRequest.result);
          oldOperationRequest.onerror = () => reject(oldOperationRequest.error);
        }),
        new Promise((resolve, reject) => {
          newOperationRequest.onsuccess = () => resolve(newOperationRequest.result);
          newOperationRequest.onerror = () => reject(newOperationRequest.error);
        })
      ]);
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error || new Error('Re-key read aborted'));
        tx.onerror = () => {};
      });
      return { state: values[0], oldOperation: values[1], newOperation: values[2] };
    }, {
      store: STORE,
      operationsStore: OPERATIONS_STORE,
      oldNamespace: 'copied-installation',
      newNamespace: 'rekeyed-installation'
    });
    expect(result.state.identityNamespace).toBe('rekeyed-installation');
    expect(result.oldOperation.fingerprint).toBe('historical-fingerprint');
    expect(result.newOperation).toBeUndefined();
  } finally {
    await Promise.all([closeConnection(originalPage), closeConnection(copiedPage)]);
    await Promise.all([originalContext.close(), copiedContext.close()]);
    await originServer.close();
  }
});

test('replayed mirror repair uses the latest canonical snapshot, never stale operation bytes', async ({ page }) => {
  const originServer = await startOriginServer();
  try {
    await page.goto(originServer.url);
    await openConnection(page);
    await seedState(page);
    const result = await page.evaluate(async ({ store, operationsStore, identityNamespace }) => {
      const tx = window.__asterStatePocConnection.transaction([store, operationsStore], 'readwrite');
      tx.objectStore(store).put({ revision: 9, value: 'latest-canonical' }, 'current');
      tx.objectStore(operationsStore).put({
        identityNamespace,
        mutationId: 'old-mirror-operation',
        fingerprint: 'old-fingerprint',
        outcome: 'committed-with-mirror-repair',
        committedRevision: 2,
        staleCandidate: { revision: 2, value: 'stale-candidate' }
      }, [identityNamespace, 'old-mirror-operation']);
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error || new Error('Mirror fixture seed aborted'));
        tx.onerror = () => {};
      });

      localStorage.setItem('aster-state-mirror-poc', JSON.stringify({ revision: 2, value: 'stale-candidate' }));
      const replayTx = window.__asterStatePocConnection.transaction([store, operationsStore], 'readonly');
      const operationRequest = replayTx.objectStore(operationsStore).get([identityNamespace, 'old-mirror-operation']);
      const stateRequest = replayTx.objectStore(store).get('current');
      const [operation, currentSnapshot] = await Promise.all([
        new Promise((resolve, reject) => {
          operationRequest.onsuccess = () => resolve(operationRequest.result);
          operationRequest.onerror = () => reject(operationRequest.error);
        }),
        new Promise((resolve, reject) => {
          stateRequest.onsuccess = () => resolve(stateRequest.result);
          stateRequest.onerror = () => reject(stateRequest.error);
        })
      ]);
      await new Promise((resolve, reject) => {
        replayTx.oncomplete = resolve;
        replayTx.onabort = () => reject(replayTx.error || new Error('Mirror replay read aborted'));
        replayTx.onerror = () => {};
      });

      const beforeRepair = JSON.parse(localStorage.getItem('aster-state-mirror-poc'));
      let currentMirrorStatus = beforeRepair.revision === currentSnapshot.revision ? 'repaired' : 'pending';
      if (currentMirrorStatus === 'pending') {
        // Repair is based on the latest canonical record, not the old operation payload.
        localStorage.setItem('aster-state-mirror-poc', JSON.stringify(currentSnapshot));
        currentMirrorStatus = 'repaired';
      }
      const verifyTx = window.__asterStatePocConnection.transaction(operationsStore, 'readonly');
      const verify = verifyTx.objectStore(operationsStore).get([identityNamespace, 'old-mirror-operation']);
      const operationAfterReplay = await new Promise((resolve, reject) => {
        verify.onsuccess = () => resolve(verify.result);
        verify.onerror = () => reject(verify.error);
      });
      await new Promise((resolve, reject) => {
        verifyTx.oncomplete = resolve;
        verifyTx.onabort = () => reject(verifyTx.error || new Error('Operation verification aborted'));
        verifyTx.onerror = () => {};
      });
      return {
        originalOutcome: operation.outcome,
        currentMirrorStatus,
        operationAfterReplay,
        mirrorAfterRepair: JSON.parse(localStorage.getItem('aster-state-mirror-poc')),
        currentSnapshot
      };
    }, { store: STORE, operationsStore: OPERATIONS_STORE, identityNamespace: IDENTITY_NAMESPACE });

    expect(result.originalOutcome).toBe('committed-with-mirror-repair');
    expect(result.currentMirrorStatus).toBe('repaired');
    expect(result.operationAfterReplay.outcome).toBe('committed-with-mirror-repair');
    expect(result.operationAfterReplay.staleCandidate).toEqual({ revision: 2, value: 'stale-candidate' });
    expect(result.currentSnapshot).toEqual({ revision: 9, value: 'latest-canonical' });
    expect(result.mirrorAfterRepair).toEqual(result.currentSnapshot);
  } finally {
    await closeConnection(page);
    await originServer.close();
  }
});

test('an observed abort during pending-stage write leaves only a memory draft', async ({ page }) => {
  const originServer = await startOriginServer();
  const draft = {
    identityNamespace: IDENTITY_NAMESPACE,
    mutationId: 'stage-abort-operation',
    fingerprint: 'stage-abort-fingerprint',
    candidate: { note: 'kept by caller memory' }
  };
  try {
    await page.goto(originServer.url);
    await openConnection(page);
    const stageStatus = await page.evaluate(async ({ recoveryStore, identityNamespace, draft }) => {
      const tx = window.__asterStatePocConnection.transaction(recoveryStore, 'readwrite');
      const request = tx.objectStore(recoveryStore).put({
        ...draft,
        status: 'pending'
      }, [identityNamespace, draft.mutationId]);
      const terminal = new Promise(resolve => {
        tx.oncomplete = () => resolve('complete');
        tx.onabort = () => resolve('aborted');
        tx.onerror = () => {};
      });
      request.onsuccess = () => tx.abort();
      return terminal;
    }, {
      recoveryStore: RECOVERY_STORE,
      identityNamespace: IDENTITY_NAMESPACE,
      draft
    });
    expect(stageStatus).toBe('aborted');
    expect(draft.candidate.note).toBe('kept by caller memory');
    expect(await readStore(page, RECOVERY_STORE)).toHaveLength(0);
  } finally {
    await closeConnection(page);
    await originServer.close();
  }
});

test('interrupted pending-stage transaction is reconciled as not-found after reload', async ({ page, context }) => {
  const originServer = await startOriginServer();
  const draft = {
    identityNamespace: IDENTITY_NAMESPACE,
    mutationId: 'stage-interrupted-operation',
    fingerprint: 'stage-interrupted-fingerprint',
    candidate: { note: 'draft retained outside the interrupted page' }
  };
  let recoveryPage;
  try {
    await page.goto(originServer.url);
    await openConnection(page);
    const started = await page.evaluate(({ recoveryStore, identityNamespace, draft }) => {
      const tx = window.__asterStatePocConnection.transaction(recoveryStore, 'readwrite');
      const request = tx.objectStore(recoveryStore).put({
        ...draft,
        status: 'pending'
      }, [identityNamespace, draft.mutationId]);
      // Deliberately do not observe complete/abort. Closing the page interrupts the
      // caller before it can know whether a durable pending record exists.
      request.onsuccess = () => tx.abort();
      return 'stage-started-without-terminal-observer';
    }, {
      recoveryStore: RECOVERY_STORE,
      identityNamespace: IDENTITY_NAMESPACE,
      draft
    });
    expect(started).toBe('stage-started-without-terminal-observer');
    await page.close();

    recoveryPage = await context.newPage();
    await recoveryPage.goto(originServer.url);
    await openConnection(recoveryPage);
    const pending = await readStore(recoveryPage, RECOVERY_STORE);
    expect(pending).toHaveLength(0);
    // The correct reconciliation result is not-found; the caller must retain/re-enter
    // the draft rather than claiming it was durably staged.
    expect(draft.candidate.note).toBe('draft retained outside the interrupted page');
  } finally {
    await closeConnection(recoveryPage);
    if (recoveryPage) await recoveryPage.close();
    await originServer.close();
  }
});

test('an aborted state and operation transaction publishes neither', async ({ page }) => {
  const originServer = await startOriginServer();
  try {
    await page.goto(originServer.url);
    await openConnection(page);
    await seedState(page);

    const outcome = await page.evaluate(async ({ store, operationsStore, recoveryStore, identityNamespace }) => {
      const tx = window.__asterStatePocConnection.transaction(
        [store, operationsStore, recoveryStore],
        'readwrite'
      );
      const stateStore = tx.objectStore(store);
      const operations = tx.objectStore(operationsStore);
      const recovery = tx.objectStore(recoveryStore);
      let completeFired = false;
      const terminal = new Promise(resolve => {
        tx.oncomplete = () => {
          completeFired = true;
          resolve({ status: 'complete', completeFired });
        };
        tx.onabort = () => resolve({ status: 'aborted', completeFired });
        tx.onerror = () => {};
      });
      const read = stateStore.get('current');
      read.onsuccess = () => {
        stateStore.put({ revision: 999, value: 'must-not-commit' }, 'current');
        operations.put({
          identityNamespace,
          mutationId: 'aborted-operation',
          fingerprint: 'aborted-fingerprint',
          outcome: 'committed',
          committedRevision: 999
        }, [identityNamespace, 'aborted-operation']);
        recovery.put({
          identityNamespace,
          mutationId: 'aborted-operation',
          fingerprint: 'aborted-fingerprint',
          candidate: 'must-not-commit',
          status: 'conflict'
        }, [identityNamespace, 'aborted-operation']);
        tx.abort();
      };
      read.onerror = () => {};
      return terminal;
    }, {
      store: STORE,
      operationsStore: OPERATIONS_STORE,
      recoveryStore: RECOVERY_STORE,
      identityNamespace: IDENTITY_NAMESPACE
    });

    expect(outcome).toEqual({ status: 'aborted', completeFired: false });
    expect(await readState(page)).toEqual({ revision: 0, value: 'seed' });
    expect(await readStore(page, OPERATIONS_STORE)).toHaveLength(0);
    expect(await readStore(page, RECOVERY_STORE)).toHaveLength(0);
  } finally {
    await closeConnection(page);
    await originServer.close();
  }
});
