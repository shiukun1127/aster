# ASTER AI Foundation — Architecture Draft

> Status: safety foundation and opt-in provider transport adapter implemented; production model processing remains disabled.
> Branch: `feature/ai-foundation-design`

## 1. Product goal

ASTER AI should turn study history into explainable, reviewable improvements. It is not an autonomous editor of the user's database.

Core loop:

`OBSERVE → ANALYZE → PROPOSE → VALIDATE → APPLY → VERIFY`

Every proposal must be traceable to the input facts and must have a measurable verification condition.

## 2. Initial agent roles

| Agent | Responsibility | Output |
|---|---|---|
| ANALYST | Detect trends, bottlenecks, and changes | Findings with evidence |
| PLANNER | Suggest realistic study-plan adjustments | Proposed plan changes |
| TUTOR | Explain concepts and generate practice material | Learning content |
| GAME MASTER | Translate progress into quests and rewards | Proposed game actions |
| ARCHIVIST | Summarize durable learning preferences and outcomes | Versioned memory candidates |

These are logical roles over a shared orchestration layer. They do not need separate model instances in the MVP. The first bounded workflow, `study_to_plan`, runs ANALYST then PLANNER; the second receives only the validated advisory findings and uncertainties from the first, and still returns a review-only proposal.

## 3. Trust boundaries

1. The PWA is an untrusted client. It must never contain provider API keys.
2. A future backend authenticates requests, applies rate limits, minimizes data, and calls model providers.
3. Model output is untrusted input. Parse it against a strict schema before any action.
4. A deterministic policy layer decides whether an action is allowed.
5. Database writes go through existing ASTER domain functions, never arbitrary model-generated SQL or JavaScript.
6. Destructive actions, bulk changes, and recovery operations require explicit user confirmation.
7. Every applied action records its source proposal and outcome; failed writes must roll back.

## 4. Data minimization

The first integration should send only the fields required for the current task. Prefer aggregates over raw records when possible.

Never send authentication secrets, device identifiers, unrelated personal data, or the full database by default. Provide a clear user-facing explanation and consent before enabling external AI processing. Keep provider credentials server-side.

## 5. Shared request envelope

All agent requests use a versioned envelope:

- `schema_version`: contract version (initially `1`)
- `request_id`: unique request identifier
- `agent`: one of the five logical roles
- `task`: bounded task name
- `context`: minimized task-specific data
- `constraints`: user goals, time limits, and allowed operations
- `created_at`: ISO-8601 timestamp

Do not put arbitrary executable instructions or code in the envelope.

## 6. Shared response envelope

Every agent response includes:

- `schema_version`
- `request_id` (must match the request)
- `status`: `ok`, `needs_input`, or `error`
- `summary`: concise user-facing explanation
- `findings`: evidence-backed observations
- `proposals`: typed, non-executable proposed changes
- `uncertainties`: missing or low-confidence information

A proposal is a suggestion, not permission to execute.

## 7. Action policy

Initial permission levels:

| Action | Default |
|---|---|
| Read permitted learning aggregates | Allowed |
| Generate analysis or explanations | Allowed |
| Draft a study plan | Allowed |
| Apply a plan change | User confirmation in MVP |
| Add or update a quest | User confirmation in MVP |
| Change rewards, currency, or inventory | User confirmation |
| Delete records or reset data | Never autonomous |
| Repair/import/overwrite database | Explicit confirmation plus validated backup |

The policy layer must reject unknown action types and unknown fields.

## 8. Memory model

ARCHIVIST creates memory *candidates*, not silent permanent facts. Each candidate should include:

- `memory_id`
- `category`
- `content`
- `evidence_refs` (record IDs or aggregate period, not copied private text)
- `confidence`
- `created_at`
- `expires_at` or review date
- `user_approved`

Memory should be editable and removable by the user. Prefer short-lived observations until repeatedly supported.

## 9. Audit and reliability

For each request, record a minimal audit event:

- request ID, agent, schema version
- timestamp and processing duration
- model/provider identifier (when applicable)
- validation result
- proposed action types
- user approval state
- application result and rollback result

Avoid storing full prompts or raw personal data in logs unless strictly necessary and disclosed.

## 10. Delivery phases

### Phase 0 — Contract and safety foundation
- Shared request/response contracts, deterministic policies, and schema tests.
- Read-only snapshots and per-agent least-privilege projections.
- Browser-local request bridge with explicit recovery-mode guard.
- Backend gateway, control tower, approval gate, and audit metadata.

### Phase 1 — Provider transport and offline verification
- Provider-agnostic timeout/output wrapper.
- Opt-in Chat Completions-compatible HTTP adapter.
- Mock-fetch tests for consent, transport, request minimization, and malformed responses.
- Production external processing remains disabled until disclosure, consent UI, and server deployment exist.

### Phase 2 — Read-only ANALYST and PLANNER proposals
- Start with aggregated study statistics.
- Add a bounded ANALYST → PLANNER workflow; stop immediately if the analysis response fails validation.
- Return evidence-backed findings and bounded plan drafts.
- No database mutation without explicit approval.

### Phase 3 — ARCHIVIST
- Propose concise memory candidates.
- Support review, correction, expiry, and deletion.
- Keep candidates unapproved until user review.

### Phase 4 — TUTOR and GAME MASTER
- TUTOR validates explanations and practice questions against source references supplied by ASTER. Provider output cannot introduce uncited source IDs; content remains a confirmation-required proposal.
- GAME MASTER derives bounded quest and XP proposals from supplied weekly aggregates. Quest creation and rewards are separate, confirmation-required proposals; no XP or currency is granted automatically.

