'use strict';

const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_OUTPUT_BYTES = 48 * 1024;

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
  return value;
}

function createJsonProviderAdapter(options = {}) {
  const generate = options.generate;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxOutputBytes = options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES;
  if (typeof generate !== 'function') throw new TypeError('generate must be a function');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 120_000) {
    throw new RangeError('timeoutMs must be between 100 and 120000');
  }
  if (!Number.isInteger(maxOutputBytes) || maxOutputBytes < 256 || maxOutputBytes > 256 * 1024) {
    throw new RangeError('maxOutputBytes must be between 256 and 262144');
  }

  return async function providerAdapter(request) {
    const controller = new AbortController();
    let timer;
    try {
      const safeRequest = deepFreeze(structuredClone(request));
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error('provider_timeout'));
        }, timeoutMs);
      });
      const result = await Promise.race([
        Promise.resolve().then(() => generate({
          request: safeRequest,
          signal: controller.signal,
          response_format: 'aster-ai-envelope-v1'
        })),
        timeout
      ]);

      let response;
      if (typeof result === 'string') {
        if (Buffer.byteLength(result, 'utf8') > maxOutputBytes) throw new Error('provider_output_too_large');
        response = JSON.parse(result);
      } else {
        response = result;
        if (Buffer.byteLength(JSON.stringify(response), 'utf8') > maxOutputBytes) {
          throw new Error('provider_output_too_large');
        }
      }
      if (!response || typeof response !== 'object' || Array.isArray(response)) {
        throw new Error('provider_output_must_be_json_object');
      }
      return response;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
}

module.exports = {
  createJsonProviderAdapter,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_MAX_OUTPUT_BYTES
};
