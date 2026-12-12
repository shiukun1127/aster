'use strict';

const http = require('node:http');
const { timingSafeEqual } = require('node:crypto');
const { createAiControlTower } = require('./ai-control-tower.cjs');

const DEFAULT_MAX_BODY_BYTES = 64 * 1024;

function safeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function readJsonBody(request, maxBytes) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let oversized = false;
    let settled = false;
    const chunks = [];
    request.on('data', chunk => {
      if (settled) return;
      size += chunk.length;
      if (size > maxBytes) {
        oversized = true;
        chunks.length = 0;
        return;
      }
      if (!oversized) chunks.push(chunk);
    });
    request.on('end', () => {
      if (settled) return;
      settled = true;
      if (oversized) {
        reject(Object.assign(new Error('body_too_large'), { statusCode: 413 }));
        return;
      }
      if (size === 0) {
        reject(Object.assign(new Error('empty_body'), { statusCode: 400 }));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('invalid_json'), { statusCode: 400 }));
      }
    });
    request.on('error', () => {
      if (settled) return;
      settled = true;
      reject(Object.assign(new Error('request_error'), { statusCode: 400 }));
    });
  });
}

function createAiGateway(options = {}) {
  const accessToken = options.accessToken;
  if (typeof accessToken !== 'string' || accessToken.length < 32) {
    throw new TypeError('accessToken must contain at least 32 characters');
  }
  const adapters = options.adapters || {};
  const allowedOrigins = new Set(options.allowedOrigins || []);
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
  const rateLimit = options.rateLimit ?? 30;
  const rateWindowMs = options.rateWindowMs ?? 60_000;
  const maxTrackedAddresses = options.maxTrackedAddresses ?? 10_000;
  const now = options.now || Date.now;
  if (!Number.isInteger(maxBodyBytes) || maxBodyBytes < 1 || maxBodyBytes > 1024 * 1024) {
    throw new RangeError('maxBodyBytes must be an integer from 1 to 1048576');
  }
  if (!Number.isInteger(rateLimit) || rateLimit < 1 || rateLimit > 100_000) {
    throw new RangeError('rateLimit must be an integer from 1 to 100000');
  }
  if (!Number.isInteger(rateWindowMs) || rateWindowMs < 1000 || rateWindowMs > 3_600_000) {
    throw new RangeError('rateWindowMs must be an integer from 1000 to 3600000');
  }
  if (!Number.isInteger(maxTrackedAddresses) || maxTrackedAddresses < 1 || maxTrackedAddresses > 50_000) {
    throw new RangeError('maxTrackedAddresses must be an integer from 1 to 50000');
  }
  const audit = typeof options.audit === 'function' ? options.audit : () => {};
  const controlTower = options.controlTower || createAiControlTower(options.limits || {});
  const buckets = new Map();
  let rateCheckCount = 0;

  function recordAudit(event) {
    try {
      audit(Object.freeze({
        timestamp: new Date(now()).toISOString(),
        ...event
      }));
    } catch {
      // Audit sink failures must not expose request data or crash the gateway.
    }
  }

  const server = http.createServer(async (request, response) => {
    const origin = request.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      response.setHeader('access-control-allow-origin', origin);
      response.setHeader('vary', 'Origin');
      response.setHeader('access-control-allow-headers', 'authorization, content-type');
      response.setHeader('access-control-allow-methods', 'POST, OPTIONS');
    } else if (origin) {
      response.writeHead(403, { 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ error: 'origin_not_allowed' }));
      return;
    }

    if (request.method === 'OPTIONS') {
      response.writeHead(204);
      response.end();
      return;
    }
    if (request.method !== 'POST' || request.url !== '/v1/ai/run') {
      response.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ error: 'not_found' }));
      return;
    }

    const address = request.socket.remoteAddress || 'unknown';
    const current = now();
    let bucket = buckets.get(address);
    if (!bucket || current - bucket.startedAt >= rateWindowMs) {
      bucket = { startedAt: current, count: 1 };
      buckets.delete(address);
      buckets.set(address, bucket);
    } else {
      bucket.count += 1;
      // Refresh insertion order so the oldest idle entries can be evicted.
      buckets.delete(address);
      buckets.set(address, bucket);
      if (bucket.count > rateLimit) {
        response.writeHead(429, { 'content-type': 'application/json; charset=utf-8', 'retry-after': String(Math.ceil(rateWindowMs / 1000)) });
        response.end(JSON.stringify({ error: 'rate_limited' }));
        recordAudit({ event: 'rate_limited', outcome: 'denied' });
        return;
      }
    }
    if (buckets.size > maxTrackedAddresses) {
      const oldestAddress = buckets.keys().next().value;
      if (oldestAddress !== undefined) buckets.delete(oldestAddress);
    }
    // Opportunistically remove expired entries without an unbounded timer.
    rateCheckCount += 1;
    if (buckets.size > 0 && rateCheckCount % 256 === 0) {
      for (const [trackedAddress, trackedBucket] of buckets) {
        if (current - trackedBucket.startedAt >= rateWindowMs) buckets.delete(trackedAddress);
      }
    }

    const authorization = request.headers.authorization || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    if (!safeEqual(token, accessToken)) {
      response.writeHead(401, { 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ error: 'unauthorized' }));
      recordAudit({ event: 'authentication', outcome: 'denied' });
      return;
    }

    const contentType = request.headers['content-type'] || '';
    if (contentType.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      response.writeHead(415, { 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ error: 'content_type_must_be_json' }));
      return;
    }

    let payload;
    try {
      payload = await readJsonBody(request, maxBodyBytes);
    } catch (error) {
      if (!response.headersSent && !response.destroyed) {
        response.writeHead(error.statusCode || 400, { 'content-type': 'application/json; charset=utf-8' });
        response.end(JSON.stringify({ error: error.statusCode === 413 ? 'payload_too_large' : 'invalid_request_body' }));
      }
      recordAudit({ event: 'request_body', outcome: 'rejected' });
      return;
    }

    const result = await controlTower.execute(payload, adapters);
    if (!result.ok) {
      const status = result.stage === 'request_validation' ? 400
        : result.stage === 'task_authorization' ? 403
        : result.stage === 'quota' || result.stage === 'budget' ? 429
        : result.stage === 'capacity' || result.stage === 'adapter_resolution' ? 503 : 502;
      response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      response.end(JSON.stringify({ error: result.stage, details: result.errors }));
      recordAudit({
        event: 'agent_run',
        request_id: typeof payload.request_id === 'string' ? payload.request_id.slice(0, 100) : null,
        agent: typeof payload.agent === 'string' ? payload.agent.slice(0, 40) : null,
        task: typeof payload.task === 'string' ? payload.task.slice(0, 100) : null,
        outcome: 'rejected',
        stage: result.stage
      });
      return;
    }

    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    response.end(JSON.stringify(result.response));
    recordAudit({
      event: 'agent_run',
      request_id: result.response.request_id,
      agent: payload.agent,
      task: payload.task,
      outcome: 'accepted',
      proposal_count: result.response.proposals.length
    });
  });

  return server;
}

module.exports = { createAiGateway, DEFAULT_MAX_BODY_BYTES };
