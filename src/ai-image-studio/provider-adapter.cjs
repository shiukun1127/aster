'use strict';

const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_MAX_CANDIDATES = 4;
const DEFAULT_MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
  return value;
}

function matchesImageSignature(mimeType, bytes) {
  if (mimeType === 'image/png') {
    return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  if (mimeType === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' &&
      bytes.toString('ascii', 8, 12) === 'WEBP';
  }
  return false;
}

function decodeBase64Image(candidate, maxImageBytes) {
  if (!isPlainObject(candidate)) throw new Error('provider_candidate_must_be_object');
  const keys = Object.keys(candidate);
  if (keys.some(key => !['mimeType', 'base64'].includes(key)) ||
      !ALLOWED_MIME_TYPES.has(candidate.mimeType) ||
      typeof candidate.base64 !== 'string' ||
      candidate.base64.length === 0 ||
      candidate.base64.length % 4 !== 0 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(candidate.base64)) {
    throw new Error('provider_candidate_invalid');
  }
  const bytes = Buffer.from(candidate.base64, 'base64');
  if (bytes.length === 0 || bytes.length > maxImageBytes || bytes.toString('base64') !== candidate.base64 || !matchesImageSignature(candidate.mimeType, bytes)) {
    throw new Error('provider_candidate_size_or_encoding_invalid');
  }
  return Object.freeze({ mimeType: candidate.mimeType, base64: candidate.base64, byteLength: bytes.length });
}

/**
 * Wraps a provider-specific image generator with consent, timeout, and output
 * bounds. It never reads secrets, writes files, or logs prompts/image bytes.
 *
 * generate({ request, signal }) must return { candidates: [{ mimeType, base64 }] }.
 */
function createImageProviderAdapter(options = {}) {
  const generate = options.generate;
  const providerName = options.providerName;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxCandidates = options.maxCandidates ?? DEFAULT_MAX_CANDIDATES;
  const maxImageBytes = options.maxImageBytes ?? DEFAULT_MAX_IMAGE_BYTES;

  if (typeof generate !== 'function') throw new TypeError('generate must be a function');
  if (typeof providerName !== 'string' || providerName.trim().length < 2 || providerName.length > 80) {
    throw new TypeError('providerName must contain 2–80 characters');
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 120_000) {
    throw new RangeError('timeoutMs must be between 100 and 120000');
  }
  if (!Number.isInteger(maxCandidates) || maxCandidates < 1 || maxCandidates > 4) {
    throw new RangeError('maxCandidates must be between 1 and 4');
  }
  if (!Number.isInteger(maxImageBytes) || maxImageBytes < 1024 || maxImageBytes > 16 * 1024 * 1024) {
    throw new RangeError('maxImageBytes must be between 1024 and 16777216');
  }

  return async function generateImageCandidates(job) {
    if (!isPlainObject(job) || job.providerMode !== 'external' ||
        !isPlainObject(job.externalProcessingConsent) ||
        job.externalProcessingConsent.granted !== true ||
        typeof job.externalProcessingConsent.grantedAt !== 'string' ||
        !Number.isFinite(Date.parse(job.externalProcessingConsent.grantedAt)) ||
        typeof job.externalProcessingConsent.providerDisclosure !== 'string' ||
        job.externalProcessingConsent.providerDisclosure.trim().length < 3 ||\n        !job.externalProcessingConsent.providerDisclosure.toLowerCase().includes(providerName.toLowerCase())) {
      throw new Error('external_image_processing_consent_required');
    }
    if (typeof job.prompt !== 'string' || job.prompt.trim().length < 1 || job.prompt.length > 4000) {
      throw new Error('image_prompt_invalid');
    }

    const request = deepFreeze({
      jobId: job.jobId,
      assetId: job.assetId,
      category: job.category,
      intendedSurface: job.intendedSurface,
      prompt: job.prompt,
      references: Array.isArray(job.references) ? job.references.map(ref => ({
        referenceId: ref.referenceId,
        role: ref.role
      })) : []
    });

    const controller = new AbortController();
    let timer;
    try {
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error('image_provider_timeout'));
        }, timeoutMs);
      });
      const result = await Promise.race([
        Promise.resolve().then(() => generate({ request, signal: controller.signal })),
        timeout
      ]);
      if (!isPlainObject(result) || Object.keys(result).some(key => key !== 'candidates') ||
          !Array.isArray(result.candidates) || result.candidates.length < 1 ||
          result.candidates.length > maxCandidates) {
        throw new Error('image_provider_response_invalid');
      }
      const candidates = result.candidates.map(candidate => decodeBase64Image(candidate, maxImageBytes));
      return Object.freeze({
        provider: providerName,
        jobId: request.jobId,
        candidates: Object.freeze(candidates)
      });
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
}

module.exports = {
  createImageProviderAdapter,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_MAX_CANDIDATES,
  DEFAULT_MAX_IMAGE_BYTES,
  ALLOWED_MIME_TYPES: Object.freeze([...ALLOWED_MIME_TYPES])
};
