'use strict';

(function exposeReviewWorkflow(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ASTERImageStudioReviewWorkflow = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createReviewWorkflow() {
  const CATEGORIES = new Set([
    'character-profile', 'character-sd', 'character-expression',
    'background', 'event-illustration', 'ui-decoration'
  ]);
  const SURFACES = new Set([
    'profile', 'character-detail', 'party-card', 'home-main', 'home-sub',
    'story-dialogue', 'story-scene', 'event', 'collection', 'ui'
  ]);

  function createReviewRecord(input = {}) {
    const errors = [];
    if (typeof input.assetId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,159}$/.test(input.assetId)) errors.push('asset_id_invalid');
    if (!CATEGORIES.has(input.category)) errors.push('category_invalid');
    if (!SURFACES.has(input.intendedSurface)) errors.push('surface_invalid');
    if (typeof input.filename !== 'string' || input.filename.length < 1 || input.filename.length > 160 || /[\\/]/.test(input.filename)) errors.push('filename_invalid');
    if (typeof input.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(input.sha256)) errors.push('checksum_invalid');
    if (typeof input.source !== 'string' || input.source.trim().length < 3 || input.source.length > 500) errors.push('source_invalid');
    if (!Number.isSafeInteger(input.byteLength) || input.byteLength < 1) errors.push('byte_length_invalid');
    if (!Number.isSafeInteger(input.width) || input.width < 1 || !Number.isSafeInteger(input.height) || input.height < 1) errors.push('dimensions_invalid');
    if (!input.qa || typeof input.qa !== 'object' || !Array.isArray(input.qa.findings)) errors.push('qa_invalid');
    if (errors.length) return { valid: false, errors };

    const now = typeof input.createdAt === 'string' && Number.isFinite(Date.parse(input.createdAt))
      ? new Date(input.createdAt).toISOString() : new Date().toISOString();
    return {
      valid: true,
      record: Object.freeze({
        schemaVersion: 1,
        assetId: input.assetId,
        category: input.category,
        intendedSurface: input.intendedSurface,
        filename: input.filename,
        sha256: input.sha256,
        source: input.source.trim(),
        byteLength: input.byteLength,
        width: input.width,
        height: input.height,
        qa: {
          transparentPixels: Number(input.qa.transparentPixels) || 0,
          transparentRatio: Number(input.qa.transparentRatio) || 0,
          safeMargins: input.qa.safeMargins === true,
          findings: input.qa.findings.map(item => ({
            code: String(item.code || item).slice(0, 80),
            severity: item.severity === 'error' ? 'error' : 'warning'
          }))
        },
        status: 'qa-pending',
        approvalChecksum: null,
        reviewedAt: null,
        createdAt: now,
        updatedAt: now
      })
    };
  }

  function decideReviewRecord(record, decision, checksum, reviewedAt) {
    if (!record || record.schemaVersion !== 1 || !/^[a-f0-9]{64}$/.test(record.sha256 || '')) {
      return { valid: false, error: 'review_record_invalid' };
    }
    if (checksum !== record.sha256) return { valid: false, error: 'review_checksum_mismatch' };
    if (!['approved', 'rejected'].includes(decision)) return { valid: false, error: 'review_decision_invalid' };
    if (record.status !== 'qa-pending') return { valid: false, error: 'review_transition_invalid' };
    if (decision === 'approved' && record.qa?.findings?.some(item => item.severity === 'error')) {
      return { valid: false, error: 'review_qa_blocking_error' };
    }
    const timestamp = reviewedAt || new Date().toISOString();
    if (!Number.isFinite(Date.parse(timestamp))) return { valid: false, error: 'review_timestamp_invalid' };
    return {
      valid: true,
      record: Object.freeze({
        ...record,
        status: decision,
        approvalChecksum: decision === 'approved' ? record.sha256 : null,
        reviewedAt: new Date(timestamp).toISOString(),
        updatedAt: new Date(timestamp).toISOString()
      })
    };
  }

  function hasExactApproval(record, checksum) {
    return !!record && record.status === 'approved' &&
      typeof checksum === 'string' && checksum === record.sha256 &&
      record.approvalChecksum === checksum;
  }

  return Object.freeze({ createReviewRecord, decideReviewRecord, hasExactApproval });
});
