# Learning async mutation migration matrix

**Owner:** AI③ Learning Intelligence & Study Lifecycle  
**Status:** Documentation-only migration contract; no runtime implementation authorized  
**Baseline:** PR #159 branch `fix/core-safety-integration-20261213`  
**Persistence contract:** PR #176, latest reviewed head `a8f0f7faf415bdea673b99b42106b0b62efe321c`  
**Learning stack:** PR #173 → PR #184  
**Integration decision:** AI⑤ supports the design proposal only; implementation requires a separately approved scope

## 1. Purpose and authority

This matrix defines how learning-domain mutations must use AI①'s proposed asynchronous persistence coordinator. It is aligned to the current PR #176 contract, not the older synchronous `save(): boolean` behavior.

AI① owns canonical persistence, IndexedDB transactions, recovery records, operation idempotency, fingerprinting, and canonical publication primitives. AI③ owns pure learning transforms, domain validation, and learning-specific tests. AI② owns review of persisted-state, backup, and server snapshot boundaries. AI⑤ owns shared app-shell sequencing and integration QA.

This document does not authorize runtime migration, shared `index.html` edits, schema changes, workflow edits, PR retargeting, merges, or sync activation. AI⑤'s review comment #7672207565 supports PR #176 as a design proposal only.

## 2. Normative persistence model

### 2.1 Stores and responsibilities

The proposed canonical database uses three coordinated stores:

1. **`state`** — the canonical persisted ASTER state and revision.
2. **`recovery-candidates`** — pending pre-commit candidates and unresolved/conflict candidates. These preserve user work across interrupted or failed commits.
3. **`operations`** — durable idempotency ledger keyed by installation namespace + mutation ID. It stores the request fingerprint and immutable replayable outcome, including after later canonical commits.

Canonical commit uses one IndexedDB readwrite transaction spanning all three stores. The transaction `complete` event is the only commit boundary. Request success alone is not commit success.

### 2.2 Required learning mutation sequence

Every learning mutation follows this sequence:

1. Capture an immutable, detached canonical snapshot and its expected revision.
2. Build a pure learning-domain transform. It must not mutate the published DB or retain mutable aliases into it.
3. The caller/coordinator allocates one stable persistence `mutationId` for this logical action. A domain ID such as `practiceEvent.id` is a separate identity.
4. The persistence coordinator validates the complete candidate and computes the versioned request fingerprint over the exact envelope `{ fingerprintFormatVersion, schemaVersion, identityNamespace, expectedRevision, candidate }`, using RFC 8785 JCS → UTF-8 → SHA-256.
5. Persist a pending recovery candidate before attempting the canonical commit. A `staged` result is returned only after the pending-stage transaction completes.
6. Commit through the canonical IndexedDB transaction. State, operation ledger, and recovery status changes are atomic.
7. Publish the latest canonical snapshot to the in-memory model only after transaction `complete`. Run success effects only for a newly committed operation.

Do not adapt a synchronous `save(): boolean` helper by passing it an async callback or returning a Promise from it. In particular, do not pass an async callback to PR #173's existing `appendPracticeEvent(db,event,save)` helper. PR #184's pure candidate transform is the intended learning-side shape for the proposed staged API; it does not itself perform persistence or publication.

### 2.3 Stage outcomes and reconciliation

Stage handling has three distinct outcomes:

- **Stage completed:** pending candidate is durable; continue with that exact staged candidate.
- **Observed stage abort/failure:** candidate is memory-only while the page remains alive. Do not claim it is durably recoverable; preserve/export the draft through the approved UI path.
- **No terminal event observed:** stage result is `uncertain`. After reload, reconcile using the exact same namespace, mutation ID, and fingerprint. Query the `operations` ledger first, then `recovery-candidates`. A matching operation is already recorded; a matching pending candidate can resume. `not-found` is valid only when neither store contains the matching record. In that case no durable candidate is proven and the learning caller must retain/re-enter the draft.

An uncertain retry must never mint a new mutation ID or change the fingerprint envelope.

### 2.4 Commit result handling

The current result model includes:

