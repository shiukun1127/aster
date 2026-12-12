'use strict';

const crypto = require('node:crypto');

const FORMAT = 'aster-backup';
const VERSION = 1;
const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
const MAX_NODES = 100000;
const MAX_DEPTH = 30;
const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function canonicalize(value, state = { nodes: 0 }, depth = 0) {
  state.nodes += 1;
  if (state.nodes > MAX_NODES || depth > MAX_DEPTH) throw new TypeError('backup payload exceeds structural limits');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('backup payload contains a non-finite number');
    return value;
  }
  if (Array.isArray(value)) return value.map(item => canonicalize(item, state, depth + 1));
  if (!isPlainObject(value)) throw new TypeError('backup payload must contain only plain JSON data');
  const result = {};
  for (const key of Object.keys(value).sort()) {
    if (DANGEROUS_KEYS.has(key)) throw new TypeError('backup payload contains a dangerous key');
    result[key] = canonicalize(value[key], state, depth + 1);
  }
  return result;
}

function stableJson(value) {
  return JSON.stringify(canonicalize(value));
}

function sha256(value) {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function validTimestamp(value) {
  return typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value;
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

function createBackupEnvelope(database, options = {}) {
  if (!isPlainObject(database)) throw new TypeError('database must be a plain object');
  const createdAt = options.createdAt === undefined ? new Date().toISOString() : options.createdAt;
  if (!validTimestamp(createdAt)) throw new TypeError('createdAt must be a canonical UTC timestamp');
  const payload = deepFreeze(canonicalize(database));
  const payloadJson = JSON.stringify(payload);
  const bytes = Buffer.byteLength(payloadJson, 'utf8');
  if (bytes > MAX_BACKUP_BYTES) throw new TypeError('backup payload exceeds the 5 MiB limit');
  return Object.freeze({
    format: FORMAT,
    version: VERSION,
    created_at: createdAt,
    payload,
    payload_bytes: bytes,
    sha256: sha256(payloadJson)
  });
}

function validateBackupEnvelope(envelope) {
  const fail = reason => ({ valid: false, reason });
  if (!isPlainObject(envelope) || Object.keys(envelope).some(key => DANGEROUS_KEYS.has(key))) {
    return fail('invalid_envelope');
  }
  const allowed = ['format', 'version', 'created_at', 'payload', 'payload_bytes', 'sha256'];
  if (Object.keys(envelope).some(key => !allowed.includes(key)) ||
      Object.keys(envelope).length !== allowed.length) return fail('invalid_envelope_fields');
  if (envelope.format !== FORMAT || envelope.version !== VERSION) return fail('unsupported_backup_version');
  if (!isPlainObject(envelope.payload)) return fail('invalid_payload_root');
  if (!validTimestamp(envelope.created_at)) return fail('invalid_created_at');
  if (!Number.isInteger(envelope.payload_bytes) || envelope.payload_bytes < 0 || envelope.payload_bytes > MAX_BACKUP_BYTES) {
    return fail('invalid_payload_size');
  }
  if (typeof envelope.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(envelope.sha256)) return fail('invalid_checksum');
  let payloadJson;
  try {
    payloadJson = stableJson(envelope.payload);
  } catch {
    return fail('invalid_payload');
  }
  const actualBytes = Buffer.byteLength(payloadJson, 'utf8');
  if (actualBytes !== envelope.payload_bytes || actualBytes > MAX_BACKUP_BYTES) return fail('payload_size_mismatch');
  const expected = Buffer.from(envelope.sha256, 'hex');
  const actual = Buffer.from(sha256(payloadJson), 'hex');
  if (!crypto.timingSafeEqual(expected, actual)) return fail('checksum_mismatch');
  return { valid: true, payload: deepFreeze(cloneJson(envelope.payload)), checksum: envelope.sha256 };
}

function serializeBackup(envelope) {
  const validation = validateBackupEnvelope(envelope);
  if (!validation.valid) throw new TypeError(validation.reason);
  const serialized = JSON.stringify(envelope, null, 2);
  if (Buffer.byteLength(serialized, 'utf8') > MAX_BACKUP_BYTES + 65536) {
    throw new TypeError('serialized backup exceeds the export limit');
  }
  return serialized;
}

function parseBackup(serialized) {
  if (typeof serialized !== 'string') return { valid: false, reason: 'backup_must_be_text' };
  if (Buffer.byteLength(serialized, 'utf8') > MAX_BACKUP_BYTES + 65536) return { valid: false, reason: 'backup_too_large' };
  let parsed;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    return { valid: false, reason: 'invalid_json' };
  }
  return validateBackupEnvelope(parsed);
}

function fingerprintDatabase(database) {
  return sha256(stableJson(database));
}

/**
 * Produces a preview-only restore plan. This module deliberately has no
 * persistence adapter and cannot overwrite the live database.
 */
function prepareRestore(envelope, currentDatabase, expectedCurrentFingerprint) {
  const validation = validateBackupEnvelope(envelope);
  if (!validation.valid) return { ready: false, status: validation.reason };
  if (!isPlainObject(currentDatabase)) return { ready: false, status: 'invalid_current_database' };
  if (typeof expectedCurrentFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(expectedCurrentFingerprint)) {
    return { ready: false, status: 'expected_fingerprint_required' };
  }
  let actualFingerprint;
  try {
    actualFingerprint = fingerprintDatabase(currentDatabase);
  } catch {
    return { ready: false, status: 'invalid_current_database' };
  }
  if (actualFingerprint !== expectedCurrentFingerprint) return { ready: false, status: 'current_database_changed' };
  return Object.freeze({
    ready: true,
    status: 'preview_ready',
    requires_confirmation: true,
    writes_performed: 0,
    backup_created_at: envelope.created_at,
    current_fingerprint: actualFingerprint,
    restored_fingerprint: fingerprintDatabase(validation.payload),
    candidate_database: validation.payload
  });
}

module.exports = {
  FORMAT, VERSION, MAX_BACKUP_BYTES,
  createBackupEnvelope, validateBackupEnvelope, serializeBackup, parseBackup,
  fingerprintDatabase, prepareRestore
};
