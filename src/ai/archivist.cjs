'use strict';

const CATEGORIES = Object.freeze([
  'study_pattern', 'subject_preference', 'planning_constraint', 'learning_strategy'
]);

function validTimestamp(value) {
  if (typeof value !== 'string' || value.length > 40) return false;
  const time = Date.parse(value);
  return Number.isFinite(time);
}

function buildMemoryCandidate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('input must be an object');
  if (!CATEGORIES.includes(input.category)) throw new TypeError('unsupported memory category');
  if (typeof input.content !== 'string' || input.content.trim().length < 5 || input.content.length > 240) {
    throw new TypeError('memory content must be 5 to 240 characters');
  }
  if (!Array.isArray(input.evidenceRefs) || input.evidenceRefs.length < 1 || input.evidenceRefs.length > 10 ||
      input.evidenceRefs.some(ref => typeof ref !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(ref))) {
    throw new TypeError('one to ten safe evidence references are required');
  }
  if (typeof input.confidence !== 'number' || !Number.isFinite(input.confidence) || input.confidence < 0.5 || input.confidence > 1) {
    throw new RangeError('confidence must be between 0.5 and 1');
  }
  if (!validTimestamp(input.createdAt) || !validTimestamp(input.reviewAt)) {
    throw new TypeError('createdAt and reviewAt must be valid timestamps');
  }
  if (Date.parse(input.reviewAt) <= Date.parse(input.createdAt)) {
    throw new RangeError('reviewAt must be later than createdAt');
  }

  return {
    category: input.category,
    content: input.content.trim(),
    evidence_refs: [...new Set(input.evidenceRefs)],
    confidence: input.confidence,
    created_at: input.createdAt,
    review_at: input.reviewAt,
    user_approved: false
  };
}

function createArchivistAdapter() {
  return async function archivistAdapter(request) {
    const candidate = buildMemoryCandidate(request.context);
    return {
      schema_version: 1,
      request_id: request.request_id,
      status: 'ok',
      summary: '根拠のある学習メモ候補を作成しました。保存前に内容を確認できます。',
      findings: [{
        claim: '長期記憶として確認できる候補を1件作成しました。',
        evidence: candidate.evidence_refs,
        confidence: candidate.confidence
      }],
      proposals: [{
        proposal_id: 'memory_' + request.request_id,
        action_type: 'memory.candidate',
        description: '学習メモ候補を確認し、必要なら保存する。',
        payload: candidate,
        requires_confirmation: true
      }],
      uncertainties: ['この候補は未承認です。本人が確認するまで長期記憶には保存しません。']
    };
  };
}

module.exports = { CATEGORIES, buildMemoryCandidate, createArchivistAdapter };
