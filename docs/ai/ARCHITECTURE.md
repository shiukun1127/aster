# ASTER AI Foundation — Architecture Draft

> Status: design baseline (not yet connected to production AI services).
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

These are logical roles over a shared orchestration layer. They do not need separate model instances in the MVP.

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
- Document request/response contracts.
- Define policy and audit event formats.
- Add schema validation tests.

### Phase 1 — Read-only ANALYST
- Start with aggregated study statistics.
- Return evidence-backed findings only.
- No database mutation.
- Implemented first deterministic seven-day analyzer and validated adapter.

### Phase 2 — PLANNER proposals
- Generate draft plans.
- Show rationale and trade-offs.
- Require user approval before applying.
- Implemented a bounded seven-day planner with daily availability caps and 15-minute blocks; plans remain proposals.

### Phase 3 — ARCHIVIST
- Propose concise memory candidates.
- Support review, correction, expiry, and deletion.
- Implemented evidence-linked candidates with confidence, review date, and an explicit unapproved state.

### Phase 4 — TUTOR and GAME MASTER
- TUTOR validates explanations and practice questions against source references supplied by ASTER. Provider output cannot introduce uncited source IDs; content remains a confirmation-required proposal.
- GAME MASTER derives bounded quest and XP proposals from supplied weekly aggregates. Quest creation and rewards are separate, confirmation-required proposals; no XP or currency is granted automatically.

### Phase 5 — Scheduled workflows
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
