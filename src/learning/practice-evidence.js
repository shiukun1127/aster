'use strict';

(function attachPracticeEvidence(root, factory) {
  const api = factory();

  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }

  if (root) {
    const aster = root.ASTER || (root.ASTER = {});
    const learning = aster.learning || (aster.learning = {});
    learning.practiceEvidence = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function createPracticeEvidenceApi() {
  'use strict';

  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  // Keep the append-only event log bounded for predictable validation and backup cost.
  // At capacity, reject new events; never silently prune historical learning evidence.
  const MAX_REFS = 100;
  const MAX_PRACTICE_EVENTS = 10000;
  const CANONICAL_SUBJECTS = new Set([
    '国語', '数学', '英語', '日本史', '倫理', '理科基礎', '情報'
  ]);
  const EVENT_KEYS = new Set([
    'id', 'date', 'occurredAt', 'subject', 'questionCount', 'correctCount',
    'retryCount', 'hintCount', 'curriculumRefs', 'unitBreakdown'
  ]);
  const REF_KEYS = new Set([
    'curriculumId', 'unitId', 'curriculumName', 'unitName'
  ]);
  const BREAKDOWN_KEYS = new Set([
    'curriculumId', 'unitId', 'questionCount', 'correctCount'
  ]);

  function isPlainRecord(value, allowedKeys) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== null && Object.getPrototypeOf(prototype) !== null) return false;

    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== 'string' || !allowedKeys.has(key)) return false;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !descriptor.enumerable ||
          !Object.prototype.hasOwnProperty.call(descriptor, 'value')) return false;
    }
    return true;
  }

  function isDensePlainArray(value) {
    if (!Array.isArray(value)) return false;
    let indexCount = 0;
    for (const key of Reflect.ownKeys(value)) {
      if (key === 'length') continue;
      if (typeof key !== 'string' || !/^(0|[1-9][0-9]*)$/.test(key)) return false;
      const index = Number(key);
      if (!Number.isSafeInteger(index) || index < 0 || index >= value.length) return false;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !descriptor.enumerable ||
          !Object.prototype.hasOwnProperty.call(descriptor, 'value')) return false;
      indexCount++;
    }
    return indexCount === value.length;
  }

  function isCanonicalIdentity(value, maxLength = 128) {
    return typeof value === 'string' &&
      value.length > 0 &&
      value.length <= maxLength &&
      value === value.trim();
  }

  function isIsoDate(value) {
    if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
    const parsed = new Date(value + 'T00:00:00.000Z');
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }

  function isIsoDateTime(value) {
    if (typeof value !== 'string') return false;
    const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?)(Z|([+-])(\d{2}):(\d{2}))$/.exec(value);
    if (!match || !isIsoDate(value.slice(0, 10))) return false;
    if (match[2] !== 'Z') {
      const offsetHours = Number(match[4]);
      const offsetMinutes = Number(match[5]);
      // ISO 8601 civil offsets are bounded to 14:00 in either direction.
      if (offsetHours > 14 || offsetMinutes > 59 ||
          (offsetHours === 14 && offsetMinutes !== 0)) return false;
    }
    return Number.isFinite(Date.parse(value));
  }

  function isCount(value, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
    return Number.isSafeInteger(value) && value >= min && value <= max;
  }

  function validateCurriculumRefs(refs) {
    if (!isDensePlainArray(refs) || refs.length > MAX_REFS) {
      return { valid: false, reason: 'curriculumRefs must be a dense array of at most 100 references' };
    }
    const seen = new Set();
    for (const ref of refs) {
      if (!isPlainRecord(ref, REF_KEYS) ||
          !isCanonicalIdentity(ref.curriculumId) ||
          !isCanonicalIdentity(ref.unitId)) {
        return { valid: false, reason: 'invalid curriculum/unit reference or unknown reference key' };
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
   * Unit-level accuracy is available only from complete explicit per-unit counts.
   */
  function validatePracticeEvent(event) {
    if (!isPlainRecord(event, EVENT_KEYS)) {
      return { valid: false, reason: 'event must be a plain object with only known keys' };
    }
    if (!isCanonicalIdentity(event.id)) {
      return { valid: false, reason: 'event id must be a non-padded non-empty identifier' };
    }
    if (!isIsoDate(event.date)) return { valid: false, reason: 'date must be a valid ISO date' };
    if (!isIsoDateTime(event.occurredAt) || event.occurredAt.slice(0, 10) !== event.date) {
      return { valid: false, reason: 'occurredAt must be a valid timezone-qualified timestamp matching date' };
    }
    if (typeof event.subject !== 'string' ||
        event.subject !== event.subject.trim() ||
        !CANONICAL_SUBJECTS.has(event.subject)) {
      return { valid: false, reason: 'subject must be one of the canonical ASTER subjects without padding' };
    }
    if (!isCount(event.questionCount, { min: 1 })) {
      return { valid: false, reason: 'questionCount must be a positive safe integer' };
    }
    if (!isCount(event.correctCount, { max: event.questionCount })) {
      return { valid: false, reason: 'correctCount must be between zero and questionCount' };
    }
    if (!isCount(event.retryCount)) return { valid: false, reason: 'retryCount must be a non-negative safe integer' };
    if (!isCount(event.hintCount)) return { valid: false, reason: 'hintCount must be a non-negative safe integer' };

    const refsResult = validateCurriculumRefs(event.curriculumRefs);
    if (!refsResult.valid) return refsResult;

    if (event.unitBreakdown !== undefined) {
      if (event.curriculumRefs.length === 0 ||
          !isDensePlainArray(event.unitBreakdown) ||
          event.unitBreakdown.length !== event.curriculumRefs.length) {
        return { valid: false, reason: 'unitBreakdown must be a dense array covering every linked unit exactly once' };
      }
      const expected = new Set(event.curriculumRefs.map(ref => JSON.stringify([ref.curriculumId, ref.unitId])));
      const seen = new Set();
      let questions = 0;
      let correct = 0;
      for (const row of event.unitBreakdown) {
        if (!isPlainRecord(row, BREAKDOWN_KEYS) ||
            !isCanonicalIdentity(row.curriculumId) ||
            !isCanonicalIdentity(row.unitId)) {
          return { valid: false, reason: 'invalid unit breakdown reference or unknown breakdown key' };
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
    if (!isDensePlainArray(events)) {
      return { valid: false, reason: 'practiceEvents must be a dense array without extra properties' };
    }
    if (events.length > MAX_PRACTICE_EVENTS) {
      return { valid: false, reason: 'practiceEvents exceeds the maximum of 10000 events' };
    }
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

  return {
    MAX_PRACTICE_EVENTS,
    isIsoDate,
    isIsoDateTime,
    validateCurriculumRefs,
    validatePracticeEvent,
    validatePracticeEvents,
    summarizePracticeEvidence
  };
});
