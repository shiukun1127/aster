# Supabase snapshot POC — verification runbook

> Disposable project only. Do not connect real ASTER user data or production credentials.
> Companion migrations: `supabase/migrations/20261213000100_account_state_snapshot_poc.sql` and `supabase/migrations/20261213000200_validate_aster_snapshot_v1.sql`.

## What this prototype covers

- Snapshot owner is always `auth.uid()`; there is no owner ID argument.
- RLS exposes only the caller's snapshot row.
- Authenticated clients can select their own snapshot but cannot directly insert, update, or delete it.
- Writes go through one security-definer RPC with a fixed empty search path.
- The RPC serializes writes per account, uses an expected revision, rejects stale writes, and makes retries idempotent by operation ID.
- Reusing an operation ID with different content is rejected.
- Payload is limited to a JSON object of at most 1 MiB and schema version 1.

## Explicit limitations

This is a backend contract spike, not a complete sync feature.

- The database now enforces a closed version-1 ASTER payload contract before every snapshot insert/update. Required `records`, `reports`, and `bosses` collections are validated; optional known fields may be absent for legacy payloads. Unknown top-level fields are rejected until a deliberate schema-version migration defines their handling.
- The v1 validator covers study records, reports, mock results, study tasks, reviews/history, mistakes, curricula/units, reward claims, inventory/equipment references, party membership, companion progress, preferences, and core numeric/date invariants. Photo Blobs remain outside this snapshot contract.
- The idempotency ledger retains the request payload for comparison. Retention, compaction, and storage growth need a production policy.
- No client adapter, authentication UI, offline queue, migration preview, conflict UI, export/delete flow, or photo sync exists.
- No provider region, price, free-tier behavior, or iPhone Safari session behavior has been measured.
- Do not place a Supabase service-role key in the browser. The app must use only the public anon/publishable key with authenticated user sessions and RLS.

## Disposable-project setup

1. Create a temporary Supabase project in a region suitable for a latency test from Japan.
2. Apply the migration using the Supabase CLI or SQL editor.
3. Create two ordinary Auth users, A and B, using the Auth dashboard or Auth API.
4. Obtain each user's normal authenticated access token. Never use the service-role key for the client-side tests.
5. Execute the following checks separately under each user's authenticated JWT context. Use fresh UUID operation IDs for each new operation.

## Automated local database tests

The repository includes a minimal local-only Supabase configuration at
`supabase/config.toml` and a pgTAP integration test at
`supabase/tests/database/account_state_snapshots.test.sql`. Studio, local SMTP, and Storage
are disabled; this is a database contract-test stack, not a complete app stack.

With Docker and the Supabase CLI installed, run:

```sh
supabase start
supabase db reset
supabase test db
```

The original snapshot/RLS pgTAP test plan has **22 assertions** (`plan(22)`). The additional schema-contract suite lives at `supabase/tests/database/account_state_snapshot_schema.test.sql` and has **17 assertions** (`plan(17)`). It creates two synthetic Auth users and checks
own-row visibility, cross-account isolation, first commits, idempotent replay, stale-revision
rejection, direct INSERT/UPDATE/DELETE denial, idempotency-ledger confidentiality,
unauthenticated RPC rejection, operation-ID misuse, unsupported schema versions,
non-object payload rejection, and the 1 MiB payload limit. It ends with a rollback and
must never be pointed at production.

### Verified CI result — 2026-12-13

