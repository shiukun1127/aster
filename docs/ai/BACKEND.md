# ASTER AI Backend Gateway

Status: isolated backend foundation; no production model provider is enabled yet.

## Runtime contract

- Node.js 22 or later.
- Create the HTTP server with \`createAiGateway({ accessToken, adapters, allowedOrigins, audit })\`.
- The only application route is \`POST /v1/ai/run\`.
- Send a bearer access token and a version-1 ASTER AI request envelope.
- The gateway validates the request through the shared runner and validates the provider response before returning it.

## Security controls

- The access token must be at least 32 characters and is compared with a constant-time comparison.
- Request bodies are limited to 64 KiB by default.
- Per-IP request rate limiting is enabled (30 requests per 60 seconds by default).
- Browser origins are denied unless explicitly allowlisted. An empty allowlist permits non-browser clients only.
- Responses are marked \`no-store\`; unknown routes and methods are rejected.
- Provider exceptions are replaced with generic errors. Internal exception messages are never returned.
- Audit events contain only request ID, agent, task, outcome, and proposal count. Request context and generated content are not logged.

## AI Control Tower limits

The gateway routes valid requests through `src/server/ai-control-tower.cjs`. The in-process control tower enforces a maximum of four concurrent runs and a daily request quota of 200 per agent by default. Both values are configurable through the gateway `limits` option. It rejects over-capacity work with a temporary-unavailable response and quota exhaustion with a rate-limit response. Invalid requests do not consume quota. The quota is counted per valid request attempt, including provider failures, to prevent repeated failures from bypassing the cap.

These are process-local safety limits, not billing-grade token or currency accounting. They reset when the process restarts and are not shared across instances. Production must add a shared quota store and provider-reported usage/cost accounting before enabling paid model traffic.

## Provider integration boundary

Adapters are injected into the gateway and must implement the shared runner contract. Keep provider credentials in server-side environment variables or a secret manager. Never put provider keys or the gateway access token in \`index.html\`, service-worker assets, local storage, or public repository files.

The shared provider wrapper in `src/ai/provider.cjs` applies a timeout, abort signal, bounded JSON output, and immutable request snapshot. Provider-specific code is injected through its `generate` function.

The gateway deliberately does not select a provider or model. Add a provider adapter only after its API contract, data-processing consent, timeout, retry policy, output format, and cost controls have been reviewed.

## Proposal approval and apply boundary

`src/ai/approval.cjs` provides an explicit mutation boundary for future ASTER integrations. It validates the proposal shape, requires an approval that matches both proposal ID and action type, refuses proposal-only actions, and dispatches only to an explicitly injected action handler. Each proposal/action pair receives an idempotency key; duplicate completed applications are blocked, concurrent duplicates are rejected, and failed handlers may be retried. Handler exceptions are reduced to a generic failure result.

The executor's idempotency records are process-local. A production persistence handler must also enforce the supplied idempotency key transactionally, because process restarts or multiple server instances cannot be made exactly-once by an in-memory map. No ASTER study data is mutated by this module unless a real handler is explicitly injected.

## Current limitations

- The module is an integration boundary, not a deployed server.
- No production authentication identity system, persistent rate-limit store, TLS termination, or provider adapter is included.
- The in-memory rate limiter is suitable only for a single process; production deployments need a shared store and infrastructure-level abuse protection.
- Configure an explicit origin allowlist before browser integration.
