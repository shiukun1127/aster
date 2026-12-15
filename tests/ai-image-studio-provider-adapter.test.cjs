'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createImageProviderAdapter } = require('../src/ai-image-studio/provider-adapter.cjs');

const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a7sAAAAASUVORK5CYII=';

function validJob(overrides = {}) {
  return {
    schemaVersion: 1,
    jobId: 'job-20261216-001',
    assetId: 'character.kael.profile.hero_v1',
    category: 'character-profile',
    intendedSurface: 'profile',
    prompt: 'Create a reviewed candidate.',
    references: [{ referenceId: 'source.kael.official_v1', role: 'identity-anchor' }],
    providerMode: 'external',
    externalProcessingConsent: {
      granted: true,
      grantedAt: '2026-12-16T00:01:00.000Z',
      providerDisclosure: 'Prompt and selected reference IDs are sent to Example Image Provider.'
    },
    ...overrides
  };
}

test('passes a bounded request to the injected provider and returns candidate metadata', async () => {
  let received;
  const adapter = createImageProviderAdapter({
    providerName: 'Example Image Provider',
    generate: async input => {
      received = input;
      return { candidates: [{ mimeType: 'image/png', base64: PNG_1PX }] };
    }
  });
  const result = await adapter(validJob());
  assert.equal(result.provider, 'Example Image Provider');
  assert.equal(result.jobId, 'job-20261216-001');
  assert.equal(result.candidates[0].mimeType, 'image/png');
  assert.equal(result.candidates[0].byteLength, Buffer.from(PNG_1PX, 'base64').length);
  assert.equal(Object.isFrozen(received.request), true);
  assert.equal(received.request.prompt, 'Create a reviewed candidate.');
});

test('does not invoke a provider without explicit timestamped external consent', async () => {
  let called = false;
  const adapter = createImageProviderAdapter({
    providerName: 'Example Image Provider',
    generate: async () => { called = true; return { candidates: [{ mimeType: 'image/png', base64: PNG_1PX }] }; }
  });
  await assert.rejects(adapter(validJob({
    externalProcessingConsent: { granted: false }
  })), /consent_required/);
  assert.equal(called, false);
});

test('rejects local jobs and invalid prompts before provider execution', async () => {
  let called = false;
  const adapter = createImageProviderAdapter({
    providerName: 'Example Image Provider',
    generate: async () => { called = true; return { candidates: [{ mimeType: 'image/png', base64: PNG_1PX }] }; }
  });
  await assert.rejects(adapter(validJob({ providerMode: 'local' })), /consent_required/);
  await assert.rejects(adapter(validJob({ prompt: ' ' })), /prompt_invalid/);
  assert.equal(called, false);
});

test('rejects unknown response fields and too many candidates', async () => {
  const extra = createImageProviderAdapter({
    providerName: 'Example Image Provider',
    generate: async () => ({ candidates: [{ mimeType: 'image/png', base64: PNG_1PX }], debug: 'leak' })
  });
  await assert.rejects(extra(validJob()), /response_invalid/);
  const many = createImageProviderAdapter({
    providerName: 'Example Image Provider',
    maxCandidates: 1,
    generate: async () => ({ candidates: [
      { mimeType: 'image/png', base64: PNG_1PX },
      { mimeType: 'image/png', base64: PNG_1PX }
    ] })
  });
  await assert.rejects(many(validJob()), /response_invalid/);
});

test('rejects unsupported MIME types and malformed base64', async () => {
  for (const candidate of [
    { mimeType: 'text/html', base64: PNG_1PX },
    { mimeType: 'image/png', base64: 'not base64!' },
    { mimeType: 'image/svg+xml', base64: 'PHN2Zz48L3N2Zz4=' }
  ]) {
    const adapter = createImageProviderAdapter({
      providerName: 'Example Image Provider',
      generate: async () => ({ candidates: [candidate] })
    });
    await assert.rejects(adapter(validJob()), /candidate_invalid/);
  }
});

test('rejects image bytes whose signature does not match the declared MIME type', async () => {
  const adapter = createImageProviderAdapter({
    providerName: 'Example Image Provider',
    generate: async () => ({ candidates: [{ mimeType: 'image/jpeg', base64: PNG_1PX }] })
  });
  await assert.rejects(adapter(validJob()), /size_or_encoding_invalid/);
});

test('requires the consent disclosure to name the configured provider', async () => {
  const adapter = createImageProviderAdapter({
    providerName: 'Example Image Provider',
    generate: async () => ({ candidates: [{ mimeType: 'image/png', base64: PNG_1PX }] })
  });
  await assert.rejects(adapter(validJob({
    externalProcessingConsent: {
      granted: true,
      grantedAt: '2026-12-16T00:01:00.000Z',
      providerDisclosure: 'Prompt is sent to an unnamed service.'
    }
  })), /consent_required/);
});

test('rejects candidates above the configured byte limit', async () => {
  const adapter = createImageProviderAdapter({
    providerName: 'Example Image Provider',
    maxImageBytes: 1024,
    generate: async () => ({ candidates: [{ mimeType: 'image/png', base64: Buffer.alloc(2048).toString('base64') }] })
  });
  await assert.rejects(adapter(validJob()), /size_or_encoding_invalid/);
});

test('aborts a provider call that exceeds its timeout', async () => {
  let signal;
  const adapter = createImageProviderAdapter({
    providerName: 'Example Image Provider',
    timeoutMs: 100,
    generate: ({ signal: providerSignal }) => {
      signal = providerSignal;
      return new Promise(() => {});
    }
  });
  await assert.rejects(adapter(validJob()), /image_provider_timeout/);
  assert.equal(signal.aborted, true);
});

test('rejects invalid adapter configuration', () => {
  assert.throws(() => createImageProviderAdapter({ providerName: 'x', generate() {} }), /providerName/);
  assert.throws(() => createImageProviderAdapter({ providerName: 'Valid Provider', generate() {}, maxCandidates: 5 }), /maxCandidates/);
});
