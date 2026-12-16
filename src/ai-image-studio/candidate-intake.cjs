'use strict';

const { createHash } = require('node:crypto');

const DEFAULT_MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_BYTES_LIMIT = 16 * 1024 * 1024;
const EXTENSION_TO_MIME = Object.freeze({
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
});

function detectImageMime(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/**
 * Inspects user-selected local image bytes without writing, moving, or modifying them.
 * This is an intake gate, not a full decoder or visual-quality approval.
 */
function inspectLocalImageCandidate({ filename, bytes, maxBytes = DEFAULT_MAX_IMAGE_BYTES } = {}) {
  if (typeof filename !== 'string' || filename.length < 5 || filename.length > 160 ||
      filename.includes('/') || filename.includes('\\') || filename === '.' || filename === '..') {
    throw new TypeError('candidate_filename_invalid');
  }
  if (!Number.isInteger(maxBytes) || maxBytes < 1024 || maxBytes > MAX_IMAGE_BYTES_LIMIT) {
    throw new RangeError('candidate_max_bytes_invalid');
  }
  if (!Buffer.isBuffer(bytes) && !(bytes instanceof Uint8Array)) {
    throw new TypeError('candidate_bytes_must_be_buffer');
  }

  const data = Buffer.from(bytes);
  if (data.length === 0 || data.length > maxBytes) throw new Error('candidate_size_invalid');

  const extension = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  const expectedMime = EXTENSION_TO_MIME[extension];
  const detectedMime = detectImageMime(data);
  if (!expectedMime || !detectedMime || expectedMime !== detectedMime) {
    throw new Error('candidate_format_or_signature_invalid');
  }

  return Object.freeze({
    filename,
    mimeType: detectedMime,
    byteLength: data.length,
    sha256: createHash('sha256').update(data).digest('hex'),
    status: 'qa-pending',
    humanReviewRequired: true,
    writePerformed: false
  });
}

module.exports = {
  inspectLocalImageCandidate,
  DEFAULT_MAX_IMAGE_BYTES,
  MAX_IMAGE_BYTES_LIMIT,
  detectImageMime
};
