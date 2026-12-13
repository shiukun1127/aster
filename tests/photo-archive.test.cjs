const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js/photo-archive.js'), 'utf8');
const JSZip = require(path.join(__dirname, '..', 'vendor', 'jszip', 'jszip.min.js'));
const context = { window: { JSZip }, JSZip, Blob, Uint8Array, console, Date, Math, Set };
vm.createContext(context);
vm.runInContext(source, context);

test('photo archive IDs are distinct even when filenames match', () => {
  const first = context.createPhotoArchiveId();
  const second = context.createPhotoArchiveId();
  assert.equal(typeof first, 'string');
  assert.notEqual(first, second);
});

test('photo export preserves duplicate filenames with deterministic suffixes', () => {
  const used = new Set();
  assert.equal(context.createUniquePhotoExportName('memory.jpg', used), 'memory.jpg');
  assert.equal(context.createUniquePhotoExportName('memory.jpg', used), 'memory (2).jpg');
  assert.equal(context.createUniquePhotoExportName('MEMORY.JPG', used), 'MEMORY (3).JPG');
  assert.equal(context.createUniquePhotoExportName('portrait.png', used), 'portrait.png');
});

test('photo export handles extensionless names and nested paths safely', () => {
  const used = new Set();
  assert.equal(context.createUniquePhotoExportName('folder/archive', used), 'archive');
  assert.equal(context.createUniquePhotoExportName('archive', used), 'archive (2)');
});


test('photo archive upgrades legacy filename keys without deleting the old store', () => {
  assert.match(source, /indexedDB\.open\('aster-photo-archive',2\)/);
  assert.match(source, /createObjectStore\('photosById',\{keyPath:'id'\}\)/);
  assert.match(source, /event\.oldVersion<2/);
  assert.match(source, /id:'legacy:'\+record\.name/);
  assert.match(source, /transaction\('photosById',mode\)/);
});

test('photo import assigns independent IDs and export disambiguates duplicate names', () => {
  assert.match(source, /id:createPhotoArchiveId\(\),name,blob/);
  assert.match(source, /createUniquePhotoExportName\(item\.name,usedNames\)/);
});


test('photo import budget leaves storage headroom and caps each batch at 100 MB', () => {
  const max = 100 * 1024 * 1024;
  assert.equal(context.photoImportBudget(null), max);
  assert.equal(context.photoImportBudget({ quota: 500 * 1024 * 1024, usage: 100 * 1024 * 1024 }), max);
  assert.equal(context.photoImportBudget({ quota: 500 * 1024 * 1024, usage: 400 * 1024 * 1024 }), 25 * 1024 * 1024);
  assert.equal(context.photoImportBudget({ quota: 500 * 1024 * 1024, usage: 430 * 1024 * 1024 }), 0);
});


test('full backup manifest accepts a safe empty archive', () => {
  const result = context.validateAsterFullBackupManifest({
    format: 'ASTER_FULL_BACKUP', version: 1, photoCount: 0, photos: []
  }, { 'manifest.json': { dir: false }, 'backup.json': { dir: false } });
  assert.equal(result.ok, true);
  assert.equal(result.totalBytes, 0);
});

test('full backup manifest validates photo metadata and exact archive paths', () => {
  const manifest = {
    format: 'ASTER_FULL_BACKUP', version: 1, photoCount: 1,
    photos: [{ id: 'photo-1', name: 'memory.jpg', path: 'photos/000001.bin', type: 'image/jpeg', size: 1024 }]
  };
  const files = {
    'manifest.json': { dir: false }, 'backup.json': { dir: false },
    'photos/000001.bin': { dir: false }, 'photos/': { dir: true }
  };
  const result = context.validateAsterFullBackupManifest(manifest, files);
  assert.equal(result.ok, true);
  assert.equal(result.totalBytes, 1024);
});

