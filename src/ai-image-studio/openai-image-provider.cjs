'use strict';

const DEFAULT_ENDPOINT = 'https://api.openai.com/v1/images/generations';
const SUPPORTED_MODELS = new Set([
  'gpt-image-2',
  'gpt-image-2.5-sunburst',
  'gpt-image-2.5-flare',
  'gpt-image-2.6-sunburst',
  'gpt-image-2.6-flare'
]);
const OUTPUT_FORMATS = new Set(['png', 'jpeg', 'webp']);
const QUALITIES = new Set(['low', 'medium', 'high']);
const SIZES = new Set(['auto', '1024x1024', '1536x1024', '1024x1536']);
const DEFAULT_MAX_RESPONSE_BYTES = 32 * 1024 * 1024;

async function readBoundedBody(response, maxBytes) {
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = Buffer.from(value);
        total += chunk.length;
        if (total > maxBytes) {
          try { await reader.cancel(); } catch {}
          throw new Error('openai_image_response_too_large');
        }
        chunks.push(chunk);
      }
      return Buffer.concat(chunks, total).toString('utf8');
    } finally {
      try { reader.releaseLock(); } catch {}
    }
  }
  if (typeof response.text !== 'function') throw new Error('openai_image_invalid_http_response');
  const body = await response.text();
  if (Buffer.byteLength(body, 'utf8') > maxBytes) throw new Error('openai_image_response_too_large');
  return body;
}

/**
 * Creates a server-only OpenAI Images API transport. Compose this function
 * with createImageProviderAdapter; never expose apiKey to browser code.
 * No network request is made until the returned function is invoked.
 */
function createOpenAiImageGenerator(options = {}) {
  if (options.allowExternalProcessing !== true) {
    throw new Error('external_image_processing_requires_explicit_opt_in');
  }
  if (typeof options.apiKey !== 'string' || options.apiKey.length < 16) {
    throw new TypeError('apiKey must be supplied by server configuration');
  }
  const model = options.model;
  if (typeof model !== 'string' || !SUPPORTED_MODELS.has(model)) {
    throw new TypeError('model must be an explicitly supported GPT Image model');
  }
  const outputFormat = options.outputFormat ?? 'png';
  const quality = options.quality ?? 'low';
  const size = options.size ?? '1024x1024';
  const maxResponseBytes = options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
  const maxCandidates = options.maxCandidates ?? 1;
  if (!OUTPUT_FORMATS.has(outputFormat)) throw new TypeError('outputFormat is not supported');
  if (!QUALITIES.has(quality)) throw new TypeError('quality must be low, medium, or high');
  if (!SIZES.has(size)) throw new TypeError('size is not in the bounded size allowlist');
  if (!Number.isInteger(maxResponseBytes) || maxResponseBytes < 1024 || maxResponseBytes > 64 * 1024 * 1024) {
    throw new RangeError('maxResponseBytes must be between 1024 and 67108864');
  }
  if (!Number.isInteger(maxCandidates) || maxCandidates < 1 || maxCandidates > 3) {
    throw new RangeError('maxCandidates must be between 1 and 3');
  }
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') throw new TypeError('fetch implementation is unavailable');

  return async function generateWithOpenAi({ request, signal }) {
    if (!request || typeof request.prompt !== 'string' || request.prompt.trim().length < 1 || request.prompt.length > 4000) {
      throw new Error('openai_image_prompt_invalid');
    }
    const response = await fetchImpl(DEFAULT_ENDPOINT, {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + options.apiKey,
        'content-type': 'application/json',
        accept: 'application/json'
      },
      body: JSON.stringify({
        model,
        prompt: request.prompt,
        n: maxCandidates,
        size,
        quality,
        output_format: outputFormat
      }),
      signal
    });
    if (!response || (typeof response.text !== 'function' &&
        typeof response.body?.getReader !== 'function')) {
      throw new Error('openai_image_invalid_http_response');
    }
    const declaredLength = Number(response.headers?.get?.('content-length'));
    if (Number.isFinite(declaredLength) && declaredLength > maxResponseBytes) {
      try { await response.body?.cancel?.(); } catch {}
      throw new Error('openai_image_response_too_large');
    }
    if (!response.ok) {
      try { await response.body?.cancel?.(); } catch {}
      throw new Error('openai_image_http_' + response.status);
    }
    const raw = await readBoundedBody(response, maxResponseBytes);
    let payload;
    try { payload = JSON.parse(raw); } catch { throw new Error('openai_image_invalid_json'); }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
        !Array.isArray(payload.data) || payload.data.length < 1 || payload.data.length > maxCandidates) {
      throw new Error('openai_image_response_invalid');
    }
    const mimeType = outputFormat === 'jpeg' ? 'image/jpeg' : 'image/' + outputFormat;
    const candidates = payload.data.map(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item) ||
          typeof item.b64_json !== 'string') {
        throw new Error('openai_image_candidate_invalid');
      }
      return { mimeType, base64: item.b64_json };
    });
    return { candidates };
  };
}

module.exports = {
  createOpenAiImageGenerator,
  DEFAULT_ENDPOINT,
  DEFAULT_MAX_RESPONSE_BYTES,
  SUPPORTED_MODELS: Object.freeze([...SUPPORTED_MODELS])
};
