'use strict';

(function exposeAsterBrowserSafety(root, factory) {
  const cryptoProvider = root && root.crypto && root.crypto.subtle
    ? root.crypto
    : (typeof require === 'function' ? require('node:crypto').webcrypto : null);
  const api = factory(cryptoProvider);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) Object.defineProperty(root, 'ASTERBackupSafety', { value: api, configurable: true });
})(typeof globalThis !== 'undefined' ? globalThis : null, function createBrowserSafety(cryptoProvider) {
  const FORMAT = 'aster-backup';
  const VERSION = 1;
  const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
  const MAX_NODES = 100000;
  const MAX_DEPTH = 30;
  const SUBJECTS = new Set(['国語', '数学', '英語', '日本史', '倫理', '理科基礎', '情報']);
  const DANGEROUS = new Set(['__proto__', 'prototype', 'constructor']);
  const encoder = typeof TextEncoder === 'function' ? new TextEncoder() : null;

  function isPlainObject(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  }

  function canonicalize(value, state = { nodes: 0 }, depth = 0) {
    state.nodes += 1;
    if (state.nodes > MAX_NODES || depth > MAX_DEPTH) throw new TypeError('data exceeds structural limits');
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) throw new TypeError('non-finite number');
      return value;
    }
    if (Array.isArray(value)) return value.map(item => canonicalize(item, state, depth + 1));
    if (!isPlainObject(value)) throw new TypeError('only plain JSON data is allowed');
    const output = {};
    for (const key of Object.keys(value).sort()) {
      if (DANGEROUS.has(key)) throw new TypeError('dangerous object key');
      output[key] = canonicalize(value[key], state, depth + 1);
    }
    return output;
  }

  function stableJson(value) {
    return JSON.stringify(canonicalize(value));
  }

  function byteLength(value) {
    if (encoder) return encoder.encode(value).length;
    return unescape(encodeURIComponent(value)).length;
  }

  function validTimestamp(value) {
    return typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
      Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
  }

  async function digest(value) {
    if (!cryptoProvider || !cryptoProvider.subtle) throw new Error('secure cryptography is unavailable');
    const bytes = encoder ? encoder.encode(value) : new Uint8Array(value.split('').map(char => char.charCodeAt(0)));
    const result = await cryptoProvider.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(result), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  function deepFreeze(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.values(value).forEach(deepFreeze);
      Object.freeze(value);
    }
    return value;
  }

  function assertSafeJson(value) {
    canonicalize(value);
    return true;
  }

  async function createBackupEnvelope(database, options = {}) {
    if (!isPlainObject(database)) throw new TypeError('database must be a plain object');
    const createdAt = options.createdAt === undefined ? new Date().toISOString() : options.createdAt;
    if (!validTimestamp(createdAt)) throw new TypeError('createdAt must be a canonical UTC timestamp');
    const payload = deepFreeze(canonicalize(database));
    const payloadJson = JSON.stringify(payload);
    const payloadBytes = byteLength(payloadJson);
    if (payloadBytes > MAX_BACKUP_BYTES) throw new TypeError('backup payload exceeds 5 MiB');
    return Object.freeze({
      format: FORMAT,
      version: VERSION,
      created_at: createdAt,
      payload,
      payload_bytes: payloadBytes,
      sha256: await digest(payloadJson)
    });
  }

  async function parseBackup(serialized) {
    const fail = reason => ({ valid: false, reason });
    if (typeof serialized !== 'string') return fail('backup_must_be_text');
    if (byteLength(serialized) > MAX_BACKUP_BYTES + 65536) return fail('backup_too_large');
    let envelope;
    try { envelope = JSON.parse(serialized); } catch { return fail('invalid_json'); }
    if (!isPlainObject(envelope)) return fail('invalid_envelope');
    const keys = ['format', 'version', 'created_at', 'payload', 'payload_bytes', 'sha256'];
    if (Object.keys(envelope).length !== keys.length || Object.keys(envelope).some(key => !keys.includes(key))) {
      return fail('invalid_envelope_fields');
    }
    if (envelope.format !== FORMAT || envelope.version !== VERSION) return fail('unsupported_backup_version');
    if (!validTimestamp(envelope.created_at)) return fail('invalid_created_at');
    if (!isPlainObject(envelope.payload)) return fail('invalid_payload_root');
    if (!Number.isInteger(envelope.payload_bytes) || envelope.payload_bytes < 0 || envelope.payload_bytes > MAX_BACKUP_BYTES) {
      return fail('invalid_payload_size');
    }
    if (typeof envelope.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(envelope.sha256)) return fail('invalid_checksum');
    let payloadJson;
    try { payloadJson = stableJson(envelope.payload); } catch { return fail('invalid_payload'); }
    if (byteLength(payloadJson) !== envelope.payload_bytes) return fail('payload_size_mismatch');
    if (await digest(payloadJson) !== envelope.sha256) return fail('checksum_mismatch');
    return { valid: true, payload: deepFreeze(canonicalize(envelope.payload)), created_at: envelope.created_at, checksum: envelope.sha256 };
  }

  async function fingerprint(database) {
    return digest(stableJson(database));
  }

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + 'T00:00:00.000Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  function auditStudyDatabase(database, options = {}) {
    const maxFindings = options.maxFindings === undefined ? 100 : options.maxFindings;
    if (!Number.isInteger(maxFindings) || maxFindings < 1 || maxFindings > 500) throw new TypeError('invalid finding limit');
    const findings = [];
    const counts = { errors: 0, warnings: 0, info: 0 };
    const add = (severity, code, index, field) => {
      counts[severity] += 1;
      if (findings.length < maxFindings) findings.push({ severity, code, collection: 'records', index, field });
    };
    if (!isPlainObject(database) || !Array.isArray(database.records) || database.records.length > 20000) {
      add('errors', 'invalid_database_or_records', null, null);
      return deepFreeze({ read_only: true, safe_to_repair_automatically: false, counts, findings });
    }
    const ids = new Set();
    database.records.forEach((record, index) => {
      if (!isPlainObject(record)) { add('errors', 'invalid_record', index, null); return; }
      if (typeof record.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(record.id)) add('errors', 'invalid_record_id', index, 'id');
      else if (ids.has(record.id)) add('errors', 'duplicate_record_id', index, 'id');
      else ids.add(record.id);
      if (!validDate(record.date)) add('errors', 'invalid_record_date', index, 'date');
      if (!SUBJECTS.has(record.subject)) add('errors', 'unknown_subject', index, 'subject');
      const minutes = Number(record.minutes);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) add('errors', 'invalid_record_minutes', index, 'minutes');
      else if (minutes > 600) add('warnings', 'unusually_long_record', index, 'minutes');
      if (record.difficulty !== undefined && !['easy', 'normal', 'hard'].includes(record.difficulty)) add('errors', 'invalid_record_difficulty', index, 'difficulty');
    });
    return deepFreeze({
      read_only: true,
      safe_to_repair_automatically: false,
      collections: { records: { total: database.records.length } },
      counts,
      findings,
      truncated: counts.errors + counts.warnings + counts.info > findings.length
    });
  }

  return Object.freeze({
    FORMAT, VERSION, MAX_BACKUP_BYTES,
    createBackupEnvelope, parseBackup, fingerprint, auditStudyDatabase, assertSafeJson
  });
});
