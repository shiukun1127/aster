# ASTER Account Data and Sync Architecture

> Status: implementation design proposal; not a deployed account or sync feature.
> Related: Issue #95, Issue #83, PR #96 (local storage inventory), PR #91 (local persistence safety).
> Baseline: current application is a static client-side app whose primary state is the `aster-data-v1` localStorage document. Photo Blobs are in a separate IndexedDB store.
>
> This document deliberately does not add authentication dependencies, cloud endpoints, secrets, or runtime behavior.

## 1. Decision summary

1. Keep ASTER usable in local-only mode without an account or network.
2. Treat cloud sync as explicit opt-in. Signing in alone must not upload local study data.
3. Use the authenticated immutable subject ID as the owner key. Never authorize using a client-supplied `user_id`, email, display name, or local profile field.
4. Preserve the current local payload as the initial sync unit. Do not normalize every feature into separate tables before the data contract is stable.
5. Start with a versioned per-user snapshot and optimistic concurrency. A stale write must return a conflict; it must never silently overwrite the server snapshot.
6. Keep photo archive synchronization out of the first release. It has separate storage, privacy, size, and delete semantics.
7. Select a provider only after a small security and device-compatibility spike. Supabase is the leading candidate, not an approved production dependency.

## 2. Data ownership boundaries

| Data surface | Proposed scope | Initial sync policy |
|---|---|---|
| Main app state (`aster-data-v1`) | Account-owned after explicit opt-in | Sync as one validated, versioned snapshot |
| Study records, plans, reviews, mistakes, curricula, mock results | Account-owned | Included in main snapshot |
| RPG progression, inventory, party, bonds, story progress | Account-owned | Included in main snapshot |
| User preferences intended to follow the account | Account-owned | Include only after explicit classification |
| Home-goal labels and daily goal checks | Decision required | Keep device-local in v1 unless explicitly approved |
| Focus timer in progress | Device-local / ephemeral | Never sync in v1; do not turn elapsed timer state into a study record |
| Tutorial flags | Device-local initially | Revisit after onboarding behavior is stable |
| Photo archive IndexedDB Blobs | Separate media domain | Excluded from v1 sync; preserve current separate export |
| Browser caches, object URLs, notification permissions, SW caches | Device/browser-local | Never sync |

The source inventory in PR #96 is the baseline for this table. Re-run it before any migration because storage keys may change while other workstreams evolve.

## 3. Threat model and authorization contract

### Assets to protect

- Study history, notes, targets, mock results, and other user-authored learning data.
- RPG inventory, currency, rewards, party and story progression.
- Session credentials and refresh tokens.
- Pending offline operations and migration snapshots.
- Data belonging to another account on a shared browser profile.

### Threats

- A client changes an owner ID in a request to read or overwrite another account.
- A stale tab or device overwrites a newer snapshot.
- A user signs out while offline and a queued write is later sent under the next account.
- A partial migration duplicates or loses records.
- A provider admin/service key is bundled into a public static client.
- A shared browser shows cached data from the previous account.
- Unknown or malformed fields bypass validation during upload or restore.

### Non-negotiable rules

- The server derives the owner from the verified session/JWT. A client-provided owner field is ignored or rejected.
- Every read, insert, update, delete, RPC, and storage operation is covered by server-side authorization. Client-side filtering is not a security boundary.
- No service-role/admin secret may appear in `index.html`, public JS, build artifacts, or the Service Worker.
- Validate the complete payload on both client and server against an explicit schema version and size limits.
- Reject invalid payloads without modifying the last known-good server snapshot.
- Keep account data private by default; no public read/write policies.
- Log only safe operational metadata (operation ID, result category, timestamp, schema version). Do not log study content or notes.

## 4. Initial server data model

A first release can preserve the existing single-document local state while adding a narrow server envelope:

```text
user_state_snapshots
  owner_id       authenticated immutable subject ID
  schema_version integer
  revision       monotonically increasing integer
  payload        validated JSON document
  updated_at     server-generated timestamp
```

Constraints:

- Primary key: `owner_id` (one current snapshot per account in v1).
- `owner_id` references the provider's authenticated user identity.
- `revision` is incremented only by a successful compare-and-swap update.
- `updated_at` is generated by the server, not trusted from the client.
- Keep a bounded server-side revision history or recoverable previous snapshot before replacing the current one. Define retention and deletion behavior before production.
- Do not store photo Blobs in this table.

### Compare-and-swap contract

Client submits: authenticated session, expected revision, schema version, validated candidate payload, and a unique operation ID.

Server transaction:

1. Verify the session and derive the owner ID.
2. Validate schema version, payload size, and full payload shape.
3. Read the current revision for that authenticated owner.
4. If the expected revision differs, return `conflict` with the current revision metadata; do not write.
5. Otherwise write the candidate and increment revision atomically.
6. Return the committed revision and server timestamp.

Possible results: `committed`, `conflict`, `unauthenticated`, `invalid_payload`, `too_large`, `temporarily_unavailable`.

A retry must reuse the same operation ID. The server must make duplicate delivery idempotent and must not apply the same operation twice.

## 5. Client-side sync lifecycle

```text
Local-only use
    |
User explicitly chooses "Enable sync"
    |
Explain scope + show migration preview
    |
User confirms target account and exact data set
    |
Upload candidate snapshot (idempotent operation)
    |
Server validates + commits
    |
Client verifies returned revision and payload digest
    |
Mark this local dataset as linked to that account
```

- Signing in does not trigger upload.
- Do not merge local data into whichever account happens to be signed in.
- Migration preview shows record counts, schema version, last local save time, excluded device-local data, and media exclusion.
- Preserve the original local snapshot until the server commit and a read-back verification both succeed.
- If the upload fails, remain local-only and keep the original data untouched.
- If the account already has data, stop and offer an explicit compare/replace/keep-local decision. Never auto-merge two complete snapshots.
- A local dataset may be linked to only one account at a time. Switching account requires an explicit unlink/export flow.

## 6. Offline queue and account-switch safety

Do not queue arbitrary whole-snapshot writes without identity binding.

Each queued item must include:
- `operation_id` (random stable idempotency key),
- `account_subject_id` captured from the session at queue creation,
- `base_revision`,
- `schema_version`,
- validated payload or deterministic operation,
- creation time and retry state.

Before every retry:
1. Confirm the current authenticated subject exactly matches the captured subject.
2. If not, quarantine the item; never send it using the new session.
3. Re-check the current local dataset's account binding.
4. Submit with the original base revision and operation ID.
5. Treat a revision mismatch as a conflict, not a retryable network error.

Sign-out/account switch must synchronously stop sync, clear account-scoped in-memory state and UI caches, and quarantine or remove pending queue entries for the old subject. Do not delete local study data as a side effect of sign-out.

## 7. Conflict policy

For v1, use conservative snapshot-level conflict detection:

- One writer wins only when its expected revision matches.
- A stale client receives a conflict and retains its local candidate.
- Do not use last-write-wins for the entire ASTER state.
- Do not auto-merge RPG progression, currency, rewards, or story markers.
- A later merge tool may merge independent records by stable IDs, but same-record edits, deletion-vs-edit, ordering changes, and unknown collections must remain explicit conflicts.
- The UI must offer: keep this device's version, load cloud version, or export both for manual recovery. Any replacement requires a clear confirmation and a recoverable snapshot.

## 8. Provider evaluation

No provider has been selected. Current candidates to evaluate:

| Candidate | Fit | Risks / proof required |
|---|---|---|
| Supabase (Auth + Postgres + RLS) | Strong fit for relational ownership, immutable auth subject, SQL constraints, and row-level policies | Prove RLS on every exposed table/RPC; test Japan-region latency, browser session handling, free-tier pause/limits, backups and total cost |
| Firebase Auth + Cloud Firestore | Mature web auth and documented browser offline cache | Firestore offline sync uses last-write-wins for multiple changes to the same document; this conflicts with ASTER's no-silent-overwrite requirement unless a separate revision/conflict protocol is built |
| Appwrite Auth + Databases | User/session permissions and row-level permissions are available | Prove that permissions cannot be bypassed by any client-accessible path; test transaction/CAS support, Japan-region latency, free-tier inactivity behavior and operational burden |

### Provisional direction

Run a narrow Supabase proof-of-concept first because Postgres + RLS is a natural match for a per-account snapshot with an atomic revision check. This is a test priority, not a final provider decision. Keep a provider adapter boundary so the app's data contract is not coupled to a vendor SDK.

Provider selection gate:
- Confirm a suitable Japan/nearby region and measure latency from Japan.
- Confirm supported browser session behavior in iOS Safari/PWA.
- Demonstrate two-account isolation with automated negative tests.
- Demonstrate atomic compare-and-swap and idempotent retries.
- Review free-tier inactivity/pause behavior, quotas, backup/restore, data export/deletion, and realistic costs.
- Verify no privileged secret is required in the static client.

## 9. Phased implementation plan

