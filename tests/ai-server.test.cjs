'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createConfiguredAiServer, parseAllowedOrigins } = require('../src/server/ai-server.cjs');

const env = {
  ASTER_AI_EXTERNAL_PROCESSING: 'true',
  ASTER_AI_API_KEY: 'server-only-test-api-key',
  ASTER_AI_GATEWAY_TOKEN: 'server-only-test-gateway-token-long-enough',
  ASTER_AI_MODEL: 'test-model',
  ASTER_AI_ALLOWED_ORIGINS: 'https://aster.example'
};

test('external processing is disabled unless the operator explicitly opts in', () => {
  assert.throws(() => createConfiguredAiServer({ ...env, ASTER_AI_EXTERNAL_PROCESSING: 'false' }), /disabled/);
  assert.throws(() => createConfiguredAiServer({ ...env, ASTER_AI_EXTERNAL_PROCESSING: undefined }), /disabled/);
});

test('requires server-only provider credentials and a strong gateway token', () => {
  assert.throws(() => createConfiguredAiServer({ ...env, ASTER_AI_API_KEY: '' }), /ASTER_AI_API_KEY/);
  assert.throws(() => createConfiguredAiServer({ ...env, ASTER_AI_GATEWAY_TOKEN: 'short' }), /GATEWAY_TOKEN/);
  assert.throws(() => createConfiguredAiServer({ ...env, ASTER_AI_MODEL: '' }), /ASTER_AI_MODEL/);
});

test('requires exact HTTPS origins and rejects ambiguous origin entries', () => {
  assert.deepEqual(parseAllowedOrigins('https://aster.example,https://admin.aster.example'), [
    'https://aster.example', 'https://admin.aster.example'
  ]);
  assert.throws(() => parseAllowedOrigins('https://aster.example/path'), /exact HTTPS origins/);
  assert.throws(() => parseAllowedOrigins('https://aster.example,https://aster.example'), /unique/);
  assert.throws(() => parseAllowedOrigins('http://example.com'), /exact HTTPS origins/);
  assert.doesNotThrow(() => parseAllowedOrigins('http://localhost:5173'));
});

test('creates a configured gateway without contacting the provider', () => {
  let called = false;
  const server = createConfiguredAiServer(env, {
    fetchImpl: async () => { called = true; throw new Error('provider should not be called during setup'); }
  });
  assert.equal(typeof server.listen, 'function');
  assert.equal(called, false);
  assert.equal(server.listening, false);
});
