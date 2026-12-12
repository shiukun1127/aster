# ASTER Core Architecture Proposal

> Status: proposed architecture, not an implementation contract yet.
> Baseline: `improve/phase1-stability` at `4c6464c5c3403b57332fe57de8c01f2b2be76cf3` (2026-12-12).
> Principle: preserve existing user data and local-first behavior; introduce infrastructure incrementally.

## 1. Purpose

ASTER is growing from a study RPG into a learning platform. New systems must be able to use shared services without each feature inventing its own persistence, validation, recovery, or error-handling rules.

The Core should make these guarantees easier to maintain:

1. A failed write must never be presented as a successful save.
2. Existing user data must remain readable across application upgrades.
3. A feature must declare and validate the data it owns.
4. Derived values (XP, currency, streaks, recommendations) must be reproducible from authoritative data or have explicit, auditable rules.
5. Local-first use must continue to work without an account or network connection.
6. New infrastructure must be introduced behind compatibility layers and reversible migrations.

This document describes a target architecture. It does not authorize a bulk storage rewrite.

## 2. Current baseline and constraints

The current application has useful foundations:

- The primary application state is stored under `aster-data-v1` in browser localStorage.
- Photo archive blobs are stored separately in IndexedDB (`aster-photo-archive`).
- `js/data-storage.js` contains shared read/write helpers, recovery snapshot helpers, integrity checks, and repair-plan logic.
- `js/backup-validation.js` validates imported backup structures.
- Existing features call the shared `save()` path, with some callers rolling back in-memory changes when persistence fails.
- Node's built-in test runner is used through `npm test`.
- A GitHub Actions workflow runs the regression suite.
- The photo archive has its own export path and is not included in the ordinary JSON backup.

Important constraints:

- Do not claim cloud backup or cross-device sync exists.
- Do not silently delete, rename, or reinterpret persisted fields.
- Do not move all data to IndexedDB in one change.
- Do not make AI recommendations authoritative or silently alter a user's plan.
- Do not treat time studied as proof of mastery.
- Do not let game rewards incentivize unhealthy study duration or punish rest.

## 3. Target architecture

Use a layered design. Feature modules should depend on Core interfaces, not directly on browser storage APIs.

```text
UI / Feature modules
  STUDY | REVIEWS | CURRICULUM | MISTAKES | EXAMS
  ADVENTURE | COMPANIONS | QUESTS | INTELLIGENCE
                  |
                  v
          ASTER Core Services
  Data Repository | Schema Registry | Validation
  Transaction Coordinator | Backup/Restore
  Error Reporting | Derived-state calculators
                  |
                  v
          Storage Adapters
  LocalStorage adapter | IndexedDB adapter
                  |
                  v
        Browser persistence
```

### 3.1 Core service responsibilities

| Service | Responsibility | Must not do |
| --- | --- | --- |
| Repository | Read and write named collections through stable methods | Render UI or make product decisions |
| Schema Registry | Define schema version and migration chain | Guess missing user values |
| Validator | Check shape, ranges, IDs, and cross-references | Silently repair invalid data |
| Transaction Coordinator | Coordinate a logical change and report commit outcome | Pretend multiple browser stores are atomic |
| Backup Manager | Export, inspect, restore, and verify user data | Omit separately stored media without warning |
| Error Reporter | Capture actionable, privacy-safe diagnostics | Upload personal study data |
| Derived-state services | Recalculate XP, currency, streaks, and insights | Become a second source of truth |

### 3.2 Repository boundary

Feature code should gradually move from direct `db` mutation plus `save()` to named repository operations.

Illustrative API (not implemented yet):

```js
await aster.records.create(record);
await aster.records.update(recordId, patch);
await aster.records.remove(recordId);

const result = await aster.backups.inspect(file);
if (result.valid) await aster.backups.restore(file);
```

The initial adapter may continue to use the existing single localStorage document. The public interface should not expose whether the data is stored in localStorage or IndexedDB.

Do not add a repository facade that merely renames `save()` without enforcing validation, consistent failure results, and tests. Migrate one feature at a time.

## 4. Data model and schema evolution

### 4.1 Explicit envelope

