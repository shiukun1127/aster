'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { analyzeDecodedRgba } = require('../src/ai-image-studio/pixel-qa.js');

function rgba(width, height, alpha = 255) {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 120;
    data[i * 4 + 1] = 80;
    data[i * 4 + 2] = 200;
    data[i * 4 + 3] = alpha;
  }
  return data;
}

function paint(data, width, x, y, alpha) {
  data[(y * width + x) * 4 + 3] = alpha;
}

test('counts transparent, semi-transparent and opaque pixels separately', () => {
  const data = rgba(2, 2, 255);
  paint(data, 2, 0, 0, 0);
  paint(data, 2, 1, 0, 128);
  const result = analyzeDecodedRgba({ width: 2, height: 2, data });
  assert.equal(result.transparentPixels, 1);
  assert.equal(result.semiTransparentPixels, 1);
  assert.equal(result.opaquePixels, 2);
  assert.equal(result.transparentRatio, 0.25);
});

test('accepts the Uint8ClampedArray returned by browser Canvas ImageData', () => {
  const data = new Uint8ClampedArray(rgba(2, 2));
  const result = analyzeDecodedRgba({ width: 2, height: 2, data });
  assert.equal(result.opaquePixels, 4);
});

test('finds visible-content bounds and accepts the configured safe margin', () => {
  const width = 100;
  const height = 100;
  const data = rgba(width, height, 0);
  for (let y = 10; y <= 89; y++) {
    for (let x = 10; x <= 89; x++) paint(data, width, x, y, 255);
  }
  const result = analyzeDecodedRgba({ width, height, data, requireTransparency: true, safeMarginRatio: 0.05 });
  assert.deepEqual(result.visibleBounds, { left: 10, top: 10, right: 89, bottom: 89 });
  assert.deepEqual(result.margins, { left: 10, top: 10, right: 10, bottom: 10 });
  assert.equal(result.safeMargins, true);
  assert.equal(result.touchesEdge, false);
  assert.deepEqual(result.findings, []);
});

test('flags opaque images when transparency is required', () => {
  const result = analyzeDecodedRgba({
    width: 3,
    height: 3,
    data: rgba(3, 3),
    requireTransparency: true,
    safeMarginRatio: 0
  });
  assert.ok(result.findings.some(item => item.code === 'transparency_not_found'));
});

test('flags visible content touching an image edge', () => {
  const data = rgba(4, 4, 0);
  paint(data, 4, 0, 2, 255);
  const result = analyzeDecodedRgba({ width: 4, height: 4, data, safeMarginRatio: 0 });
  assert.equal(result.touchesEdge, true);
  assert.ok(result.findings.some(item => item.code === 'visible_content_touches_edge'));
});

test('flags visible content inside but below the required safe margin', () => {
  const data = rgba(20, 20, 0);
  paint(data, 20, 1, 1, 255);
  const result = analyzeDecodedRgba({ width: 20, height: 20, data, safeMarginRatio: 0.1 });
  assert.equal(result.touchesEdge, false);
  assert.equal(result.safeMargins, false);
  assert.ok(result.findings.some(item => item.code === 'safe_margin_below_target'));
});

test('reports an empty decoded image without inventing visible bounds', () => {
  const result = analyzeDecodedRgba({ width: 2, height: 2, data: rgba(2, 2, 0) });
  assert.equal(result.hasVisibleContent, false);
  assert.equal(result.visibleBounds, null);
  assert.ok(result.findings.some(item => item.code === 'no_visible_pixels'));
});

test('does not auto-approve a candidate even when deterministic checks pass', () => {
  const data = rgba(10, 10, 0);
  for (let y = 2; y < 8; y++) {
    for (let x = 2; x < 8; x++) paint(data, 10, x, y, 255);
  }
  const result = analyzeDecodedRgba({ width: 10, height: 10, data, requireTransparency: true });
  assert.equal(result.reviewStatus, 'qa-pending');
  assert.equal(result.humanReviewRequired, true);
  assert.equal(result.autoApproved, false);
});

test('rejects malformed dimensions and RGBA byte lengths', () => {
  assert.throws(() => analyzeDecodedRgba({ width: 0, height: 1, data: new Uint8Array(0) }), /pixel_qa_dimensions_invalid/);
  assert.throws(() => analyzeDecodedRgba({ width: 2, height: 2, data: new Uint8Array(4) }), /pixel_qa_rgba_data_invalid/);
});

test('rejects oversized images before scanning pixel data', () => {
  assert.throws(() => analyzeDecodedRgba({
    width: 3,
    height: 3,
    data: rgba(3, 3),
    maxPixels: 8
  }), /pixel_qa_pixel_limit_exceeded/);
});

test('validates alpha threshold and safe-margin configuration', () => {
  const data = rgba(1, 1);
  assert.throws(() => analyzeDecodedRgba({ width: 1, height: 1, data, alphaThreshold: 255 }), /pixel_qa_alpha_threshold_invalid/);
  assert.throws(() => analyzeDecodedRgba({ width: 1, height: 1, data, safeMarginRatio: 0.21 }), /pixel_qa_safe_margin_invalid/);
});
