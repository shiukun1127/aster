'use strict';

const {
  MAX_PRACTICE_EVENTS,
  validatePracticeEvent,
  validatePracticeEvents
} = require('./practice-evidence');

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

/**
 * Read the append-only practice event collection.
 * A missing collection is the legacy-compatible empty state; malformed data
 * fails closed and is never silently replaced.
 */
function readPracticeEvents(db) {
  if (!db || typeof db !== 'object' || Array.isArray(db)) {
    return { valid: false, reason: 'database must be an object' };
  }
  if (!hasOwn(db, 'practiceEvents')) return { valid: true, value: [] };
  return validatePracticeEvents(db.practiceEvents);
}

/**
 * Append one immutable practice event using ASTER's synchronous boolean save()
 * contract. The previous collection reference (or absence) is restored exactly
 * when persistence fails. No edit/delete operation is exposed.
 */
function appendPracticeEvent(db, event, save) {
  if (!db || typeof db !== 'object' || Array.isArray(db)) {
    return { saved: false, reason: 'database must be an object' };
  }
  if (typeof save !== 'function') {
    return { saved: false, reason: 'save callback is required' };
  }

  const current = readPracticeEvents(db);
  if (!current.valid) {
    return { saved: false, reason: 'existing-practice-events-invalid', detail: current.reason };
  }

  // Enforce the shared cap on append as well as collection validation.
  // Reject before candidate normalization or persistence; never prune history.
  if (current.value.length >= MAX_PRACTICE_EVENTS) {
    return { saved: false, reason: 'practice-event-limit-reached' };
  }

  const candidate = validatePracticeEvent(event);
  if (!candidate.valid) {
    return { saved: false, reason: 'invalid-event', detail: candidate.reason };
  }
  if (current.value.some(item => item.id === candidate.value.id)) {
    return { saved: false, reason: 'duplicate-event-id' };
  }

  const hadCollection = hasOwn(db, 'practiceEvents');
  const previousCollection = db.practiceEvents;
  const nextEvents = current.value.concat(candidate.value).map(deepFreeze);
  db.practiceEvents = Object.freeze(nextEvents);

  let committed = false;
  try {
    committed = save() === true;
  } catch (error) {
    if (hadCollection) db.practiceEvents = previousCollection;
    else delete db.practiceEvents;
    return {
      saved: false,
      reason: 'save-threw',
      detail: error && typeof error.message === 'string' ? error.message : 'unknown save error'
    };
  }

  if (!committed) {
    if (hadCollection) db.practiceEvents = previousCollection;
    else delete db.practiceEvents;
    return { saved: false, reason: 'save-failed' };
  }

  return { saved: true, eventId: candidate.value.id };
}

module.exports = {
  readPracticeEvents,
  appendPracticeEvent
};
