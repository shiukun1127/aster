const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const vendorPath = path.join(__dirname, '..', 'vendor', 'jszip', 'jszip.min.js');

test('the vendored JSZip bundle is present and can round-trip an offline archive', async () => {
  assert.ok(fs.existsSync(vendorPath), 'expected the local JSZip bundle');
  const JSZip = require(vendorPath);
  const zip = new JSZip();
  zip.file('aster-offline-check.txt', 'ASTER offline ZIP check');
  zip.file('nested/reading-list.txt', 'study data stays local');

  const bytes = await zip.generateAsync({ type: 'nodebuffer' });
  const restored = await JSZip.loadAsync(bytes);

  assert.equal(await restored.file('aster-offline-check.txt').async('string'), 'ASTER offline ZIP check');
  assert.equal(await restored.file('nested/reading-list.txt').async('string'), 'study data stays local');
});
