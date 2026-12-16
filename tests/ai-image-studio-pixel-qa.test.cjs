'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { inspectDecodedRgba } = require('../src/ai-image-studio/pixel-qa.cjs');

function rgba(width, height, alphaAt) {
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 40;
    data[i * 4 + 1] = 80;
    data[i * 4 + 2] = 120;
    data[i * 4 + 3] = alphaAt(i % width, Math.floor(i / width));
  }
  return data;
}

test('confirms transparent pixels and safe margins for a cutout', () => {
  const data = rgba(5, 5, (x, y) => x >= 1 && x <= 3 && y >= 1 && y <= 3 ? 255 : 0);
  const result = inspectDecodedRgba({ width: 5, height: 5, data, requireTransparency: true, minSafeMarginPx: 1 });
  assert.equal(result.valid, true);
  assert.equal(result.transparencyVerified, true);
  assert.deepEqual(result.contentBounds, { x: 1, y: 1, width: 3, height: 3 });
  assert.deepEqual(result.safeMargins, { left: 1, top: 1, right: 1, bottom: 1 });
});

test('rejects fake transparency claims when every pixel is opaque', () => {
  const data = rgba(4, 4, () => 255);
  const result = inspectDecodedRgba({ width: 4, height: 4, data, requireTransparency: true });
  assert.equal(result.valid, false);
  assert.ok(result.issues.includes('required_transparency_missing'));
});

test('rejects cutouts that touch the image edge', () => {
  const data = rgba(5, 5, (x, y) => x === 0 || y === 0 ? 255 : 0);
  const result = inspectDecodedRgba({ width: 5, height: 5, data, requireTransparency: true, minSafeMarginPx: 1 });
  assert.equal(result.valid, false);
  assert.ok(result.issues.includes('content_outside_safe_margins'));
});

test('reports semi-transparent anti-aliased pixels separately', () => {
  const data = rgba(3, 3, (x, y) => x === 1 && y === 1 ? 255 : (x === 0 && y === 0 ? 128 : 0));
  const result = inspectDecodedRgba({ width: 3, height: 3, data, requireTransparency: true });
  assert.equal(result.semiTransparentPixelCount, 1);
  assert.equal(result.transparentPixelCount, 7);
  assert.equal(result.opaquePixelCount, 1);
});

test('rejects malformed dimensions, pixel buffers, and excessive pixel counts', () => {
  assert.throws(() => inspectDecodedRgba({ width: 0, height: 1, data: Buffer.alloc(0) }), /pixel_qa_dimensions_invalid/);
  assert.throws(() => inspectDecodedRgba({ width: 2, height: 2, data: Buffer.alloc(4) }), /pixel_qa_rgba_length_invalid/);
  assert.throws(() => inspectDecodedRgba({ width: 10, height: 10, data: Buffer.alloc(400), maxPixels: 50 }), /pixel_qa_pixel_limit_exceeded/);
});

test('does not mutate decoded pixel input', () => {
  const data = rgba(3, 3, (x, y) => x === 1 && y === 1 ? 255 : 0);
  const before = Buffer.from(data);
  inspectDecodedRgba({ width: 3, height: 3, data, requireTransparency: true });
  assert.deepEqual(data, before);
});
