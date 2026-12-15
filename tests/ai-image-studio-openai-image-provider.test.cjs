'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createOpenAiImageGenerator, DEFAULT_ENDPOINT } = require('../src/ai-image-studio/openai-image-provider.cjs');

const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a7sAAAAASUVORK5CYII=';

function mockResponse(payload, options = {}) {
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return {
    ok: options.ok ?? true,
    status: options.status ?? 200,
    headers: { get: name => name === 'content-length' ? String(Buffer.byteLength(raw)) : null },
    text: async () => raw
  };
}

function createGenerator(overrides = {}) {
  let call;
  const generator = createOpenAiImageGenerator({
    allowExternalProcessing: true,
    apiKey: 'server-only-test-secret-key',
    model: 'gpt-image-2.6-flare',
    fetchImpl: async (url, init) => {
      call = { url, init };
      return mockResponse({ data: [{ b64_json: PNG_1PX }] });
    },
    ...overrides
  });
  return { generator, getCall: () => call };
}

test('sends a bounded server-side image generation request and maps base64 output', async () => {
  const { generator, getCall } = createGenerator();
  const result = await generator({ request: { prompt: 'A small test illustration.' }, signal: new AbortController().signal });
  const call = getCall();
  assert.equal(call.url, DEFAULT_ENDPOINT);
  assert.equal(call.init.method, 'POST');
  assert.equal(call.init.headers.authorization, 'Bearer server-only-test-secret-key');
  assert.deepEqual(JSON.parse(call.init.body), {
    model: 'gpt-image-2.6-flare',
    prompt: 'A small test illustration.',
    n: 1,
    size: '1024x1024',
    quality: 'low',
    output_format: 'png'
  });
  assert.equal(result.candidates[0].mimeType, 'image/png');
  assert.equal(result.candidates[0].base64, PNG_1PX);
});

test('requires explicit server-side opt-in and a secret key', () => {
  assert.throws(() => createOpenAiImageGenerator({ apiKey: 'server-only-test-secret-key', model: 'gpt-image-2.6-flare' }), /explicit_opt_in/);
  assert.throws(() => createOpenAiImageGenerator({ allowExternalProcessing: true, model: 'gpt-image-2.6-flare' }), /apiKey/);
});

test('rejects unsupported models and unbounded options', () => {
  const base = { allowExternalProcessing: true, apiKey: 'server-only-test-secret-key', model: 'unknown-model' };
  assert.throws(() => createOpenAiImageGenerator(base), /supported GPT Image model/);
  assert.throws(() => createOpenAiImageGenerator({ ...base, model: 'gpt-image-2.6-flare', maxCandidates: 4 }), /maxCandidates/);
  assert.throws(() => createOpenAiImageGenerator({ ...base, model: 'gpt-image-2.6-flare', size: '9999x9999' }), /size/);
});

test('does not call the network for an invalid prompt', async () => {
  let called = false;
  const { generator } = createGenerator({ fetchImpl: async () => { called = true; return mockResponse({ data: [] }); } });
  await assert.rejects(generator({ request: { prompt: ' ' }, signal: new AbortController().signal }), /prompt_invalid/);
  assert.equal(called, false);
});

test('rejects provider errors without exposing response bodies', async () => {
  const { generator } = createGenerator({ fetchImpl: async () => mockResponse('sensitive provider detail', { ok: false, status: 429 }) });
  await assert.rejects(generator({ request: { prompt: 'Create an image.' }, signal: new AbortController().signal }), /http_429/);
});

test('rejects oversized responses and malformed image payloads', async () => {
  const tooLarge = createGenerator({
    maxResponseBytes: 1024,
    fetchImpl: async () => mockResponse('x'.repeat(2048))
  }).generator;
  await assert.rejects(tooLarge({ request: { prompt: 'Create an image.' }, signal: new AbortController().signal }), /response_too_large/);

  const malformed = createGenerator({ fetchImpl: async () => mockResponse({ data: [{ url: 'https://example.invalid/image.png' }] }) }).generator;
  await assert.rejects(malformed({ request: { prompt: 'Create an image.' }, signal: new AbortController().signal }), /candidate_invalid/);
});

test('maps jpeg output to the matching MIME type', async () => {
  const { generator } = createGenerator({ outputFormat: 'jpeg' });
  const result = await generator({ request: { prompt: 'Create an image.' }, signal: new AbortController().signal });
  assert.equal(result.candidates[0].mimeType, 'image/jpeg');
});
