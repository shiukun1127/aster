# AI Image Studio provider adapter

This module is a provider boundary with a separately tested, server-only OpenAI Images API transport. It is not enabled or deployed by this change.

- A provider implementation is injected as `generate({ request, signal })`; this keeps provider SDKs and credentials outside the browser bundle.\n- `openai-image-provider.cjs` implements the official `POST /v1/images/generations` JSON transport, with an explicit model allowlist, bounded size/quality/output format, capped response body, and base64-only result handling. It accepts the API key only through server-side configuration.
- External generation is refused unless the job explicitly records a timestamped consent and provider disclosure.
- Only bounded job metadata and prompt text are passed to the provider adapter. Reference IDs are metadata only; this contract does not upload reference image bytes.
- Results are limited to 1–4 candidates, PNG/JPEG/WebP, checked against their file signatures, and constrained by a configurable per-image byte cap.
- Provider calls have an abort timeout. The wrapper does not write files, log prompts, persist results, approve candidates, or stage assets.
- The caller must validate the full job with `validateImageJob` before invoking this adapter.

No provider credentials, endpoint, model, SDK, or deployment are configured by this change. Live generation remains unavailable until a reviewed provider implementation and authenticated server deployment exist.