### Phase A — Contract and threat model (this document)
- Agree data ownership boundaries and v1 exclusions.
- Keep provider choice provisional.
- Keep local-only behavior unchanged.

### Phase B — Provider spike (no production data)
- Create disposable test project and test accounts.
- Implement one private snapshot table and server-enforced ownership.
- Add tests proving account A cannot read/update/delete account B's row.
- Add atomic revision/CAS, duplicate operation, invalid payload, and oversized payload tests.
- Test Safari session lifecycle and sign-out/account switch.

### Phase C — Local repository boundary
- Introduce a small sync adapter that consumes validated snapshots; do not make feature modules call provider SDKs.
- Keep local persistence authoritative when sync is disabled.
- Add explicit sync status and recoverable errors.

### Phase D — Opt-in migration
- Preview, confirm, upload, read-back verify, then link the local dataset.
- Preserve local snapshot and recovery copy throughout.
- Test interrupted upload and repeated confirmation.

### Phase E — Offline sync and conflict UI
- Add account-bound queue and idempotent retry.
- Add explicit conflict screen and recovery/export options.
- Test offline sign-out and account switching.

### Phase F — Release gate
- Automated 2-account × 2-device isolation and sync suite.
- Legacy local-data and backup compatibility suite.
- Interrupted migration, duplicate delivery, stale revision, offline retry and restore tests.
- iPhone Safari/PWA manual acceptance.
- Document retention, account export, deletion and incident recovery.

## 10. Acceptance checklist

- [ ] Local-only mode works with no account and no network.
- [ ] Sign-in alone does not upload data.
- [ ] User explicitly chooses the account and dataset to migrate.
- [ ] Server derives owner identity from verified authentication.
- [ ] Two-account negative tests prove read/update/delete isolation.
- [ ] All writes use schema validation, idempotency, and atomic revision checks.
- [ ] Stale revision never silently overwrites server data.
- [ ] Offline queue cannot cross account boundaries.
- [ ] Sign-out/account switch cannot display previous account data.
- [ ] Local data survives every failed migration path.
- [ ] JSON backup remains usable; photo archive remains explicitly separate.
- [ ] Export, deletion, retention, and restore policies are tested.
- [ ] iPhone Safari/PWA behavior is verified before release.

## 11. Explicitly not implemented

This document adds no authentication, cloud database, network requests, sync queue, migration, account UI, or runtime behavior. ASTER remains local-first and device-local until the provider spike and security gates are completed.


## Server-side snapshot validation status (2026-12-13)

The local Supabase POC now has a database-enforced version-1 payload validator in migration `20261213000200_validate_aster_snapshot_v1.sql`. A trigger validates every candidate snapshot before insert/update, independently of client-side checks. The v1 contract requires `records`, `reports`, and `bosses`; optional known fields may be absent for legacy compatibility. Ordinary chapter progress is `storyRead` (an array of IDs); character-archive episode progress is `archiveStoryRead` (an ID-to-boolean object). The client compatibility migration must normalize legacy object-shaped `storyRead` into `archiveStoryRead` without dropping any IDs. Unknown top-level keys are rejected until a deliberate schema-version change documents migration and rollback. Tests cover nested records, reports, mock results, plans, reviews, mistakes, curricula, equipment references, party membership, and preservation of the last known-good revision on rejection.

This does not authorize a broad client rewrite. The current browser backup validator remains the client restore boundary and should be reconciled with this server contract by AI①/AI⑤ before the first account-sync adapter is enabled. Keep photos, focus timer state, tutorial flags, and device-local state out of the v1 snapshot.


## 12. Snapshot retention and recovery policy (POC proposal)

- Keep exact idempotent request payloads for **30 days**. Afterward null the payload and retain a SHA-256 digest tombstone and immutable operation metadata for the lifetime of the account. Exact retries can still return the original result for the account lifetime because the digest is retained; a different request with the same operation ID is rejected.
- Archive the prior snapshot on each successful replacement. Keep at most **five prior revisions** and no history older than **90 days**.
- Restore is owner-scoped and must use the normal expected-revision compare-and-swap and a fresh operation ID. A restore creates a new revision; it never rolls the revision counter backward.
- Current snapshots, recovery history, and operation tombstones all cascade-delete with the Auth account.
- Active-account commits opportunistically compact that account's aged payloads. A server-side service-role maintenance job must call `maintain_user_snapshot_retention()` daily to cover inactive accounts and enforce global history bounds. Never expose this maintenance function to browser clients.
- These windows/caps are POC defaults pending product, privacy, legal, export/deletion, backup, and operational review. Photo Blobs remain outside this mechanism.
