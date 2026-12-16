'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { inspectLocalImageCandidate } = require('../src/ai-image-studio/candidate-intake.cjs');

const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a7sAAAAASUVORK5CYII=', 'base64');
const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
const WEBP_HEADER = Buffer.from('RIFF0000WEBP', 'ascii');

test('inspects a local PNG and records a stable checksum without writing it', () => {
  const result = inspectLocalImageCandidate({ filename: 'lilia-profile.png', bytes: PNG_1PX });
  assert.equal(result.mimeType, 'image/png');
  assert.equal(result.byteLength, PNG_1PX.length);
  assert.equal(result.sha256, createHash('sha256').update(PNG_1PX).digest('hex'));
  assert.equal(result.status, 'qa-pending');
  assert.equal(result.humanReviewRequired, true);
  assert.equal(result.writePerformed, false);
});

test('accepts matching JPEG and WebP signatures', () => {
  assert.equal(inspectLocalImageCandidate({ filename: 'scene.jpg', bytes: JPEG_HEADER }).mimeType, 'image/jpeg');
  assert.equal(inspectLocalImageCandidate({ filename: 'scene.webp', bytes: WEBP_HEADER }).mimeType, 'image/webp');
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
