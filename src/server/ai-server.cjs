'use strict';

const { createOpenAiCompatibleAdapters } = require('../ai/openai-compatible-provider.cjs');
const { createAiGateway } = require('./ai-gateway.cjs');

function parseInteger(value, fallback, name, min, max) {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new TypeError(name + ' must be an integer from ' + min + ' to ' + max);
  }
  return parsed;
}

function parseAllowedOrigins(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new TypeError('ASTER_AI_ALLOWED_ORIGINS must contain at least one exact origin');
  }
  const origins = value.split(',').map(item => item.trim()).filter(Boolean);
  if (!origins.length || origins.length > 50) throw new TypeError('invalid allowed origin list');
  const unique = new Set();
  for (const origin of origins) {
    let url;
    try { url = new URL(origin); } catch { throw new TypeError('allowed origins must be valid origins'); }
    const localHttp = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !localHttp) || url.origin !== origin || url.username || url.password || url.search || url.hash) {
      throw new TypeError('allowed origins must be exact HTTPS origins (localhost HTTP is allowed for development)');
    }
    if (unique.has(origin)) throw new TypeError('allowed origins must be unique');
    unique.add(origin);
  }
  return [...unique];
}

/**
 * Creates the optional AI HTTP gateway from server-only environment values.
 * Nothing is enabled unless the operator explicitly opts in.
 */
function createConfiguredAiServer(env = process.env, options = {}) {
  if (env.ASTER_AI_EXTERNAL_PROCESSING !== 'true') {
    throw new Error('ASTER AI external processing is disabled; set ASTER_AI_EXTERNAL_PROCESSING=true only after reviewing consent and privacy requirements');
  }
  const apiKey = env.ASTER_AI_API_KEY;
  const accessToken = env.ASTER_AI_GATEWAY_TOKEN;
  const model = env.ASTER_AI_MODEL;
  if (typeof apiKey !== 'string' || apiKey.length < 16) throw new TypeError('ASTER_AI_API_KEY is required on the server');
  if (typeof accessToken !== 'string' || accessToken.length < 32) throw new TypeError('ASTER_AI_GATEWAY_TOKEN must contain at least 32 characters');
  if (typeof model !== 'string' || !/^[A-Za-z0-9._:-]{1,100}$/.test(model)) throw new TypeError('ASTER_AI_MODEL is required and must be a valid model identifier');

  const allowedOrigins = parseAllowedOrigins(env.ASTER_AI_ALLOWED_ORIGINS);
  const maxTokens = parseInteger(env.ASTER_AI_MAX_TOKENS, 2400, 'ASTER_AI_MAX_TOKENS', 1, 8192);
  const timeoutMs = parseInteger(env.ASTER_AI_TIMEOUT_MS, 30000, 'ASTER_AI_TIMEOUT_MS', 1000, 120000);
  const endpoint = env.ASTER_AI_ENDPOINT || undefined;
  const allowedHosts = env.ASTER_AI_ALLOWED_HOSTS
    ? env.ASTER_AI_ALLOWED_HOSTS.split(',').map(item => item.trim()).filter(Boolean)
    : undefined;

  const adapters = createOpenAiCompatibleAdapters({
    allowExternalProcessing: true,
    apiKey,
    model,
    endpoint,
    allowedHosts,
    maxTokens,
    timeoutMs,
    fetchImpl: options.fetchImpl
  });
  return createAiGateway({
    accessToken,
    allowedOrigins,
    adapters,
    limits: options.limits,
    audit: options.audit,
    now: options.now
  });
}

function startAiServer(env = process.env, options = {}) {
  const server = createConfiguredAiServer(env, options);
  const port = parseInteger(env.ASTER_AI_PORT, 8787, 'ASTER_AI_PORT', 1, 65535);
  const host = env.ASTER_AI_HOST || '127.0.0.1';
  if (typeof host !== 'string' || !/^[A-Za-z0-9.:-]{1,255}$/.test(host)) {
    throw new TypeError('ASTER_AI_HOST is invalid');
  }
  server.listen(port, host);
  return server;
}

if (require.main === module) {
  try {
    const server = startAiServer();
    server.on('listening', () => {
      const address = server.address();
      process.stdout.write('ASTER AI gateway listening on ' + address.address + ':' + address.port + '\n');
    });
    server.on('error', error => {
      process.stderr.write('ASTER AI gateway failed to start: ' + error.message + '\n');
      process.exitCode = 1;
    });
  } catch (error) {
    process.stderr.write('ASTER AI gateway is not configured: ' + error.message + '\n');
    process.exitCode = 1;
  }
}

module.exports = { createConfiguredAiServer, startAiServer, parseAllowedOrigins };