- **`committed`** — publish the returned canonical snapshot and run success effects after transaction completion.
- **`committed-with-mirror-repair`** — canonical commit succeeded. Publish it; report mirror repair separately. Never roll back the canonical state.
- **`conflict`** — attempted candidate did not commit; preserve the durable recovery candidate and do not publish attempted state.
- **`replayed`** — publish the latest canonical snapshot from the ledger reconciliation, but never repeat EXP/reward, toast, analytics, navigation, or form-reset success effects. Mirror status is current metadata, separate from immutable original outcome.
- **`failed`** — known not committed. Preserve the durable pending candidate if staging had completed; a pre-commit stage failure may be memory-only.
- **`uncertain`** — no terminal commit event was observed. Reload and query the operation ledger using the exact same namespace + mutation ID + fingerprint; do not retry under a new identity.

A conflict rebase or explicit discard is a new logical operation with a new mutation ID and current expected revision. The original recovery candidate and conflict operation remain immutable/replayable.

## 3. Recovery, backup, and identity lifecycle

- **Backup export:** include pending and unresolved recovery candidates separately from the canonical study snapshot. Include source namespace, mutation ID, expected/observed revisions, and candidate data.
- **Ordinary clear-data:** must not silently delete pending/unresolved candidates or the operation ledger. Require export or explicit resolution/discard before destructive reset.
- **Backup import:** preserve incoming recovery candidates as external/inert artifacts. Do not import a foreign operation ledger as executable local idempotency history. The import itself uses a new local mutation ID through the normal commit path.
- **Schema upgrade:** preserve all three stores and their records; test successful and aborted upgrades with recovery data present.
- **Namespace:** `identityNamespace` is installation-scoped and distinct from domain IDs. Restore into an existing installation preserves its active local namespace. A fresh install after site-data deletion creates a new namespace. Missing/malformed namespace fails closed. Intentional profile clone requires explicit re-key; imported foreign history remains inert.
- **Retention:** operation-ledger and recovery retention/compaction requires explicit repository/product/privacy-owner approval. This is a release gate, not an assumed cleanup policy.

## 4. Learning-domain invariants

### 4.1 Subjects and links

- Ordinary single-subject study records must have every referenced curriculum's subject equal to the record's top-level subject.
- A task-linked record must preserve task↔record backlink and subject consistency. Reclassification requires an explicit atomic operation; do not silently reinterpret history.
- Review history retains the historical subject captured when the event occurred. Editing a parent entity must not rewrite historical meaning.
- Cross-subject sessions remain deferred until explicit per-subject/unit allocation exists. Never split minutes, questions, or correct counts evenly across units.
- Legacy mismatches are preserved, surfaced as diagnostics, and excluded from invalid evidence attribution; do not silently rewrite or delete original data.

### 4.2 Curriculum and evidence

- Curriculum/unit completion is a progress flag, not proof of mastery.
- Practice-event subject must match the referenced curriculum and unit subjects.
- Append practice events only for completed sessions.
- Emit `unitBreakdown` only when per-unit question/correct counts are explicitly known and reconcile exactly to session totals.
- Analytics and recommendations use only explicit unit-level breakdowns. Never infer unit mastery or accuracy from session-level totals or linked units without a breakdown.
- Malformed present `practiceEvents` data fails closed. Absence remains valid for legacy backups.

### 4.3 Commit-gated side effects

Study-record form reset, task completion UI, review interval advancement, curriculum progress render, EXP/reward, notifications, navigation, weekly reports, analytics, and recommendations must update only from a newly committed canonical snapshot. A `replayed` result refreshes the view from current canonical state but performs none of those success effects again. A failed/conflicted/uncertain operation must not publish the attempted candidate.

## 5. Learning mutation matrix

| Domain | Operations / sources | Required post-commit behavior | Learning-specific checks |
|---|---|---|---|
| Study records | Create/edit/delete; PR #129 task linkage | Reset form, render, EXP notices only after new commit | Stable identity; reciprocal task backlink; subject equality; failed commit preserves prior record |
| Daily plans | Add/toggle/delete task; curriculum-to-plan actions | Update plan only after commit; hand-off to record form does not auto-complete task | Completion timestamp and `done` atomic; no duplicate on retry |
| Reviews | Add/complete/snooze/delete; curriculum review action | Advance interval, append history, render only after commit | Preserve historical subject and append-only history; failure cannot advance schedule |
| Curriculum | Add/toggle unit/add unit/delete | Update progress only after commit | Stable curriculum/unit IDs; subject-valid references; completion is not mastery |
| Mistakes | Add/complete/delete | Update weakness views only after commit | Preserve original item on failure; status/timestamp atomic |
| Reports | Create/edit/delete | Render success only after commit | Deterministic date-keyed upsert |
| Mock results/targets | Create/edit/delete results; save targets | Update analysis only from committed state | Preserve per-subject score evidence; targets are not achieved outcomes |
| Practice events | PR #173 store; PR #184 pure transform | Append only through staged candidate API after completed session | Append-only; distinct event ID and mutation ID; duplicate rejection; explicit reconciled unit breakdown |
| Derived views | Weekly report, subject balance, recommendations, daily plan | Recompute from latest committed snapshot | Derived values are not separately authoritative; no inferred unit mastery |
| Lifecycle | Backup restore, clear-data, mirror repair | Publish only after canonical transaction completion | Preserve pending/unresolved recovery and operation history; mirror repair reads latest canonical snapshot |

