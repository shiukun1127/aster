'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createAiGateway } = require('../src/server/ai-gateway.cjs');

const TOKEN = 'test-token-that-is-long-enough-for-gateway-tests';
const requestBody = {
  schema_version: 1,
  request_id: 'gateway_test_01',
  agent: 'ANALYST',
  task: 'study.analyze',
  context: { period_days: 7 },
  constraints: {},
  created_at: '2026-12-12T07:00:00.000Z'
};

async function startServer(options = {}) {
  const server = createAiGateway({ accessToken: TOKEN, ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  return { server, url: 'http://127.0.0.1:' + address.port };
}

test('gateway authenticates requests and returns validated agent responses', async t => {
  const { server, url } = await startServer({
    adapters: {
      ANALYST: async request => ({
        schema_version: 1,
        request_id: request.request_id,
        status: 'ok',
        summary: '集計を確認しました。',
        findings: [],
        proposals: [],
        uncertainties: []
      })
    }
  });
  t.after(() => server.close());
  const denied = await fetch(url + '/v1/ai/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(requestBody)
  });
  assert.equal(denied.status, 401);

  const accepted = await fetch(url + '/v1/ai/run', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify(requestBody)
  });
  assert.equal(accepted.status, 200);
  assert.equal((await accepted.json()).request_id, requestBody.request_id);
});

test('gateway rejects invalid requests and does not leak provider internals', async t => {
  const { server, url } = await startServer({
    adapters: { ANALYST: async () => { throw new Error('secret provider detail'); } }
  });
  t.after(() => server.close());
  const response = await fetch(url + '/v1/ai/run', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify(requestBody)
  });
  assert.equal(response.status, 502);
  assert.doesNotMatch(await response.text(), /secret provider detail/);
});

test('gateway applies an origin allowlist and rate limit', async t => {
  const { server, url } = await startServer({
    allowedOrigins: ['https://aster.example'],
    rateLimit: 1,
    adapters: { ANALYST: async request => ({
      schema_version: 1, request_id: request.request_id, status: 'ok',
      summary: 'ok', findings: [], proposals: [], uncertainties: []
    }) }
  });
  t.after(() => server.close());

  const badOrigin = await fetch(url + '/v1/ai/run', {
    method: 'POST',
    headers: { origin: 'https://untrusted.example', authorization: 'Bearer ' + TOKEN },
    body: JSON.stringify(requestBody)
  });
  assert.equal(badOrigin.status, 403);

  const first = await fetch(url + '/v1/ai/run', {
    method: 'POST',
    headers: { origin: 'https://aster.example', authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify(requestBody)
  });
  assert.equal(first.status, 200);
  const second = await fetch(url + '/v1/ai/run', {
    method: 'POST',
    headers: { origin: 'https://aster.example', authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify(requestBody)
  });
  assert.equal(second.status, 429);
});

test('gateway audit events contain metadata but never request context', async t => {
  const events = [];
  const { server, url } = await startServer({
    audit: event => events.push(event),
    adapters: { ANALYST: async request => ({
      schema_version: 1, request_id: request.request_id, status: 'ok',
      summary: 'ok', findings: [], proposals: [], uncertainties: []
    }) }
  });
  t.after(() => server.close());
  await fetch(url + '/v1/ai/run', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify({ ...requestBody, context: { private_note: 'never log this' } })
  });
  assert.equal(events.length, 1);
  assert.equal(events[0].outcome, 'accepted');
  assert.equal(JSON.stringify(events).includes('never log this'), false);
});

test('gateway rejects oversized and non-JSON request bodies with clear status codes', async t => {
  const { server, url } = await startServer({ maxBodyBytes: 128 });
  t.after(() => server.close());
  const oversized = await fetch(url + '/v1/ai/run', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify({ value: 'x'.repeat(256) })
  });
  assert.equal(oversized.status, 413);
  const wrongType = await fetch(url + '/v1/ai/run', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'text/plain' },
    body: '{}'
  });
  assert.equal(wrongType.status, 415);
});


test('gateway validates resource-limit configuration and exact JSON media type', async t => {
  assert.throws(() => createAiGateway({ accessToken: TOKEN, maxBodyBytes: 0 }), /maxBodyBytes/);
  assert.throws(() => createAiGateway({ accessToken: TOKEN, rateLimit: -1 }), /rateLimit/);
  assert.throws(() => createAiGateway({ accessToken: TOKEN, rateWindowMs: 1 }), /rateWindowMs/);
  assert.throws(() => createAiGateway({ accessToken: TOKEN, maxTrackedAddresses: 0 }), /maxTrackedAddresses/);

  const { server, url } = await startServer();
  t.after(() => server.close());
  const response = await fetch(url + '/v1/ai/run', {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + TOKEN,
      'content-type': 'application/jsonp'
    },
    body: JSON.stringify(requestBody)
  });
  assert.equal(response.status, 415);
});
