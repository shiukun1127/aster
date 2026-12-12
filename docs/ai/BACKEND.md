# ASTER AI Backend Gateway

Status: provider transport adapter implemented behind explicit opt-in; no production model provider is enabled by default.

## Runtime contract

- Node.js 22 or later.
- Create the HTTP server with `createAiGateway({ accessToken, adapters, allowedOrigins, audit })`.
- The only application route is `POST /v1/ai/run`.
- Send a bearer access token and a version-1 ASTER AI request envelope.
- The gateway validates the request through the shared runner and validates the provider response before returning it.

## Security controls

- The access token must be at least 32 characters and is compared with a constant-time comparison.
- Request bodies are limited to 64 KiB by default.
- Per-IP request rate limiting is enabled (30 requests per 60 seconds by default).
- Browser origins are denied unless explicitly allowlisted. An empty allowlist permits non-browser clients only.
- Responses are marked `no-store`; unknown routes and methods are rejected.
- Provider exceptions are replaced with generic errors. Internal exception messages are never returned.
- Audit events contain only request ID, agent, task, outcome, and proposal count. Request context and generated content are not logged.

## AI Control Tower limits

The gateway routes valid requests through `src/server/ai-control-tower.cjs`. The in-process control tower enforces a maximum of four concurrent runs and a daily request quota of 200 per agent by default. Both values are configurable through the gateway `limits` option. It rejects over-capacity work with a temporary-unavailable response and quota exhaustion with a rate-limit response. Invalid requests do not consume quota. The quota is counted per valid request attempt, including provider failures, to prevent repeated failures from bypassing the cap.

These are process-local safety limits, not billing-grade token or currency accounting. They reset when the process restarts and are not shared across instances. Production must add a shared quota store and provider-reported usage/cost accounting before enabling paid model traffic.

## Provider integration

`src/ai/openai-compatible-provider.cjs` now provides a Chat Completions-compatible adapter:

- `createOpenAiCompatibleAdapter(options)` creates one validated provider adapter.
- `createOpenAiCompatibleAdapters(options)` creates the adapter map for all five registered agents.
- External processing is disabled unless `allowExternalProcessing: true` is explicitly supplied.
- The API key is supplied by server configuration only; this module never reads or embeds secrets in browser assets.
- HTTPS is required except for localhost-only test endpoints. Optional exact-host allowlisting is supported.
- The adapter sends only the request envelope supplied by the validated runner, requests JSON output, applies a timeout and output bound, and rejects malformed or oversized provider responses.
- The shared runner still validates the returned ASTER response envelope and matching request ID before the gateway can return it.

Example server-side composition (do not place this in `index.html` or any browser bundle):

```js
const { createAiGateway } = require('./ai-gateway.cjs');
const { createOpenAiCompatibleAdapters } = require('../ai/openai-compatible-provider.cjs');

const adapters = createOpenAiCompatibleAdapters({
  allowExternalProcessing: process.env.ASTER_AI_EXTERNAL_PROCESSING === 'true',
  apiKey: process.env.ASTER_AI_PROVIDER_API_KEY,
  model: process.env.ASTER_AI_MODEL,
  endpoint: process.env.ASTER_AI_PROVIDER_ENDPOINT,
  allowedHosts: ['api.openai.com']
});

const server = createAiGateway({
  accessToken: process.env.ASTER_AI_GATEWAY_TOKEN,
  adapters,
  allowedOrigins: ['https://your-aster-origin.example']
});
```

This example is configuration guidance, not a deployed service. Do not set the opt-in environment flag until the user-facing disclosure and consent flow is implemented and reviewed. Keep the provider key and gateway token in a server-side secret manager or environment, never in the repository, local storage, service worker, or frontend.

The adapter is compatible with the Chat Completions JSON response shape; endpoint/model availability and provider-specific data-processing terms must be checked before enabling it. No live provider request is made by tests.

## Current limitations

- The module is an integration boundary, not a deployed server.
- No production authentication identity system, persistent rate-limit store, TLS termination, or deployed provider credentials are included.
- The browser has not been connected to the gateway; no external data is sent by loading ASTER.
- User-facing disclosure and consent UI for external AI processing is not yet implemented. Keep external processing disabled until it exists.
- The in-memory rate limiter and quotas are suitable only for a single process; production deployments need a shared store and infrastructure-level abuse protection.
- Provider usage/cost metering, retry policy, moderation policy, and operational monitoring remain to be implemented.
- Configure an explicit origin allowlist before browser integration.


## Optional gateway process

The optional Node gateway entrypoint is `src/server/ai-server.cjs` and can be started with `npm run start:ai`. It is deliberately disabled unless `ASTER_AI_EXTERNAL_PROCESSING=true` is set. Provider credentials and the gateway bearer token are read only from server environment variables; never place them in the static client, repository, or browser storage.

Required server variables:
- `ASTER_AI_EXTERNAL_PROCESSING=true` — explicit operator opt-in.
- `ASTER_AI_API_KEY` — provider key, server-side only.
- `ASTER_AI_GATEWAY_TOKEN` — random secret of at least 32 characters.
- `ASTER_AI_MODEL` — provider model identifier.
- `ASTER_AI_ALLOWED_ORIGINS` — comma-separated exact HTTPS origins.

Optional variables:
- `ASTER_AI_ENDPOINT` — HTTPS-compatible Chat Completions endpoint.
- `ASTER_AI_ALLOWED_HOSTS` — comma-separated hostname allowlist.
- `ASTER_AI_MAX_TOKENS` — output cap, default 2400.
- `ASTER_AI_TIMEOUT_MS` — provider timeout, default 30000.
- `ASTER_AI_PORT` — listening port, default 8787.
- `ASTER_AI_HOST` — bind address, default 127.0.0.1.

This process entrypoint does not itself establish end-user identity, issue browser credentials, or implement an authenticated session/cookie exchange. Do not expose it to the public internet or connect the static browser client until a deployment-specific identity layer and explicit user consent/revocation flow are implemented. A bearer token must never be embedded in `index.html`.
