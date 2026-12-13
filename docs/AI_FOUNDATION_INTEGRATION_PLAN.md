# ASTER AI Foundation Integration Plan

> Status: audit and staged integration plan; no production AI connection is claimed.
> Audit date: 2026-12-13
> Baseline: `main` at `b4e37b8d372153134023b1061025912a380dd586`
> Parent tracking issue: #27

## Executive finding

The current `main` tree is a static HTML/CSS/JavaScript PWA. It contains companion profiles and dialogue-oriented documentation, but it does not contain the `src/ai/` or `src/server/` implementation present on `feature/ai-foundation-design`. The AI foundation must therefore be treated as an unintegrated development line, not as a production capability of the published main branch.

A direct merge is not recommended. The comparison at audit time reports the AI branch as diverged from main (121 commits ahead, 37 behind). The branch includes changes to the app shell, workflow, package metadata, AI contracts, browser bridge, provider adapter, server gateway, and a substantial test suite. That is too broad a surface for a single integration.

## Verified main-branch baseline

- Default branch: `main`.
- Application entry point: `index.html` (about 296 KB at this audit).
- Runtime packaging: static app; `package.json` exposes `npm test` through Node's built-in test runner and requires Node 22+.
- Main-branch test inventory at this audit: `tests/service-worker.test.cjs`.
- Main-branch documentation already distinguishes local-first data storage and proposed core architecture.
- Companion material includes character profiles and an AI conversation integration audit. These are design/documentation assets, not proof of a live model connection.
- The existing master backlog is Issue #27. PWA external asset work is tracked separately in Issue #34. Do not recreate those workstreams.

## AI branch findings to revalidate before porting

The AI branch contains five logical agent roles: ANALYST, PLANNER, TUTOR, GAME_MASTER, and ARCHIVIST; request/response contracts; read-model/context selection; browser-side request safety; a provider adapter; server gateway/control tower; proposal/approval and data-integrity components; and AI-focused tests.

These components are not equivalent to the 12 companion characters. The five agents are task roles. Companion dialogue needs a separate persona adapter grounded in each approved character profile, voice guide, relationship state, and authored story canon.

A prior audit recorded 8 failing tests in a 148-test run on the AI branch. That result is historical and must be rerun against the current branch head before any pass/fail conclusion is made. The prior audit also identified a mismatch between backend setup documentation and the environment variable names read by the server implementation. Reconfirm this against the exact current files before fixing.

## Integration principles

1. **No wholesale merge.** Rebuild the integration on a fresh branch based on current main.
2. **Read-only first.** Initial AI capabilities may inspect validated, minimized learning summaries only. They must not write learning records, alter schedules, award rewards, or mutate saves.
3. **Explicit external-processing consent.** Keep local-only behavior as the default. Explain what data leaves the device, the provider, retention assumptions, and how to disable it. Never expose provider secrets in browser code.
4. **Least privilege.** Each agent receives only the fields required for its task. Deny unknown agent/task combinations and oversized or malformed payloads.
5. **Human approval for writes.** Any future proposal affecting study plans, records, rewards, progression, or backup data must be previewed and explicitly approved by the user. The model response itself is never authoritative.
6. **Cost and abuse controls.** Enforce server-side authentication, quotas, rate limits, request size limits, timeouts, safe logging, and provider error handling before enabling production traffic.
7. **Persona separation.** Keep the five task agents distinct from the 12 companion identities. A companion adapter may use an agent as an internal tool, but the visible response must be checked against the selected companion's canon and voice contract.
8. **Compatibility first.** Preserve localStorage keys, backup schema, offline startup, and existing fixed dialogue fallbacks. No storage migration is part of the initial AI port.

## Staged implementation plan

### Phase 0 — Reproducible inventory
- Pin the exact AI branch head and main merge base.
- Inventory every AI module, dependency, workflow, server entry point, and environment variable.
- Rerun the full AI branch test suite and classify every failure as implementation defect, test defect, environment issue, or stale baseline.
- Produce a minimal file-level port map; identify app-shell and Service Worker changes that must not be carried over.

### Phase 1 — Pure contracts and read model
- Port only versioned request/response schemas, task/agent allowlists, validation, and the read-only learning-summary model.
- Add contract tests for unknown fields, malformed payloads, duplicate references, size limits, and cross-realm objects where relevant.
- Prove that constructing an AI context does not mutate source records or serialized save data.
- Keep the code disconnected from any external provider.

### Phase 2 — Secure server boundary
- Port the provider adapter and gateway only after server authentication, explicit consent state, rate limits, quotas, timeouts, and secret isolation are implemented.
- Add tests proving that provider credentials never appear in HTML, JavaScript bundles, logs, or client responses.
- Add tests for network failures, provider timeouts, malformed provider output, and quota exhaustion.
- Document exact deployment and environment configuration; keep the server disabled by default.

### Phase 3 — User-visible opt-in
- Add a clear local-only / AI-assisted setting with an understandable data disclosure.
- Require consent before sending any learning-derived context to an external provider.
- Provide a visible disable path and ensure disabling it prevents further external requests.
- Make fallback behavior explicit and preserve existing manual workflows.

### Phase 4 — Companion persona adapter
- Define a separate adapter for the selected companion identity.
- Ground each persona in approved character documents and the response-differentiation matrix.
- Test all 12 characters against shared scenarios for voice, values, knowledge boundaries, relationship continuity, and rest-respecting behavior.
- Prevent one character from inheriting another character's memories or private relationship context.
- Preserve fixed dialogue when AI is unavailable or disabled.

### Phase 5 — Controlled proposals and evaluation
- Keep generated plans, explanations, and game suggestions as proposals.
- Require preview and explicit user approval for any state-changing action.
- Evaluate usefulness, factual accuracy, persona consistency, latency, cost, and failure recovery before wider rollout.

## Required release gates

- [ ] Fresh integration branch is based on current main.
- [ ] All selected AI modules and their provenance are inventoried.
- [ ] AI unit and integration tests pass on the exact proposed PR head.
- [ ] Main application regression suite passes.
- [ ] No browser-exposed provider secret or unauthenticated public gateway exists.
- [ ] External processing is disabled until the user explicitly opts in.
- [ ] No AI path mutates study records, schedules, rewards, progression, or backups without preview and approval.
- [ ] Existing local-only behavior and offline startup remain functional.
- [ ] All 12 companion persona tests pass before companion AI is described as available.
- [ ] iPhone Safari and installed-PWA checks are completed before release.

## Explicit non-goals for the first integration

- No automatic cloud sync.
- No autonomous modification of user study data.
- No AI-generated rewards or progression changes.
- No silent external processing.
- No merging the AI branch wholesale.
- No claim that a provider connection is live until a deployed, authenticated, consent-gated end-to-end test proves it.