At a suitable migration point, introduce an envelope around the existing payload:

```json
{
  "schemaVersion": 1,
  "appData": {
    "records": [],
    "reports": []
  },
  "metadata": {
    "lastModified": "ISO-8601 timestamp"
  }
}
```

This is a proposed shape only. Do not change the current `aster-data-v1` payload until a migration is implemented and tested.

### 4.2 Migration rules

- Migrations are ordered, deterministic functions: `vN -> vN+1`.
- Each migration operates on a cloned value and never mutates the source.
- Validate before and after every migration.
- Preserve unknown fields unless a documented migration explicitly handles them.
- Never invent scores, dates, study durations, or user intent.
- Keep a recoverable pre-migration snapshot until the migrated payload is committed and re-read successfully.
- If migration fails, keep the original payload and show recovery guidance.
- Test every supported old schema fixture against the current schema.

### 4.3 Collection ownership

Define an owner and validator for every persisted collection, including nested and derived references.

Initial inventory to keep synchronized with actual code:

- Study: `records`, `reports`, `studyTasks`
- Learning: `reviews`, `curricula`, `mistakes`, mock results / targets
- Adventure: `claimed`, `inventory`, `equipped`, `partyMembers`, companion and story progress
- Settings: goal, background, and other user preferences
- Separate media store: photo archive records and blobs

A schema inventory test should fail when a newly persisted top-level collection is added without a declared owner and validation policy.

## 5. Transaction and save semantics

### 5.1 Required operation lifecycle

1. Read the current authoritative value.
2. Validate the command and referenced IDs.
3. Create an isolated candidate state.
4. Validate the candidate state and cross-collection invariants.
5. Persist the candidate.
6. Read back and verify the committed representation where practical.
7. Publish the new in-memory state and update the UI only after commit.
8. Return a structured success or failure result.

A failure must leave the UI and in-memory state consistent with the last committed state.

### 5.2 Multi-store caution

localStorage and IndexedDB do not share a transaction. A write spanning the study document and photo archive cannot be described as atomic.

For cross-store workflows:
- Prefer independent operations with explicit completion states.
- If a multi-step workflow is unavoidable, record a small recovery journal and define idempotent retry/compensation behavior.
- Test interruption after each step.
- Never clear the old copy until the new copy has been verified.

### 5.3 Concurrent tabs

Before adding cross-tab editing or sync, define conflict behavior. At minimum:
- Listen for localStorage changes and detect stale in-memory revisions.
- Do not silently overwrite a newer revision from another tab.
- Show a recoverable conflict state.
- Test simultaneous edits and tab closure.

## 6. Validation and Data Guardian

Backup validation and live-data integrity checking should share the same schema definitions, while retaining different entry points and user messages.

Required coverage:
- Every top-level persisted collection.
- Required fields, primitive types, allowed ranges, and string length limits.
- Unique IDs and duplicate dates where uniqueness is required.
- Valid dates (not merely date-shaped strings).
- Cross-references: record -> curriculum/unit, equipment -> inventory/shop slot, companion -> known character, story progress -> known chapter.
- Nested arrays and objects, including histories and practice outcomes.
- Unknown fields: explicitly decide whether each schema is forward-compatible or rejects them.

Repair policy:
- Validation is read-only.
- A repair plan is a proposal, not an automatic mutation.
- Never guess a missing value.
- Show affected paths and the exact proposed action.
- Preserve the original raw data before applying a repair.
- Verify the resulting data after repair and retain an audit entry.
- If no safe repair exists, offer export/recovery guidance rather than destructive normalization.

## 7. Backup and restore contract

The user-facing backup experience must state exactly what is included.

- Standard backup: all validated application JSON state.
- Photo archive: separate export unless and until a versioned combined archive format is implemented.
- Include a backup format version and creation timestamp in the export envelope.
- Inspect before restore: show version, included collections, counts, and validation errors.
- Restore to a candidate state first; never clear current state before candidate validation succeeds.
- Keep a pre-restore recovery snapshot.
- Verify persisted data after restore.
- Test malformed files, old versions, large files, interrupted writes, quota errors, and duplicate IDs.