### Phase 5 — Production integration and scheduled workflows
- User-facing disclosure and consent controls.
- Production identity, shared quotas, usage/cost metering, monitoring, and rollback.
- Only after consent, observability, rate limits, and rollback are proven.

## 11. MVP acceptance criteria

- No provider key exists in client-side assets.
- Invalid or unknown response fields are rejected.
- A mismatched request ID is rejected.
- AI responses cannot directly mutate the database.
- Read-only analysis works without write permissions.
- Every proposed change is explainable and reviewable.
- Failed application leaves ASTER data unchanged.
- User can disable AI processing and review stored AI memory.


### Operational telemetry

The control tower keeps a bounded, in-memory operational telemetry window. It records only timestamp, logical agent, normalized outcome/stage, and duration. It does not retain request IDs, prompts, model outputs, study records, or user identifiers. Per-agent snapshots expose request counts, success/failure counts, average latency, and p95 latency. The ring buffer is process-local and is not durable; production persistence, retention controls, and user-facing disclosure require a separate design review.


### Learning outcome evaluation

The outcome evaluator compares two chronological, non-overlapping seven-day read-model windows. It reports descriptive changes in total study minutes, active days, and subject coverage, with optional bounded categorical user feedback. It does not attribute changes to AI recommendations, infer mastery from time spent, or compare mock-exam scores across potentially different assessments. Evaluation is computed on demand and is not persisted automatically.


### Proposal lifecycle

The proposal lifecycle module tracks explicit user decisions using a bounded, in-memory state machine: `proposed → accepted / partially_adopted / rejected`, with accepted or partially adopted proposals optionally moving to `completed`. Unreviewed proposals expire after 30 days by default (maximum configured lifetime: 90 days). Records contain only proposal ID, action type, state, and timestamps; descriptions and payloads are deliberately not retained. The tracker is not connected to persistence or the action executor: accepting a proposal does not execute it, and any data mutation still requires the separate approval boundary. Terminal records may be evicted to respect the memory cap; active records are never evicted to make room.


### Read-only data integrity audit

`src/ai/data-integrity.cjs` provides a bounded, non-mutating structural audit for study records. It reports invalid dates, subjects, durations, duplicate IDs, possible duplicate rows, unusually long sessions, and legacy rows without IDs. Findings contain only collection names, row indexes, field names, severity, and stable issue codes; free-text study content is never copied into the report. Possible duplicates and unusual durations are warnings only because identical sessions can be legitimate. The audit never repairs, deletes, or rewrites data, and explicitly reports that automatic repair is unsafe. The scan is capped at 20,000 records and 500 findings by default.


### Backup and restore safety

`src/ai/backup.cjs` creates versioned JSON backup envelopes with a SHA-256 integrity checksum, canonical serialization, strict structural limits, and a 5 MiB payload cap. Parsing and validation happen before a restore preview is produced. Restore preparation compares the live database fingerprint to the caller's expected fingerprint to detect concurrent changes. The module deliberately has no persistence adapter and performs zero writes: the returned candidate still requires a separate explicit confirmation and an application-level atomic swap/rollback implementation before production restore can be enabled.

### AI usage budgets

`src/ai/usage-budget.cjs` provides process-local daily request and token budgets, per-agent request caps, bounded outstanding reservations, estimated-token reservation before provider execution, and settlement using actual token usage. Failed pre-provider requests may release reserved tokens, but request quota remains consumed to resist repeated probing. Counters reset at UTC day boundaries. This is a guardrail primitive, not durable or distributed billing; production enforcement must also exist at the shared gateway/provider account layer.


### TUTOR evidence validation

TUTOR output is constrained to a strict field allowlist. Each explanation and generated question must cite one or more references from the trusted source list supplied by ASTER; duplicate, unknown, missing, or unbounded references are rejected. Nested question objects reject unknown fields and unsafe object keys. The result remains a confirmation-required content proposal and is never applied by the tutor adapter.


### Browser backup and local integrity audit

The browser-side `src/ai/browser-safety.js` uses Web Crypto SHA-256 so versioned backups can be verified on the actual client without a Node runtime. Export/import uses the `aster-backup` version 1 envelope; imports validate the checksum, byte count, structure, and version before the existing ASTER schema validator runs. Legacy unversioned backups remain importable through the legacy validator after dangerous-key/JSON-structure checks. The local integrity audit is read-only and returns only counts and stable issue codes, never study text. Restore remains an explicit user-confirmed replacement and is blocked if the live database fingerprint changes while the import preview is open.

### Usage budget enforcement

The AI control tower now reserves estimated token capacity before provider execution and settles against the returned response size estimate. Failed provider attempts release token reservations but retain request quota. Budget exhaustion is surfaced as a distinct gateway 429 response. These are process-local estimates, not provider-reported billing totals or distributed quotas; deployment must add shared account-level enforcement and provider usage reconciliation before production.


### ASTER client integration

The settings page now runs a local, read-only data integrity check on startup and offers a manual re-check. The backup export creates a versioned SHA-256 envelope using Web Crypto; import verifies the envelope and then applies the existing full ASTER schema validator. Legacy JSON backups remain supported after safe-JSON checks. Before replacing live data, the importer shows a record/health summary and fingerprints the live database; it refuses the restore if the current data changes while the preview is open. No automatic repair or merge is performed.

The AI LAB panel creates an agent-specific, minimized local request preview for each registered agent/task pair. It shows exactly what the read-model projection would expose, allows a bounded optional goal, and makes no network request. This is intentionally a local integration stage until an authenticated, consent-aware production gateway is deployed.
