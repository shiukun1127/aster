'use strict';

(function exposePixelQa(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ASTERImageStudioPixelQA = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createPixelQa() {
  const DEFAULT_MAX_PIXELS = 40_000_000;

  function analyzeDecodedRgba({
    width,
    height,
    data,
    requireTransparency = false,
    alphaThreshold = 8,
    safeMarginRatio = 0.04,
    maxPixels = DEFAULT_MAX_PIXELS
  } = {}) {
    if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
      throw new TypeError('pixel_qa_dimensions_invalid');
    }
    const pixelCount = width * height;
    if (!Number.isSafeInteger(maxPixels) || maxPixels < 1 || pixelCount > maxPixels) {
      throw new RangeError('pixel_qa_pixel_limit_exceeded');
    }
    if (!(data instanceof Uint8Array) && !(data instanceof Uint8ClampedArray) || data.length !== pixelCount * 4) {
      throw new TypeError('pixel_qa_rgba_data_invalid');
    }
    if (!Number.isInteger(alphaThreshold) || alphaThreshold < 0 || alphaThreshold > 254) {
      throw new RangeError('pixel_qa_alpha_threshold_invalid');
    }
    if (typeof safeMarginRatio !== 'number' || !Number.isFinite(safeMarginRatio) ||
        safeMarginRatio < 0 || safeMarginRatio > 0.2) {
      throw new RangeError('pixel_qa_safe_margin_invalid');
    }
    if (typeof requireTransparency !== 'boolean') {
      throw new TypeError('pixel_qa_transparency_requirement_invalid');
    }

    let transparentPixels = 0;
    let semiTransparentPixels = 0;
    let opaquePixels = 0;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const alpha = data[(y * width + x) * 4 + 3];
        if (alpha <= alphaThreshold) {
          transparentPixels++;
          continue;
        }
        if (alpha >= 255 - alphaThreshold) opaquePixels++;
        else semiTransparentPixels++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }

    const hasVisibleContent = maxX >= 0;
    const visibleBounds = hasVisibleContent ? { left: minX, top: minY, right: maxX, bottom: maxY } : null;
    const margins = hasVisibleContent
      ? { left: minX, top: minY, right: width - 1 - maxX, bottom: height - 1 - maxY }
      : null;
    const requiredHorizontalMargin = Math.ceil(width * safeMarginRatio);
    const requiredVerticalMargin = Math.ceil(height * safeMarginRatio);
    const touchesEdge = hasVisibleContent && Object.values(margins).some(value => value === 0);
    const safeMargins = hasVisibleContent &&
      margins.left >= requiredHorizontalMargin &&
      margins.right >= requiredHorizontalMargin &&
      margins.top >= requiredVerticalMargin &&
      margins.bottom >= requiredVerticalMargin;

    const findings = [];
    if (!hasVisibleContent) findings.push({ code: 'no_visible_pixels', severity: 'error' });
    if (requireTransparency && transparentPixels === 0) {
      findings.push({ code: 'transparency_not_found', severity: 'error' });
    }
    if (touchesEdge) findings.push({ code: 'visible_content_touches_edge', severity: 'warning' });
    if (hasVisibleContent && !safeMargins) {
      findings.push({ code: 'safe_margin_below_target', severity: 'warning' });
    }

    return Object.freeze({
      width,
      height,
      pixelCount,
      transparentPixels,
      semiTransparentPixels,
      opaquePixels,
      transparentRatio: Number((transparentPixels / pixelCount).toFixed(6)),
      hasVisibleContent,
      visibleBounds,
      margins,
      requiredMargins: {
        horizontal: requiredHorizontalMargin,
        vertical: requiredVerticalMargin
      },
      touchesEdge,
      safeMargins,
      requireTransparency,
      findings,
      reviewStatus: 'qa-pending',
      humanReviewRequired: true,
      autoApproved: false
    });
  }

  return Object.freeze({ analyzeDecodedRgba, DEFAULT_MAX_PIXELS });
});
