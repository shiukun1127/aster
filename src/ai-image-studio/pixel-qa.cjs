'use strict';

const DEFAULT_MAX_PIXELS = 40_000_000;

/**
 * Inspects decoded RGBA pixel data supplied by a trusted local decoder/canvas.
 * This function does not decode files, access the filesystem, or mutate input.
 */
function inspectDecodedRgba({
  width,
  height,
  data,
  requireTransparency = false,
  minSafeMarginPx = 0,
  maxPixels = DEFAULT_MAX_PIXELS
} = {}) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw new TypeError('pixel_qa_dimensions_invalid');
  }
  const pixelCount = width * height;
  if (!Number.isSafeInteger(maxPixels) || maxPixels < 1 || pixelCount > maxPixels) {
    throw new RangeError('pixel_qa_pixel_limit_exceeded');
  }
  if (!Number.isSafeInteger(minSafeMarginPx) || minSafeMarginPx < 0 ||
      minSafeMarginPx * 2 >= Math.min(width, height)) {
    throw new RangeError('pixel_qa_safe_margin_invalid');
  }
  if (!(Buffer.isBuffer(data) || data instanceof Uint8Array) || data.byteLength !== pixelCount * 4) {
    throw new TypeError('pixel_qa_rgba_length_invalid');
  }

  let transparentPixelCount = 0;
  let opaquePixelCount = 0;
  let semiTransparentPixelCount = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let pixel = 0; pixel < pixelCount; pixel++) {
    const alpha = data[pixel * 4 + 3];
    if (alpha === 0) {
      transparentPixelCount++;
      continue;
    }
    if (alpha === 255) opaquePixelCount++;
    else semiTransparentPixelCount++;

    const x = pixel % width;
    const y = Math.floor(pixel / width);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const issues = [];
  if (maxX < 0) issues.push('image_has_no_visible_pixels');
  if (requireTransparency && transparentPixelCount === 0) issues.push('required_transparency_missing');
  if (requireTransparency && opaquePixelCount === 0) issues.push('image_has_no_fully_opaque_pixels');
  if (!requireTransparency && transparentPixelCount > 0) issues.push('unexpected_transparent_pixels');

  const contentBounds = maxX < 0 ? null : {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1
  };
  const safeMargins = contentBounds === null ? null : {
    left: minX,
    top: minY,
    right: width - 1 - maxX,
    bottom: height - 1 - maxY
  };
  const safeMarginPass = safeMargins !== null &&
    safeMargins.left >= minSafeMarginPx &&
    safeMargins.top >= minSafeMarginPx &&
    safeMargins.right >= minSafeMarginPx &&
    safeMargins.bottom >= minSafeMarginPx;
  if (contentBounds !== null && !safeMarginPass) issues.push('content_outside_safe_margins');

  return Object.freeze({
    valid: issues.length === 0,
    issues,
    width,
    height,
    pixelCount,
    transparentPixelCount,
    opaquePixelCount,
    semiTransparentPixelCount,
    contentBounds,
    safeMargins,
    minSafeMarginPx,
    transparencyVerified: transparentPixelCount > 0 && opaquePixelCount > 0,
    readOnly: true
  });
}

module.exports = { inspectDecodedRgba, DEFAULT_MAX_PIXELS };
