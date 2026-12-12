'use strict';

const SUBJECTS = new Set(['国語', '数学', '英語', '日本史', '倫理', '理科基礎', '情報']);
const MAX_RECORDS = 20000;
const MAX_FINDINGS = 500;
const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

/**
 * Read-only structural audit for ASTER's local study database.
 * Findings intentionally contain indexes and field names only, never user text.
 */
function auditStudyDatabase(database, options = {}) {
  const maxFindings = options.maxFindings === undefined ? MAX_FINDINGS : options.maxFindings;
  if (!Number.isInteger(maxFindings) || maxFindings < 1 || maxFindings > MAX_FINDINGS) {
    throw new TypeError('maxFindings must be an integer from 1 to 500');
  }

  const findings = [];
  const counts = { errors: 0, warnings: 0, info: 0 };
  let truncated = false;

  function add(severity, code, collection, index, field) {
    counts[severity] += 1;
    if (findings.length < maxFindings) {
      findings.push({ severity, code, collection, index, field });
    } else {
      truncated = true;
    }
  }

  if (!isPlainObject(database) || Object.keys(database).some(key => DANGEROUS_KEYS.has(key))) {
    add('errors', 'invalid_database_object', 'database', null, null);
    return deepFreeze({
      schema_version: 1, read_only: true, safe_to_repair_automatically: false,
      collections: {}, counts, findings, truncated
    });
  }

  const records = database.records;
  if (!Array.isArray(records)) {
    add('errors', 'invalid_collection', 'records', null, null);
    return deepFreeze({
      schema_version: 1, read_only: true, safe_to_repair_automatically: false,
      collections: { records: { total: 0, valid: 0 } }, counts, findings, truncated
    });
  }
  if (records.length > MAX_RECORDS) {
    add('errors', 'collection_limit_exceeded', 'records', null, 'length');
    return deepFreeze({
      schema_version: 1, read_only: true, safe_to_repair_automatically: false,
      collections: { records: { total: records.length, valid: 0 } }, counts, findings, truncated
    });
  }

  const ids = new Map();
  const fingerprints = new Map();
  let valid = 0;

  records.forEach((record, index) => {
    if (!isPlainObject(record) || Object.keys(record).some(key => DANGEROUS_KEYS.has(key))) {
      add('errors', 'invalid_record_object', 'records', index, null);
      return;
    }

    let rowValid = true;
    if (record.id !== undefined) {
      if (typeof record.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(record.id)) {
        add('errors', 'invalid_record_id', 'records', index, 'id');
        rowValid = false;
      } else if (ids.has(record.id)) {
        add('errors', 'duplicate_record_id', 'records', index, 'id');
        add('info', 'duplicate_id_first_seen', 'records', ids.get(record.id), 'id');
        rowValid = false;
      } else {
        ids.set(record.id, index);
      }
    } else {
      add('info', 'record_id_missing', 'records', index, 'id');
    }

    if (!validDate(record.date)) {
      add('errors', 'invalid_record_date', 'records', index, 'date');
      rowValid = false;
    }
    if (!SUBJECTS.has(record.subject)) {
      add('errors', 'unknown_subject', 'records', index, 'subject');
      rowValid = false;
    }
    const minutes = Number(record.minutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      add('errors', 'invalid_record_minutes', 'records', index, 'minutes');
      rowValid = false;
    } else if (minutes > 600) {
      add('warnings', 'unusually_long_record', 'records', index, 'minutes');
    }
    if (record.difficulty !== undefined && !['easy', 'normal', 'hard'].includes(record.difficulty)) {
      add('errors', 'invalid_record_difficulty', 'records', index, 'difficulty');
      rowValid = false;
    }

    if (validDate(record.date) && SUBJECTS.has(record.subject) && Number.isInteger(minutes) && minutes > 0) {
      const fingerprint = [record.date, record.subject, minutes, record.difficulty || 'normal'].join('|');
      if (fingerprints.has(fingerprint)) {
        add('warnings', 'possible_duplicate_record', 'records', index, 'date,subject,minutes,difficulty');
      } else {
        fingerprints.set(fingerprint, index);
      }
    }
    if (rowValid) valid += 1;
  });

  return deepFreeze({
    schema_version: 1,
    read_only: true,
    safe_to_repair_automatically: false,
    collections: { records: { total: records.length, valid } },
    counts,
    findings,
    truncated
  });
}

module.exports = { auditStudyDatabase };
