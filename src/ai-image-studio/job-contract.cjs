'use strict';

const JOB_STATUSES = new Set([
  'draft',
  'imported',
  'qa-pending',
  'approved',
  'rejected',
  'staged',
  'pr-open'
]);

const ASSET_CATEGORIES = new Set([
  'character-profile',
  'character-sd',
  'character-expression',
  'background',
  'event-illustration',
  'ui-decoration'
]);

const INTENDED_SURFACES = new Set([
  'profile',
  'character-detail',
  'party-card',
  'home-main',
  'home-sub',
  'story-dialogue',
  'story-scene',
  'event',
  'collection',
  'ui'
]);

const JOB_KEYS = new Set([
  'schemaVersion',
  'jobId',
  'assetId',
  'category',
  'intendedSurface',
  'prompt',
  'references',
  'status',
  'createdAt',
  'updatedAt'
]);

const REFERENCE_KEYS = new Set(['referenceId', 'role']);

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isIsoTimestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString() === value.replace(/(\.\d{1,3})?Z$/, (_, fraction) => (fraction || '.000') + 'Z');
}

function unknownKeys(value, allowed) {
  return Object.keys(value).filter(key => !allowed.has(key));
}

function validateImageJob(job) {
  const errors = [];
  if (!isPlainObject(job)) return { valid: false, errors: ['job must be a plain object'] };

  const extras = unknownKeys(job, JOB_KEYS);
  if (extras.length) errors.push('unknown job fields: ' + extras.join(', '));
  if (job.schemaVersion !== 1) errors.push('schemaVersion must be 1');
  if (typeof job.jobId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,99}$/.test(job.jobId)) errors.push('jobId must be a 3–100 character stable identifier');
  if (typeof job.assetId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,159}$/.test(job.assetId)) errors.push('assetId must be a stable identifier, not a path or URL');
  if (!ASSET_CATEGORIES.has(job.category)) errors.push('category is not allowlisted');
  if (!INTENDED_SURFACES.has(job.intendedSurface)) errors.push('intendedSurface is not allowlisted');
  if (typeof job.prompt !== 'string' || job.prompt.trim().length < 1 || job.prompt.length > 4000) errors.push('prompt must contain 1–4000 characters');
  if (!JOB_STATUSES.has(job.status)) errors.push('status is not recognized');
  if (!isIsoTimestamp(job.createdAt)) errors.push('createdAt must be an ISO UTC timestamp');
  if (!isIsoTimestamp(job.updatedAt)) errors.push('updatedAt must be an ISO UTC timestamp');
  if (isIsoTimestamp(job.createdAt) && isIsoTimestamp(job.updatedAt) && Date.parse(job.updatedAt) < Date.parse(job.createdAt)) errors.push('updatedAt must not precede createdAt');

  if (!Array.isArray(job.references) || job.references.length > 4) {
    errors.push('references must be an array containing at most 4 entries');
  } else {
    job.references.forEach((reference, index) => {
      if (!isPlainObject(reference)) {
        errors.push('references[' + index + '] must be a plain object');
        return;
      }
      const extrasForReference = unknownKeys(reference, REFERENCE_KEYS);
      if (extrasForReference.length) errors.push('references[' + index + '] has unknown fields');
      if (typeof reference.referenceId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,159}$/.test(reference.referenceId)) errors.push('references[' + index + '].referenceId must be a stable identifier');
      if (!['identity-anchor', 'composition-guide', 'style-guide', 'continuity-reference'].includes(reference.role)) errors.push('references[' + index + '].role is not allowlisted');
    });
  }

  return { valid: errors.length === 0, errors };
}

module.exports = {
  JOB_STATUSES: Object.freeze([...JOB_STATUSES]),
  ASSET_CATEGORIES: Object.freeze([...ASSET_CATEGORIES]),
  INTENDED_SURFACES: Object.freeze([...INTENDED_SURFACES]),
  validateImageJob
};
