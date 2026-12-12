const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
const CACHE_FILES = [
  './', './index.html', './manifest.json', './styles.css',
  './js/photo-archive.js', './js/focus-timer.js', './js/study-tasks.js',
  './js/spaced-review.js', './js/curriculum.js', './js/learning-insights.js',
  './js/companions-data.js', './js/companions.js', './js/progression.js',
  './js/quests-calendar.js', './js/story.js', './js/backup-validation.js',
  './js/data-storage.js', './js/app-boot.js', './icon.svg',
  './assets/home-scenes.webp', './assets/lilia.webp'
];

function createWorker({ cacheNames = [], cachedResponse = null, networkResponse = null, networkError = null } = {}) {
  const handlers = {};
  const deleted = [];
  const put = [];
  const added = [];
  const cache = {
    async addAll(files) { added.push(...files); },
    async match(request) {
      if (request === './index.html' || request.url?.endsWith('/index.html')) return cachedResponse;
      return null;
    },
    async put(request, response) { put.push({ request, response }); }
  };
  const caches = {
    async open(name) { assert.equal(name, 'aster-shell-v97'); return cache; },
    async keys() { return cacheNames; },
    async delete(name) { deleted.push(name); return true; },
    async match() { throw new Error('Global cache lookup should only be a final fallback'); }
  };
  const context = {
    self: {
      location: { origin: 'https://aster.example' },
      addEventListener(name, handler) { handlers[name] = handler; }
    },
    caches,
    fetch: async request => {
      if (networkError) throw networkError;
      return networkResponse;
    },
    URL,
    Promise,
    Response: { error: () => ({ type: 'error' }) }
  };
  vm.runInNewContext(source, context, { filename: 'sw.js' });
  return { handlers, deleted, put, added, cache };
}

test('install precaches every extracted application module and shell asset', async () => {
  const worker = createWorker();
  let wait;
  worker.handlers.install({ waitUntil(promise) { wait = promise; } });
  await wait;
  assert.deepEqual(worker.added, CACHE_FILES);
});

test('activate removes only obsolete ASTER shell caches', async () => {
  const worker = createWorker({
    cacheNames: ['aster-shell-v96', 'other-app-cache', 'aster-user-data', 'aster-shell-v95', 'aster-shell-v97']
  });
  let wait;
  worker.handlers.activate({ waitUntil(promise) { wait = promise; } });
  await wait;
  assert.deepEqual(worker.deleted, ['aster-shell-v96', 'aster-shell-v95']);
});

test('fetch serves a cache hit without requesting the network', async () => {
  const cached = { marker: 'cached' };
  const worker = createWorker({ cachedResponse: cached });
  let responsePromise;
  worker.handlers.fetch({
    request: { method: 'GET', url: 'https://aster.example/index.html', mode: 'navigate', destination: 'document' },
    respondWith(promise) { responsePromise = promise; }
  });
  assert.equal(await responsePromise, cached);
  assert.equal(worker.put.length, 0);
});

test('fetch does not intercept non-GET requests', () => {
  const worker = createWorker();
  let intercepted = false;
  worker.handlers.fetch({
    request: { method: 'POST', url: 'https://aster.example/api', mode: 'cors', destination: '' },
    respondWith() { intercepted = true; }
  });
  assert.equal(intercepted, false);
});

test('network responses are returned even if caching fails', async () => {
  const response = { ok: true, type: 'basic', clone() { return this; } };
  const worker = createWorker({ networkResponse: response });
  worker.cache.put = async () => { throw new Error('quota exceeded'); };
  let responsePromise;
  worker.handlers.fetch({
    request: { method: 'GET', url: 'https://aster.example/new-page', mode: 'cors', destination: 'document' },
    respondWith(promise) { responsePromise = promise; }
  });
  assert.equal(await responsePromise, response);
});

test('offline navigation falls back to the cached application shell', async () => {
  const fallback = { marker: 'offline-shell' };
  const worker = createWorker({ cachedResponse: fallback, networkError: new Error('offline') });
  let responsePromise;
  worker.handlers.fetch({
    request: { method: 'GET', url: 'https://aster.example/route', mode: 'navigate', destination: 'document' },
    respondWith(promise) { responsePromise = promise; }
  });
  assert.equal(await responsePromise, fallback);
});
