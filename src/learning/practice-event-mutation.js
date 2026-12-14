'use strict';

const {
  MAX_PRACTICE_EVENTS,
  validatePracticeEvent
} = require('./practice-evidence');
const { readPracticeEvents } = require('./practice-event-store');

class LearningMutationValidationError extends TypeError {
  constructor(code, message) {
    super(message);
    this.name = 'LearningMutationValidationError';
    this.code = code;
  }
}

function assertJsonValue(value, path = '$', seen = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new LearningMutationValidationError('non-json-number', path + ' must contain a finite number');
    }
    return;
  }
  if (typeof value !== 'object') {
    throw new LearningMutationValidationError('non-json-value', path + ' contains a non-JSON value');
  }
  if (seen.has(value)) {
    throw new LearningMutationValidationError('circular-state', path + ' contains a circular reference');
  }
  const prototype = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) {
    throw new LearningMutationValidationError('non-plain-object', path + ' must contain only plain objects');
  }
  if (Object.getOwnPropertySymbols(value).length > 0) {
    throw new LearningMutationValidationError('symbol-key', path + ' contains symbol keys');
  }

  seen.add(value);
  if (Array.isArray(value)) {
    const ownKeys = Reflect.ownKeys(value);
    for (const key of ownKeys) {
      if (key === 'length') continue;
      if (typeof key !== 'string' || !/^(0|[1-9][0-9]*)$/.test(key) ||
          Number(key) >= value.length || String(Number(key)) !== key) {
        throw new LearningMutationValidationError('array-extra-property', path + ' contains a non-index array property');
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !descriptor.enumerable ||
          !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
        throw new LearningMutationValidationError('non-json-property', path + '[' + key + '] is not an enumerable data property');
      }
    }
    for (let index = 0; index < value.length; index++) {
      if (!Object.prototype.hasOwnProperty.call(value, index)) {
        throw new LearningMutationValidationError('sparse-array', path + ' contains an array hole');
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      assertJsonValue(descriptor.value, path + '[' + index + ']', seen);
    }
  } else {
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== 'string') {
        throw new LearningMutationValidationError('symbol-key', path + ' contains a non-string key');
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !descriptor.enumerable ||
          !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
        throw new LearningMutationValidationError('non-json-property', path + '.' + key + ' is not an enumerable data property');
      }
      assertJsonValue(descriptor.value, path + '.' + key, seen);
    }
  }
  seen.delete(value);
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

function clonePersistedState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    throw new LearningMutationValidationError('invalid-state', 'learning state must be an object');
  }
  assertJsonValue(state);
  return JSON.parse(JSON.stringify(state));
}

function validateCurriculumSubject(state, event) {
  if (event.curriculumRefs.length === 0) return;
  if (!Array.isArray(state.curricula)) {
    throw new LearningMutationValidationError(
      'missing-curricula',
      'linked practice events require the current curricula collection'
    );
  }
  for (const ref of event.curriculumRefs) {
    const curriculum = state.curricula.find(item => item && item.id === ref.curriculumId);
    if (!curriculum) {
      throw new LearningMutationValidationError(
        'missing-curriculum',
        'practice event references a curriculum that does not exist'
      );
    }
    if (curriculum.subject !== event.subject) {
      throw new LearningMutationValidationError(
        'curriculum-subject-mismatch',
        'practice event subject must match each referenced curriculum subject'
      );
    }
    if (!Array.isArray(curriculum.units) ||
        !curriculum.units.some(unit => unit && unit.id === ref.unitId)) {
      throw new LearningMutationValidationError(
        'missing-curriculum-unit',
        'practice event references a unit that does not exist in the current curriculum'
      );
    }
  }
}

/**
 * Build a pure candidate transform for AI①'s proposed stageMutation API.
 *
 * Usage after the shared contract is approved:
 * persistence.stageMutation(snapshot, mutationId, transform)
 *
 * This module never mutates or publishes the supplied canonical state and
 * never performs persistence. The caller owns a stable mutation ID; the
 * practice event's domain ID remains a separate identifier.
 */
function createPracticeEventAppendTransform(event) {
  const validation = validatePracticeEvent(event);
  if (!validation.valid) {
    return { valid: false, reason: validation.reason };
  }

  const immutableEvent = deepFreeze(JSON.parse(JSON.stringify(validation.value)));
  const transform = state => {
    const current = readPracticeEvents(state);
    if (!current.valid) {
      throw new LearningMutationValidationError(
        'invalid-existing-practice-events',
        'existing practiceEvents are malformed: ' + current.reason
      );
    }
    // Match the canonical collection and synchronous append boundaries.
    // Reject at capacity before candidate cloning or array construction.
    if (current.value.length >= MAX_PRACTICE_EVENTS) {
      throw new LearningMutationValidationError(
        'practice-event-limit-reached',
        'practice event history has reached its maximum size'
      );
    }
    if (current.value.some(item => item.id === immutableEvent.id)) {
      throw new LearningMutationValidationError(
        'duplicate-practice-event-id',
        'practice event ID already exists'
      );
    }
    validateCurriculumSubject(state, immutableEvent);

    const candidate = clonePersistedState(state);
    candidate.practiceEvents = current.value.concat(
      JSON.parse(JSON.stringify(immutableEvent))
    );
    return deepFreeze(candidate);
  };

  return {
    valid: true,
    eventId: immutableEvent.id,
    transform
  };
}

module.exports = {
  LearningMutationValidationError,
  createPracticeEventAppendTransform
};