GitHub Actions run
[49070538783](https://github.com/shiukun1127/aster/actions/runs/49070538783) completed
successfully for the 22-assertion test-plan commit on branch `foundation/supabase-db-tests-20261213`.

- Regression tests: success.
- Supabase CLI setup and version verification: success (CLI 3.6.0).
- Disposable local Supabase stack startup: success.
- Database reset and migration application: success.
- pgTAP suite at the recorded head: **1 file, 22 assertions, CI job successful**.
- Regression test job: success.
- Local Supabase stack cleanup: success.

The schema-contract test suite also checks current and documented legacy payloads, malformed nested values, duplicate identities, invalid dates and ranges, unknown fields, cross-field equipment references, and that rejected candidates leave the previous revision and payload unchanged. The earlier 13-assertion run remains historical evidence only. The current SQL file declares
`plan(22)`, and the run above validates that version. The pgTAP suite itself is sequential; the independent-session harness described below is the separate proof for simultaneous first writes and updates.

This CI validation uses a disposable local database. It does not verify a hosted Supabase
project, production credentials, real user data, client-side sync, or multi-device behavior.

## Known development constraints and failure avoidance

### GitHub API rate limits

A previous CI setup attempt using `supabase/setup-cli@v1` with a dynamically resolved
`latest` version hit GitHub API rate limiting while resolving the CLI release. This was
an environment/setup failure; it occurred before SQL assertions ran.

To avoid repeatedly hitting the same wall:

- Keep `supabase/setup-cli@v3` and the explicit CLI version pin (`3.6.0`) in CI.
- Do not switch back to `@v1` or dynamically resolve `latest` unless there is a deliberate,
  tested reason.
- Treat GitHub API rate-limit responses (for example, HTTP 403 with a rate-limit message)
  as a shared quota constraint, not as evidence of a broken migration or test.
- Do not repeatedly rerun the same API-backed lookup or workflow immediately. Check the
  available rate-limit reset time when exposed, wait for the reset window, then make one
  targeted retry.
- Prefer already-known commit, release, and workflow identifiers; avoid unnecessary
  repeated metadata polling. Never expose or commit access tokens.

### Supabase CLI v3 configuration

Supabase CLI v3 removed the legacy `[inbucket]` section. Use `[local_smtp]` instead.
The email signup option belongs at `[auth.email].enabled` (not the deprecated
`[auth.email].enable_signup`).

## Independent-session concurrency proof

The CI workflow also runs `supabase/tests/concurrency/snapshot_concurrency.test.mjs` after the pgTAP suite. The harness is skipped by default in `npm test` and runs only when `ASTER_RUN_DB_CONCURRENCY=1` is explicitly set in the disposable database job.
This harness starts independent `psql` processes (separate PostgreSQL sessions) and uses only synthetic Auth users.
It refuses any `DATABASE_URL` whose host is not loopback, and CI points it at the disposable local database on port 54322.

The harness verifies:

- Two same-account first writes with expected revision `NULL`: exactly one commits and the other reports `conflict`; the winning full payload is the stored snapshot.
- Two same-account updates with the same expected revision: exactly one commits and the other reports `conflict`; the revision advances once and the winning payload remains intact.
- Two distinct accounts can commit in parallel without sharing revision state.

Run locally after `supabase start` and `supabase db reset`:

```sh
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres \
  ASTER_RUN_DB_CONCURRENCY=1 node --test supabase/tests/concurrency/snapshot_concurrency.test.mjs
```

The 500 ms in-transaction delay gives independently launched sessions an overlapping execution window; the harness checks outcomes, not throughput or latency.
This is still a local database proof, not a hosted-project or multi-device client test. Do not point it at production or use real account data.

## Required test matrix

| Test | User / request | Expected result |
|---|---|---|
| First commit | A, expected revision `NULL`, payload `{"records":[]}` | `committed`, revision 1 |
| Read own row | A selects `user_state_snapshots` | Exactly A's row |
| Cross-account read | B selects the table | A's row is invisible; B sees zero rows before own commit |
| Direct mutation | A attempts direct INSERT/UPDATE/DELETE | Permission denied |
| Ledger confidentiality | A selects `user_state_snapshot_operations` | Permission denied |
| First commit for B | B, expected revision `NULL` | `committed`, revision 1 for B, independent of A |
| Cross-account write | B calls RPC with a payload naming A in JSON | Any such field is ordinary untrusted payload; stored owner remains B |
| Normal update | A, expected revision 1 | `committed`, revision 2 |
| Stale update | A, expected revision 1 after revision 2 exists | `conflict`, current revision 2; stored payload unchanged |
| Retry | Repeat the exact prior operation ID and request | `duplicate`, same original result revision |
| Operation ID misuse | Reuse that ID with a different payload or expected revision | RPC rejects request |
| Unauthenticated call | No valid session | Rejected |
| Invalid schema envelope | Unsupported schema version, non-object JSON, or payload over 1 MiB | Rejected |
| Concurrent first writes | Two requests for A with expected revision NULL and different operation IDs | One commits; the other conflicts |
| Concurrent updates | Two requests both expect current revision N | Exactly one commits N+1; other conflicts |
| Account deletion | Delete disposable Auth user A | A's snapshot and operation rows cascade-delete |

## Acceptance gate before any ASTER integration

- [x] Initial 13-assertion local migration and pgTAP suite passed in CI.
- [x] Current 22-assertion pgTAP suite passes in CI.
- [x] Independent-session concurrency harness passes in CI for first-write and update races (run [49077093247](https://github.com/shiukun1127/aster/actions/runs/49077093247)).
- [ ] Duplicate delivery and operation-ID misuse behave as specified.
- [ ] Database policies and grants are inspected independently of the UI.
- [ ] No service-role secret appears in any public build artifact.
- [ ] Region latency, quotas, billing, backups, export/deletion, and inactivity policies are reviewed.
- [ ] iPhone Safari/PWA session refresh, sign-out, and account switching are manually tested.

Record the project region, migration version, test date, SQL results, and unresolved failures here
before treating the provider as selected.


## Server-side ASTER v1 payload contract

Migration `20261213000200_validate_aster_snapshot_v1.sql` installs a database trigger on `public.user_state_snapshots`. It validates the candidate payload before an insert or update, so the check is not dependent on browser-side validation or on a particular RPC caller. The trigger also pins the accepted schema version to v1.

Compatibility policy for this version:

- `records`, `reports`, and `bosses` are required arrays, matching the current app's base state and backup import requirements.
- Known optional v1 fields may be absent; the client can apply its existing defaults when restoring a legacy payload.
- Unknown top-level fields are rejected. Adding a new persisted field requires an explicit contract update and tests, or a new schema version with a documented migration and rollback path.
- Nested collection identities, subject references, dates, numeric ranges, party/inventory/equipment references, and core counters are checked server-side.
- Photo archive Blobs, focus timer state, tutorial flags, and device-only preferences are not part of this snapshot payload.

The contract tests use synthetic data and verify that a rejected candidate cannot advance the stored revision or replace the last known-good payload. This is a local database contract, not yet an authenticated client migration or production rollout.


## Retention and recovery policy (local POC)

The retention migration `20261213000300_snapshot_retention_recovery.sql` implements the following proposed policy for review:

- **Payload retention:** retain the original request JSONB for 30 days, then compact it to a SHA-256 digest plus immutable owner/operation ID, expected revision, schema version, result revision, and commit timestamp. Exact retries can still return the original result for the account lifetime because the digest is retained; a different request using the same ID is rejected.
- **Operation-ID tombstones:** digest rows are retained for the lifetime of the account. A compacted ID cannot be reused with different request content; account deletion cascades the tombstones.
- **Previous snapshots:** archive the prior revision before replacement; retain at most the latest five previous revisions and no history older than 90 days. Recovery uses an owner-authenticated RPC and commits the selected payload as a new revision through the normal CAS/idempotency path. Revision numbers never move backwards.
- **Maintenance:** active accounts compact their own expired request payloads during commits. A service-role maintenance job should call `maintain_user_snapshot_retention()` daily to compact inactive accounts and enforce the global history cap/age. Do not expose this function to authenticated clients.
- **Deletion:** deleting the Auth user cascades the current snapshot, retained history, and operation tombstones.

The 30-day request-payload retention, five-revision cap, and 90-day history window are proposed product defaults, not yet production-approved retention commitments. Before launch, confirm legal/privacy requirements, user-facing deletion/export behavior, backup retention, and the scheduler/monitoring owner. No study content is written to operational logs.

The new pgTAP suite uses synthetic accounts to cover history creation, restore as a new revision, compaction, post-compaction duplicate replay, operation-ID misuse, and account deletion. CI evidence is required before closing Issue #155.
