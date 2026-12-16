const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

function serviceWorkerHarness(cacheNames) {
  const listeners = new Map();
  const deleted = [];
  const opened = [];
  const cache = { addAll: async () => {} };
  const context = {
    self: {
      addEventListener(type, handler) { listeners.set(type, handler); },
    },
    caches: {
      async keys() { return cacheNames.slice(); },
      async delete(name) { deleted.push(name); return true; },
      async open(name) { opened.push(name); return cache; },
      async match() { return undefined; },
    },
    URL,
    Response,
    fetch: async () => new Response('ok'),
  };
  vm.runInNewContext(source, context, { filename: 'sw.js' });
  return { listeners, deleted, opened };
}

test('service worker activation deletes only obsolete ASTER shell caches', async () => {
  const h = serviceWorkerHarness([
    'aster-shell-v83',
    'aster-shell-v84',
    'aster-shell-v85',
    'aster-photo-archive',
    'aster-user-backup',
    'unrelated-site-cache',
  ]);
  let activation;
  h.listeners.get('activate')({ waitUntil(promise) { activation = promise; } });
  await activation;
  assert.deepEqual(h.deleted, ['aster-shell-v83', 'aster-shell-v84']);
  assert.equal(h.deleted.includes('aster-shell-v85'), false);
  assert.equal(h.deleted.includes('aster-photo-archive'), false);
  assert.equal(h.deleted.includes('aster-user-backup'), false);
  assert.equal(h.deleted.includes('unrelated-site-cache'), false);
});

test('service worker install populates the versioned app shell cache', async () => {
  const h = serviceWorkerHarness([]);
  let installation;
  h.listeners.get('install')({ waitUntil(promise) { installation = promise; } });
  await installation;
  assert.deepEqual(h.opened, ['aster-shell-v85']);
});

test('service worker update code does not clear browser-owned user data stores', () => {
  assert.doesNotMatch(source, /localStorage\\s*\\.\\s*(clear|removeItem)\\s*\\(/);
  assert.doesNotMatch(source, /indexedDB\\s*\\.\\s*deleteDatabase\\s*\\(/);
  assert.match(source, /key\\.startsWith\\(CACHE_PREFIX\\)&&key!==CACHE/);
});