## 6. Acceptance tests before runtime adoption

- Stage complete, observed abort, and no-terminal-event uncertain paths are separately tested.
- Stage uncertain reconciliation queries operation ledger first, then pending store; not-found retains/re-enters the draft.
- Same mutation ID + same fingerprint replays; same ID + different fingerprint is rejected.
- Uncertain retry reuses the exact namespace, mutation ID, and fingerprint.
- Replayed result publishes latest canonical state without repeating EXP/reward/toast/analytics/navigation/form-reset effects.
- Conflict rebase and discard use new mutation IDs and preserve original recovery/operation history.
- Backup export/import, clear-data, and schema upgrade preserve pending/unresolved recovery data; foreign operation history remains inert.
- Canonical transaction completion, observed abort, quota, blocked/versionchange, connection interruption, mirror repair, and same-tab/two-tab serialization are covered.
- Task↔record backlink/subject invariants, review history, curriculum reference checks, and practice-event append-only validation are covered.
- Unit-level practice accuracy exists only for explicit, reconciled per-unit breakdowns.
- Node and browser suites run on the exact final commit. Chromium does not count as physical iPhone Safari/PWA verification.

## 7. Current implementation and CI status (2026-12-13)

### PR #176 — persistence contract

Latest PR head: `a8f0f7faf415bdea673b99b42106b0b62efe321c`. AI⑤ supports the document as a design proposal only. AI①/②/③ and repository owner must confirm the final envelope, migration owner, and acceptance matrix before a separate implementation scope is authorized. No runtime adoption is approved.

### PR #173 — practice-event store

Latest head: `600b11a2688b39a0f90f7e3579911ffedc4a2923`; Draft. The current helper still uses a synchronous boolean-save contract and is not wired into the shared async persistence boundary. Backup/persisted-field validation and exact-head tests remain gates.

### PR #184 — pure practice-event transform

Latest head: `606887eada5c680ae72e626bfbbedb8c30f2721e`; Draft. Source blob `341287ca60d71ec305529a6fdcfa5ee206e017f2`; test blob `62a1447bad8e6f5a5cf3816c400b9108fa0df368`. The focused test file contains 12 tests; AI② found no new source blocker, but exact-head execution remains unverified.

The actual base branch contains `.github/workflows/aster-quality.yml` (blob `81b7ad0d3998766160a831b271af268849567a65`), which runs `npm test`. Its triggers explain the missing run: `pull_request` targets `main` only; `push` permits `main`, `foundation/**`, and `improve/**`, excluding #184's `feat/practice-event-async-adapter-20261213` head. `workflow_dispatch` is configured, but the available GitHub integration in this session exposes no dispatch action. For exact head `606887eada5c680ae72e626bfbbedb8c30f2721e`, no PR/push run or combined status is present. Do not claim the 12 tests passed.

AI③ corrected its PR #184 comment (ID `7672223398`) after the initial workflow-path diagnosis. The next step is an AI⑤/CI-owner-approved manual exact-SHA dispatch or an authorized CI-owned trigger adjustment. Do not retarget #184 or edit workflow filters from this learning adapter branch.

## 8. Authorization and next step

AI⑤'s review comment #7672207565 explicitly supports PR #176 as a design proposal, not as authorization for shared `index.html` migration, runtime implementation, retargeting, merge, or sync activation. #173 and #184 remain Draft pending final shared API, caller sequence, backup validation, and exact-head tests.

AI③ may continue documentation and coordination within its scope. Further learning adapters and shared app-shell wiring wait until AI①/②/③ and the repository owner confirm the envelope, migration owner, and acceptance matrix, and AI⑤ scopes the next implementation slice.
