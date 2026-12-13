const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
const CACHE_FILES = [
  './', './index.html', './manifest.json', './styles.css', './vendor/jszip/jszip.min.js',
  './js/photo-archive.js', './js/focus-timer.js', './js/study-tasks.js',
  './js/spaced-review.js', './js/curriculum.js', './js/learning-insights.js',
  './js/companions-data.js', './js/companions.js', './js/world-progression.js', './js/progression.js',
  './js/quests-calendar.js', './js/story.js', './js/backup-validation.js',
  './js/data-storage.js', './js/app-boot.js', './icon.svg'
];
const OPTIONAL_ARTWORK = ['./assets/home-scenes.webp', './assets/lilia.webp'];

function createWorker({
  cacheNames = [], cachedResponse = null, networkResponse = null,
  networkError = null, imageCacheKeys = [], failPrecache = [], failCacheOpen = false
} = {}) {
  const handlers = {};
  const deleted = [];
  const imageDeleted = [];
  const put = [];
  const added = [];
  const shellCache = {
    async addAll(files) {
      if (files.some(file => failPrecache.includes(file))) throw new Error('precache failed: ' + files.join(','));
      added.push(...files);
    },
    async match(request) {
      if (request === './index.html' || request.url?.endsWith('/index.html')) return cachedResponse;
      return null;
    },
    async put(request, response) { put.push({ request, response }); },
    async keys() { return []; },
    async delete(key) { deleted.push(key); return true; }
  };
  const images = {
    async match() { return null; },
    async put(request, response) { imageCacheKeys.push(request); },
    async keys() { return imageCacheKeys.slice(); },
    async delete(key) {
      imageDeleted.push(key);
      const index = imageCacheKeys.indexOf(key);
      if (index >= 0) imageCacheKeys.splice(index, 1);
      return true;
    }
  };
  const caches = {
    async open(name) {
      if (failCacheOpen) throw new Error('cache storage unavailable');
      if (name === 'aster-shell-v106') return shellCache;
      if (name === 'aster-images-v1') return images;
      throw new Error('Unexpected cache name: ' + name);
    },
    async keys() { return cacheNames; },
    async delete(name) { deleted.push(name); return true; },
    async match(request) { return shellCache.match(request); }
  };
  const context = {
    self: {
      location: { origin: 'https://aster.example' },
      addEventListener(name, handler) { handlers[name] = handler; },
      skipWaiting: async () => { context.skipWaitingCalled = true; }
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
  return { handlers, deleted, imageDeleted, put, added, shellCache, images, context };
}

test('install precaches every required application module and attempts optional artwork', async () => {
  const worker = createWorker();
  let wait;
  worker.handlers.install({ waitUntil(promise) { wait = promise; } });
  await wait;
  assert.deepEqual(worker.added, [...CACHE_FILES, ...OPTIONAL_ARTWORK]);
});

test('a missing optional artwork file does not cancel the service-worker install', async () => {
  const worker = createWorker({ failPrecache: ['./assets/home-scenes.webp'] });
  let wait;
  worker.handlers.install({ waitUntil(promise) { wait = promise; } });
  await assert.doesNotReject(() => wait);
  assert.ok(worker.added.includes('./index.html'));
  assert.ok(worker.added.includes('./js/data-storage.js'));
  assert.ok(!worker.added.includes('./assets/home-scenes.webp'));
  assert.ok(worker.added.includes('./assets/lilia.webp'));
});

test('a missing required application file still fails installation instead of activating an incomplete shell', async () => {
  const worker = createWorker({ failPrecache: ['./js/data-storage.js'] });
  let wait;
  worker.handlers.install({ waitUntil(promise) { wait = promise; } });
  await assert.rejects(wait, /precache failed/);
});

test('activate removes only obsolete ASTER-owned caches', async () => {
  const worker = createWorker({
    cacheNames: [
      'aster-shell-v97', 'other-app-cache', 'aster-user-data',
      'aster-shell-v98', 'aster-shell-v100', 'aster-images-v0', 'aster-images-v1'
    ]
  });
  let wait;
  worker.handlers.activate({ waitUntil(promise) { wait = promise; } });
  await wait;
  assert.deepEqual(worker.deleted, ['aster-shell-v97', 'aster-shell-v98', 'aster-shell-v100', 'aster-images-v0']);
});

test('fetch serves a shell cache hit without requesting the network', async () => {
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

test('network responses are returned even if shell caching fails', async () => {
  const response = { ok: true, type: 'basic', clone() { return this; } };
  const worker = createWorker({ networkResponse: response });
  worker.shellCache.put = async () => { throw new Error('quota exceeded'); };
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

test('external user-attachment images are kept in a separate bounded cache', async () => {
  const existing = Array.from({ length: 30 }, (_, index) => ({ url: 'https://github.com/user-attachments/assets/' + index }));
  const response = { ok: true, type: 'opaque', clone() { return this; } };
  const worker = createWorker({ networkResponse: response, imageCacheKeys: existing });
  let responsePromise;
  worker.handlers.fetch({
    request: {
      method: 'GET',
      url: 'https://github.com/user-attachments/assets/new-image',
      mode: 'no-cors',
      destination: 'image'
    },
    respondWith(promise) { responsePromise = promise; }
  });
  assert.equal(await responsePromise, response);
  assert.equal(worker.imageDeleted.length, 1);
  assert.equal(worker.images && (await worker.images.keys()).length, 30);
});


test('a Cache Storage open failure does not block a successful network response', async () => {
  const response = { ok: true, type: 'basic', clone() { return this; } };
  const worker = createWorker({ networkResponse: response, failCacheOpen: true });
  let responsePromise;
  worker.handlers.fetch({
    request: { method: 'GET', url: 'https://aster.example/content.json', mode: 'cors', destination: '' },
    respondWith(promise) { responsePromise = promise; }
  });
  assert.equal(await responsePromise, response);
});

test('an external image is still returned when its runtime cache write fails', async () => {
  const response = { ok: true, type: 'opaque', clone() { return this; } };
  const worker = createWorker({ networkResponse: response });
  worker.images.put = async () => { throw new Error('image cache quota exceeded'); };
  let responsePromise;
  worker.handlers.fetch({
    request: {
      method: 'GET',
      url: 'https://github.com/user-attachments/assets/cache-failure',
      mode: 'no-cors',
      destination: 'image'
    },
    respondWith(promise) { responsePromise = promise; }
  });
  assert.equal(await responsePromise, response);
});


test('a waiting service worker activates only after the explicit update message', async () => {
  const worker = createWorker();
  let activation;
  worker.handlers.message({
    data: { type: 'ASTER_SKIP_WAITING' },
    waitUntil(promise) { activation = promise; }
  });
  await activation;
  assert.equal(worker.context.skipWaitingCalled, true);
});

test('unknown service-worker messages do not activate the worker', async () => {
  const worker = createWorker();
  let activationRequested = false;
  worker.handlers.message({
    data: { type: 'UNRELATED_MESSAGE' },
    waitUntil() { activationRequested = true; }
  });
  await Promise.resolve();
  assert.equal(activationRequested, false);
  assert.equal(worker.context.skipWaitingCalled, undefined);
});
