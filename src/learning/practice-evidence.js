'use strict';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_REFS = 100;

function isIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isIsoDateTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return false;
  return isIsoDate(value.slice(0, 10)) && Number.isFinite(Date.parse(value));
}

function isCount(value, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  return Number.isSafeInteger(value) && value >= min && value <= max;
}

function validateCurriculumRefs(refs) {
  if (!Array.isArray(refs) || refs.length > MAX_REFS) {
    return { valid: false, reason: 'curriculumRefs must be an array of at most 100 references' };
  }
  const seen = new Set();
  for (const ref of refs) {
    if (!ref || typeof ref !== 'object' || Array.isArray(ref) ||
        typeof ref.curriculumId !== 'string' || !ref.curriculumId.trim() ||
        ref.curriculumId.length > 128 ||
        typeof ref.unitId !== 'string' || !ref.unitId.trim() || ref.unitId.length > 128) {
      return { valid: false, reason: 'invalid curriculum/unit reference' };
    }
    const key = JSON.stringify([ref.curriculumId, ref.unitId]);
    if (seen.has(key)) return { valid: false, reason: 'duplicate curriculum/unit reference' };
    seen.add(key);
    if (ref.curriculumName !== undefined &&
        (typeof ref.curriculumName !== 'string' || ref.curriculumName.length > 100)) {
      return { valid: false, reason: 'invalid curriculum snapshot label' };
    }
    if (ref.unitName !== undefined &&
        (typeof ref.unitName !== 'string' || ref.unitName.length > 100)) {
      return { valid: false, reason: 'invalid unit snapshot label' };
    }
  }
  return { valid: true };
}

/**
 * Validate one immutable practice-session event.
 *
 * A linked session may reference several units, but unit-level accuracy is
 * unavailable unless a complete, explicit per-unit breakdown is supplied.
 * No proportional or equal allocation is ever inferred.
 */
function validatePracticeEvent(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) {
    return { valid: false, reason: 'event must be an object' };
  }
  if (typeof event.id !== 'string' || !event.id.trim() || event.id.length > 128) {
    return { valid: false, reason: 'event id is required' };
  }
  if (!isIsoDate(event.date)) return { valid: false, reason: 'date must be a valid ISO date' };
  if (!isIsoDateTime(event.occurredAt) || event.occurredAt.slice(0, 10) !== event.date) {
    return { valid: false, reason: 'occurredAt must be a valid timezone-qualified timestamp matching date' };
  }
  if (typeof event.subject !== 'string' || !event.subject.trim() || event.subject.length > 80) {
    return { valid: false, reason: 'subject is required' };
  }
  if (!isCount(event.questionCount, { min: 1 })) {
    return { valid: false, reason: 'questionCount must be a positive integer' };
  }
  if (!isCount(event.correctCount, { max: event.questionCount })) {
    return { valid: false, reason: 'correctCount must be between zero and questionCount' };
  }
  if (!isCount(event.retryCount)) return { valid: false, reason: 'retryCount must be a non-negative integer' };
  if (!isCount(event.hintCount)) return { valid: false, reason: 'hintCount must be a non-negative integer' };

  const refsResult = validateCurriculumRefs(event.curriculumRefs);
  if (!refsResult.valid) return refsResult;

  if (event.unitBreakdown !== undefined) {
    if (event.curriculumRefs.length === 0 || !Array.isArray(event.unitBreakdown) ||
        event.unitBreakdown.length !== event.curriculumRefs.length) {
      return { valid: false, reason: 'unitBreakdown must cover every linked unit exactly once' };
    }
    const expected = new Set(event.curriculumRefs.map(ref => JSON.stringify([ref.curriculumId, ref.unitId])));
    const seen = new Set();
    let questions = 0;
    let correct = 0;
    for (const row of event.unitBreakdown) {
      if (!row || typeof row !== 'object' || Array.isArray(row) ||
          typeof row.curriculumId !== 'string' || typeof row.unitId !== 'string') {
        return { valid: false, reason: 'invalid unit breakdown reference' };
      }
      const key = JSON.stringify([row.curriculumId, row.unitId]);
      if (!expected.has(key) || seen.has(key)) {
        return { valid: false, reason: 'unit breakdown references must match linked units exactly once' };
      }
      if (!isCount(row.questionCount, { min: 1 }) ||
          !isCount(row.correctCount, { max: row.questionCount })) {
        return { valid: false, reason: 'invalid per-unit question/correct counts' };
      }
      seen.add(key);
      questions += row.questionCount;
      correct += row.correctCount;
    }
    if (questions !== event.questionCount || correct !== event.correctCount) {
      return { valid: false, reason: 'per-unit totals must equal session totals' };
    }
  }

  return { valid: true, value: {
    id: event.id,
    date: event.date,
    occurredAt: event.occurredAt,
    subject: event.subject,
    questionCount: event.questionCount,
    correctCount: event.correctCount,
    retryCount: event.retryCount,
    hintCount: event.hintCount,
    curriculumRefs: event.curriculumRefs.map(ref => ({ ...ref })),
    ...(event.unitBreakdown === undefined ? {} : {
      unitBreakdown: event.unitBreakdown.map(row => ({ ...row }))
    })
  } };
}

/** Reject the entire imported collection on malformed or duplicate event IDs. */
function validatePracticeEvents(events) {
  if (!Array.isArray(events)) return { valid: false, reason: 'practiceEvents must be an array' };
  const seen = new Set();
  const values = [];
  for (let index = 0; index < events.length; index++) {
    const result = validatePracticeEvent(events[index]);
    if (!result.valid) return { valid: false, index, reason: result.reason };
    if (seen.has(result.value.id)) return { valid: false, index, reason: 'duplicate practice event id' };
    seen.add(result.value.id);
    values.push(result.value);
  }
  return { valid: true, value: values };
}

/**
 * Summarize only explicit per-unit breakdowns. Sessions without a breakdown
 * remain linked session evidence and are intentionally excluded from unit accuracy.
 */
function summarizePracticeEvidence(events) {
  const validation = validatePracticeEvents(events);
  if (!validation.valid) return validation;
  const units = new Map();
  const sessionSummary = {
    sessionCount: validation.value.length,
    questionCount: 0,
    correctCount: 0,
    retryCount: 0,
    hintCount: 0
  };
  for (const event of validation.value) {
    sessionSummary.questionCount += event.questionCount;
    sessionSummary.correctCount += event.correctCount;
    sessionSummary.retryCount += event.retryCount;
    sessionSummary.hintCount += event.hintCount;
    if (!Array.isArray(event.unitBreakdown)) continue;
    for (const row of event.unitBreakdown) {
      const key = JSON.stringify([row.curriculumId, row.unitId]);
      const current = units.get(key) || {
        curriculumId: row.curriculumId,
        unitId: row.unitId,
        questionCount: 0,
        correctCount: 0,
        sessionCount: 0,
        latestDate: null
      };
      current.questionCount += row.questionCount;
      current.correctCount += row.correctCount;
      current.sessionCount += 1;
      if (!current.latestDate || event.date > current.latestDate) current.latestDate = event.date;
      units.set(key, current);
    }
  }
  return {
    valid: true,
    sessionSummary,
    units: [...units.values()].map(unit => ({
      ...unit,
      accuracy: unit.questionCount > 0 ? unit.correctCount / unit.questionCount : null
    }))
  };
}

module.exports = {
  isIsoDate,
  isIsoDateTime,
  validateCurriculumRefs,
  validatePracticeEvent,
  validatePracticeEvents,
  summarizePracticeEvidence
};
