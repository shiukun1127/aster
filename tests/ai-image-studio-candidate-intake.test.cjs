'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { inspectLocalImageCandidate } = require('../src/ai-image-studio/candidate-intake.cjs');

const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a7sAAAAASUVORK5CYII=', 'base64');

function makeJpeg(width = 1, height = 1) {
  return Buffer.from([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x0b, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x01, 0x01, 0x11, 0x00,
    0xff, 0xd9
  ]);
}

function makeWebp(width = 1, height = 1, hasAlpha = true) {
  const bytes = Buffer.alloc(30);
  bytes.write('RIFF', 0, 'ascii');
  bytes.writeUInt32LE(22, 4);
  bytes.write('WEBP', 8, 'ascii');
  bytes.write('VP8X', 12, 'ascii');
  bytes.writeUInt32LE(10, 16);
  bytes[20] = hasAlpha ? 0x10 : 0;
  bytes.writeUIntLE(width - 1, 24, 3);
  bytes.writeUIntLE(height - 1, 27, 3);
  return bytes;
}

test('inspects a local PNG and records dimensions, alpha metadata, and checksum without writing', () => {
  const result = inspectLocalImageCandidate({ filename: 'lilia-profile.png', bytes: PNG_1PX });
  assert.equal(result.mimeType, 'image/png');
  assert.equal(result.width, 1);
  assert.equal(result.height, 1);
  assert.equal(result.pixelCount, 1);
  assert.equal(result.hasAlphaChannel, true);
  assert.equal(result.alphaPixelInspectionRequired, true);
  assert.equal(result.byteLength, PNG_1PX.length);
  assert.equal(result.sha256, createHash('sha256').update(PNG_1PX).digest('hex'));
  assert.equal(result.status, 'qa-pending');
  assert.equal(result.humanReviewRequired, true);
  assert.equal(result.writePerformed, false);
});

test('reads JPEG dimensions and correctly reports no alpha channel', () => {
  const result = inspectLocalImageCandidate({ filename: 'scene.jpg', bytes: makeJpeg(640, 480) });
  assert.equal(result.width, 640);
  assert.equal(result.height, 480);
  assert.equal(result.aspectRatio, 1.33333);
  assert.equal(result.hasAlphaChannel, false);
});

test('reads WebP dimensions and declared alpha flag', () => {
  const result = inspectLocalImageCandidate({ filename: 'scene.webp', bytes: makeWebp(1200, 800, true) });
  assert.equal(result.width, 1200);
  assert.equal(result.height, 800);
  assert.equal(result.hasAlphaChannel, true);
});

test('rejects unsafe filenames and unsupported extensions', () => {
  for (const filename of ['../asset.png', 'folder/asset.png', 'asset.svg', 'asset.exe']) {
    assert.throws(() => inspectLocalImageCandidate({ filename, bytes: PNG_1PX }), /candidate_filename_invalid|candidate_format_or_signature_invalid/);
  }
});

test('rejects extension and binary-signature mismatches', () => {
  assert.throws(() => inspectLocalImageCandidate({ filename: 'image.jpg', bytes: PNG_1PX }), /candidate_format_or_signature_invalid/);
  assert.throws(() => inspectLocalImageCandidate({ filename: 'image.png', bytes: Buffer.from('not an image') }), /candidate_format_or_signature_invalid/);
});

test('rejects malformed image metadata and excessive pixel dimensions', () => {
  assert.throws(() => inspectLocalImageCandidate({ filename: 'broken.jpg', bytes: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) }), /candidate_jpeg_dimensions_missing/);
  assert.throws(() => inspectLocalImageCandidate({ filename: 'large.jpg', bytes: makeJpeg(2000, 2000), maxPixels: 1_000_000 }), /candidate_pixel_limit_exceeded/);
});

test('rejects empty and oversized files', () => {
  assert.throws(() => inspectLocalImageCandidate({ filename: 'empty.png', bytes: Buffer.alloc(0) }), /candidate_size_invalid/);
  assert.throws(() => inspectLocalImageCandidate({ filename: 'large.png', bytes: Buffer.concat([PNG_1PX, Buffer.alloc(1024)]), maxBytes: 1024 }), /candidate_size_invalid/);
});

test('does not mutate the supplied bytes', () => {
  const input = Buffer.from(PNG_1PX);
  const before = Buffer.from(input);
  inspectLocalImageCandidate({ filename: 'copy.png', bytes: input });
  assert.deepEqual(input, before);
});