test('full backup manifest rejects traversal, duplicate IDs, duplicate paths, and missing files', () => {
  const base = { format: 'ASTER_FULL_BACKUP', version: 1, photoCount: 1,
    photos: [{ id: 'photo-1', name: 'memory.jpg', path: 'photos/000001.bin', type: 'image/jpeg', size: 1024 }] };
  const files = { 'manifest.json': { dir: false }, 'backup.json': { dir: false }, 'photos/000001.bin': { dir: false } };
  const traversal = JSON.parse(JSON.stringify(base));
  traversal.photos[0].path = '../secret';
  assert.equal(context.validateAsterFullBackupManifest(traversal, files).ok, false);
  const duplicateId = JSON.parse(JSON.stringify(base));
  duplicateId.photos.push({ ...duplicateId.photos[0], path: 'photos/000002.bin' });
  duplicateId.photoCount = 2;
  assert.equal(context.validateAsterFullBackupManifest(duplicateId, { ...files, 'photos/000002.bin': { dir: false } }).ok, false);
  const duplicatePath = JSON.parse(JSON.stringify(base));
  duplicatePath.photos.push({ ...duplicatePath.photos[0], id: 'photo-2' });
  duplicatePath.photoCount = 2;
  assert.equal(context.validateAsterFullBackupManifest(duplicatePath, files).ok, false);
  assert.equal(context.validateAsterFullBackupManifest(base, { 'manifest.json': { dir: false }, 'backup.json': { dir: false } }).ok, false);
});

test('full backup manifest rejects unsafe names, unsupported media, oversized photos and archives', () => {
  const make = (overrides = {}) => ({
    format: 'ASTER_FULL_BACKUP', version: 1, photoCount: 1,
    photos: [{ id: 'photo-1', name: 'memory.jpg', path: 'photos/000001.bin', type: 'image/jpeg', size: 1024, ...overrides }]
  });
  assert.equal(context.validateAsterFullBackupManifest(make({ name: '../memory.jpg' })).ok, false);
  assert.equal(context.validateAsterFullBackupManifest(make({ type: 'application/octet-stream' })).ok, false);
  assert.equal(context.validateAsterFullBackupManifest(make({ size: 19 * 1024 * 1024 })).ok, false);
  const tooLarge = make({ size: 17 * 1024 * 1024 });
  tooLarge.photos = Array.from({ length: 6 }, (_, i) => ({ ...tooLarge.photos[0], id: 'p' + i, path: 'photos/' + String(i + 1).padStart(6, '0') + '.bin' }));
  tooLarge.photoCount = 6;
  assert.equal(context.validateAsterFullBackupManifest(tooLarge).ok, false);
});

test('full backup photo replacement uses one IndexedDB readwrite transaction', () => {
  assert.match(source, /async function replacePhotoArchive\(records\)/);
  assert.match(source, /photoDB\.transaction\('photosById','readwrite'\)/);
  assert.match(source, /store\.clear\(\)/);
  assert.match(source, /for\(const record of normalizedRecords\)store\.put\(record\)/);
  assert.match(source, /const verify=store\.getAllKeys\(\)/);
  assert.match(source, /tx\.abort\(\)/);
});


test('full backup ZIP round-trips the versioned data envelope and photo blobs', async () => {
  const envelope = {
    format: 'ASTER_BACKUP', version: 2, exportedAt: '2026-12-13T00:00:00.000Z',
    data: { records: [], reports: [], bosses: [] }, auxiliary: {}
  };
  const original = new Blob([Buffer.from('sample-photo-bytes')], { type: 'image/jpeg' });
  const archive = await context.createAsterFullBackupZip(envelope, [{
    id: 'photo-1', name: 'memory.jpg', type: 'image/jpeg', blob: original, addedAt: 123
  }]);
  const bytes = new Uint8Array(await archive.arrayBuffer());
  Object.defineProperty(bytes, 'size', { value: archive.size });
  const restored = await context.readAsterFullBackupZip(bytes);
  assert.deepEqual(JSON.parse(JSON.stringify(restored.backup)), envelope);
  assert.equal(restored.photos.length, 1);
  assert.equal(restored.photos[0].id, 'backup-photo-000001');
  assert.equal(restored.photos[0].name, 'memory.jpg');
  assert.equal(restored.photos[0].type, 'image/jpeg');
  assert.equal(restored.photos[0].blob.size, original.size);
  assert.deepEqual(Buffer.from(await restored.photos[0].blob.arrayBuffer()),
    Buffer.from(await original.arrayBuffer()));
});

