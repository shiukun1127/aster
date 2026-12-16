'use strict';

const { createHash } = require('node:crypto');

const DEFAULT_MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_BYTES_LIMIT = 16 * 1024 * 1024;
const DEFAULT_MAX_PIXELS = 40_000_000;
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

function dimensions(width, height, hasAlphaChannel, format) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw new Error('candidate_dimensions_invalid');
  }
  return {
    width,
    height,
    pixelCount: width * height,
    aspectRatio: Number((width / height).toFixed(5)),
    hasAlphaChannel,
    alphaPixelInspectionRequired: hasAlphaChannel,
    format
  };
}

function readPngMetadata(bytes) {
  if (bytes.length < 33 || bytes.readUInt32BE(8) !== 13 || bytes.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('candidate_png_header_invalid');
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  const bitDepth = bytes[24];
  const colorType = bytes[25];
  if (![1, 2, 4, 8, 16].includes(bitDepth) || ![0, 2, 3, 4, 6].includes(colorType)) {
    throw new Error('candidate_png_header_invalid');
  }

  let hasTransparency = colorType === 4 || colorType === 6;
  let offset = 8;
  let sawEnd = false;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    if (length > bytes.length - offset - 12) throw new Error('candidate_png_chunk_invalid');
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    if (type === 'tRNS') hasTransparency = true;
    offset += length + 12;
    if (type === 'IEND') {
      sawEnd = true;
      break;
    }
  }
  if (!sawEnd) throw new Error('candidate_png_truncated');
  return dimensions(width, height, hasTransparency, 'png');
}

function readJpegMetadata(bytes) {
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error('candidate_jpeg_marker_invalid');
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) break;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) throw new Error('candidate_jpeg_truncated');
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) throw new Error('candidate_jpeg_segment_invalid');
    const isStartOfFrame = [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker);
    if (isStartOfFrame) {
      if (length < 8) throw new Error('candidate_jpeg_frame_invalid');
      return dimensions(bytes.readUInt16BE(offset + 5), bytes.readUInt16BE(offset + 3), false, 'jpeg');
    }
    offset += length;
  }
  throw new Error('candidate_jpeg_dimensions_missing');
}

function readWebpMetadata(bytes) {
  if (bytes.length < 30) throw new Error('candidate_webp_truncated');
  const riffLength = bytes.readUInt32LE(4);
  if (riffLength + 8 > bytes.length) throw new Error('candidate_webp_truncated');
  let offset = 12;
  while (offset + 8 <= riffLength + 8) {
    const type = bytes.toString('ascii', offset, offset + 4);
    const length = bytes.readUInt32LE(offset + 4);
    const data = offset + 8;
    if (length > riffLength + 8 - data) throw new Error('candidate_webp_chunk_invalid');
    if (type === 'VP8X') {
      if (length < 10) throw new Error('candidate_webp_header_invalid');
      const width = 1 + bytes.readUIntLE(data + 4, 3);
      const height = 1 + bytes.readUIntLE(data + 7, 3);
      return dimensions(width, height, (bytes[data] & 0x10) !== 0, 'webp');
    }
    offset = data + length + (length % 2);
  }
  throw new Error('candidate_webp_dimensions_missing');
}

function readImageMetadata(bytes, mimeType) {
  if (mimeType === 'image/png') return readPngMetadata(bytes);
  if (mimeType === 'image/jpeg') return readJpegMetadata(bytes);
  if (mimeType === 'image/webp') return readWebpMetadata(bytes);
  throw new Error('candidate_format_unsupported');
}

/**
 * Inspects user-selected local image bytes without writing, moving, or modifying them.
 * Header metadata is parsed; full pixel decoding and visual approval remain separate gates.
 */
function inspectLocalImageCandidate({
  filename,
  bytes,
  maxBytes = DEFAULT_MAX_IMAGE_BYTES,
  maxPixels = DEFAULT_MAX_PIXELS
} = {}) {
  if (typeof filename !== 'string' || filename.length < 5 || filename.length > 160 ||
      filename.includes('/') || filename.includes('\\') || filename === '.' || filename === '..') {
    throw new TypeError('candidate_filename_invalid');
  }
  if (!Number.isInteger(maxBytes) || maxBytes < 1024 || maxBytes > MAX_IMAGE_BYTES_LIMIT) {
    throw new RangeError('candidate_max_bytes_invalid');
  }
  if (!Number.isSafeInteger(maxPixels) || maxPixels < 1 || maxPixels > 100_000_000) {
    throw new RangeError('candidate_max_pixels_invalid');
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

  const image = readImageMetadata(data, detectedMime);
  if (image.pixelCount > maxPixels) throw new Error('candidate_pixel_limit_exceeded');

  return Object.freeze({
    filename,
    mimeType: detectedMime,
    byteLength: data.length,
    sha256: createHash('sha256').update(data).digest('hex'),
    ...image,
    status: 'qa-pending',
    humanReviewRequired: true,
    writePerformed: false
  });
}

module.exports = {
  inspectLocalImageCandidate,
  DEFAULT_MAX_IMAGE_BYTES,
  MAX_IMAGE_BYTES_LIMIT,
  DEFAULT_MAX_PIXELS,
  detectImageMime,
  readImageMetadata
};