## 8. Derived state and reward integrity

Treat study records and completed user actions as authoritative inputs. XP, levels, streaks, coins, and recommendations are derived or explicitly recorded outcomes.

For each derived system, document:
- Source fields.
- Calculation function.
- Rounding rules.
- Whether the result is recomputed or persisted.
- Idempotency key for claimable rewards.
- Behavior after edit/delete/import/restore.
- Invariants and test fixtures.

Avoid a mixed model where a value is sometimes recalculated and sometimes independently incremented without a clear reconciliation rule.

## 9. Error handling and observability

Use structured, user-safe error categories:

- `storage.read_failed`
- `storage.write_failed`
- `storage.quota_exceeded`
- `schema.invalid`
- `migration.failed`
- `backup.invalid`
- `restore.failed`
- `conflict.stale_revision`

For each error, record a correlation ID, operation, timestamp, and safe technical detail. Do not include study content, memo text, names, or other personal data in telemetry.

The UI should distinguish:
- Saved successfully.
- Saving.
- Save failed; changes not committed.
- Data needs recovery.
- Offline (which does not itself imply a local save failure).

## 10. Testing strategy and release gates

### Unit tests
- Schema validation and migration fixtures.
- Repository create/update/delete behavior.
- Failed writes and rollback.
- Idempotent reward claims.
- Derived-state invariants.
- Recovery snapshot preservation.

### Browser integration tests
- Add/edit/delete a study record, reload, and verify.
- Add a review, curriculum unit, mistake, and mock result; reload and verify.
- Export, inspect, restore, and compare logical state.
- Simulate quota/write failures.
- Verify IndexedDB photo archive transaction completion and duplicate filenames.
- Test two tabs editing the same dataset.
- Test offline startup and app update lifecycle.

### Release gates
A Core change is not ready to merge until:
1. Focused tests pass.
2. Full `npm test` passes.
3. No unrelated data-format changes appear in the diff.
4. Old-data fixtures remain readable.
5. Failure paths are tested, not only successful paths.
6. Mobile browser verification is recorded for user-facing flows.
7. The roadmap and migration notes are updated.

## 11. Incremental implementation sequence

### Step 0 — Baseline and inventory
- Confirm the latest PR head and compare it with `main`.
- Run the existing CI suite and record the actual test count.
- Inventory all reads/writes of `db`, `save()`, localStorage keys, and IndexedDB stores.
- Map every persisted field to its owner and validator.
- Do not change storage formats.

### Step 1 — Validation parity
- Extract shared schema validators for every persisted collection.
- Make live integrity checks and backup import use the same rules.
- Add fixtures for valid legacy data and malformed nested values.
- Add a test that detects unregistered persisted collections.

### Step 2 — Persistence boundary
- Introduce a small repository facade over the current storage helper.
- Convert one low-risk feature at a time.
- Require structured results and rollback semantics.
- Keep the old storage key and payload format.

### Step 3 — Schema versioning
- Add a version envelope only after compatibility fixtures and migration tests exist.
- Implement one deterministic migration from the current payload.
- Preserve pre-migration snapshots and verify round-trip behavior.

### Step 4 — Browser reliability
- Add browser-level flows, storage failure simulation, multi-tab conflict detection, and mobile verification.
- Improve Service Worker update messaging and offline asset tests.

### Step 5 — Storage evolution decision
- Benchmark current localStorage limits and performance with realistic data.
- Move suitable collections to IndexedDB only if evidence justifies it.
- Define migration, rollback, export, and recovery before moving any user data.

## 12. Definition of done for ASTER Core

ASTER Core is ready to support major new feature development when:

- Every persisted collection has an owner and validator.
- Every data mutation goes through a tested persistence boundary.
- Schema upgrades are versioned, deterministic, reversible through preserved snapshots, and tested against old fixtures.
- Backup/restore coverage is explicit and honest about separately stored media.
- Derived rewards and progress have tested invariants.
- Browser integration tests cover core user journeys and failure paths.
- Local-first operation remains usable without network access.
- No user data is silently discarded, guessed, or overwritten.

Until then, new features may continue only when they use the existing safe paths and include focused regression tests.