test('full backup ZIP normalizes legacy IDs and unsafe filenames', async () => {
  const envelope = {
    format: 'ASTER_BACKUP', version: 2, exportedAt: '2026-12-13T00:00:00.000Z',
    data: { records: [], reports: [], bosses: [] }, auxiliary: {}
  };
  const original = new Blob([Buffer.from('legacy-photo')], { type: 'image/jpeg' });
  const archive = await context.createAsterFullBackupZip(envelope, [{
    id: 'legacy:my old photo.jpg', name: 'folder/old' + String.fromCharCode(0) + 'photo.jpg', type: 'image/jpeg', blob: original
  }]);
  const bytes = new Uint8Array(await archive.arrayBuffer());
  Object.defineProperty(bytes, 'size', { value: archive.size });
  const restored = await context.readAsterFullBackupZip(bytes);
  assert.equal(restored.photos[0].id, 'backup-photo-000001');
  assert.equal(restored.photos[0].name, 'oldphoto.jpg');
});

test('full backup ZIP supports an empty photo archive', async () => {
  const envelope = {
    format: 'ASTER_BACKUP', version: 2, exportedAt: '2026-12-13T00:00:00.000Z',
    data: { records: [], reports: [], bosses: [] }, auxiliary: {}
  };
  const archive = await context.createAsterFullBackupZip(envelope, []);
  const bytes = new Uint8Array(await archive.arrayBuffer());
  Object.defineProperty(bytes, 'size', { value: archive.size });
  const restored = await context.readAsterFullBackupZip(bytes);
  assert.equal(restored.photos.length, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(restored.backup)), envelope);
});

test('full backup ZIP export refuses a primary data envelope that import would reject as oversized', async () => {
  const envelope = {
    format: 'ASTER_BACKUP', version: 2, exportedAt: '2026-12-13T00:00:00.000Z',
    data: { records: [], reports: [], bosses: [], note: 'x'.repeat(10 * 1024 * 1024 + 1) },
    auxiliary: {}
  };
  await assert.rejects(context.createAsterFullBackupZip(envelope, []), /backup data too large/);
});


test('full backup ZIP preserves legacy photo IDs containing filenames and Unicode', async () => {
  const envelope = {
    format: 'ASTER_BACKUP', version: 2, exportedAt: '2026-12-13T00:00:00.000Z',
    data: { records: [], reports: [], bosses: [] }, auxiliary: {}
  };
  const legacyId = 'legacy:家族写真 2024.jpg';
  const original = new Blob([Buffer.from('legacy-photo-bytes')], { type: 'image/jpeg' });
  const archive = await context.createAsterFullBackupZip(envelope, [{
    id: legacyId, name: '家族写真 2024.jpg', type: 'image/jpeg', blob: original
  }]);
  const bytes = new Uint8Array(await archive.arrayBuffer());
  Object.defineProperty(bytes, 'size', { value: archive.size });
  const restored = await context.readAsterFullBackupZip(bytes);
  assert.equal(restored.photos[0].id, 'backup-photo-000001');
  assert.equal(restored.photos[0].name, '家族写真 2024.jpg');
  assert.deepEqual(Buffer.from(await restored.photos[0].blob.arrayBuffer()),
    Buffer.from(await original.arrayBuffer()));
});
