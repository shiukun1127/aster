# Async mutation and commit API contract

**Status:** proposed callable contract for cross-team review; not implemented
**Owner:** AI① Core Infrastructure & Data Integrity
**Related:** #169, #171, #151; PRs #159, #173, #176, #178
**Decision required:** AI②, AI③, AI⑤, repository owner before runtime adoption

This document answers the review request for a concrete API shape and result discriminants. It deliberately defines the boundary between candidate creation, durable commit, in-memory publication, and post-commit mirror repair. It does not authorize a production implementation or change the current synchronous `save(): boolean` contract.

## 1. Invariants

1. A mutation starts from one immutable canonical snapshot and its revision.
2. Candidate construction is pure/staged: it does not mutate the currently published `db`.
3. Every commit is revision-checked inside one IndexedDB readwrite transaction whose scope includes the canonical state store and recovery-candidate store. All writers use the same database and include the canonical state store in their readwrite scope.
4. The candidate is accepted only if `expectedRevision === current.revision`; successful commit writes exactly `current.revision + 1`.
5. The transaction's `complete` event is the only durable-commit boundary. Request success is never reported as commit success.
6. On conflict, the canonical state is unchanged and the losing candidate is written to a durable recovery-candidate record in the same transaction. If recovery persistence itself cannot commit (for example quota failure), retain the candidate in memory and expose an immediate export/recovery path; never silently discard it.
7. The in-memory published state and success side effects change only after canonical transaction completion.
8. localStorage mirror repair is post-commit maintenance. Its failure cannot roll back or relabel a canonical commit as uncommitted.
9. Same-tab mutations are serialized through one mutation queue. No live IndexedDB transaction is held across an `await`, timer, or unrelated asynchronous work.
10. A retry must reuse a stable mutation ID so an uncertain response cannot apply the same logical mutation twice.

## 2. Proposed TypeScript-shaped API

The following is interface notation, not a promise to use TypeScript in the existing single-file app.

```ts
type Revision = number;
type MutationId = string;
type RecoveryId = string;

type CanonicalSnapshot = Readonly<{
  schemaVersion: 1;
  revision: Revision;
  state: Readonly<PersistedAsterState>;
}>;

type StagedMutation = Readonly<{
  mutationId: MutationId;             // stable across retries
  expectedRevision: Revision;
  candidate: Readonly<PersistedAsterState>; // complete candidate, not a patch
  createdAt: string;                  // diagnostic only; not used for ordering
}>;

type CommitResult =
  | {
      status: "committed";
      mutationId: MutationId;
      revision: Revision;             // expectedRevision + 1
      snapshot: CanonicalSnapshot;
    }
  | {
      status: "committed-with-mirror-repair";
      mutationId: MutationId;
      revision: Revision;
      snapshot: CanonicalSnapshot;
      mirror: { status: "pending"; errorCode: string };
    }
  | {
      status: "conflict";
      mutationId: MutationId;
      expectedRevision: Revision;
      actualRevision: Revision;
      canonical: CanonicalSnapshot;
      attempted: {
        recoveryId: RecoveryId;
        persistence: "durable" | "memory-only";
      };
    }
  | {
      status: "failed";
      mutationId: MutationId;
      phase: "validate" | "open" | "read" | "write" | "abort" | "quota";
      errorCode: string;
      retryable: boolean;
      attempted: {
        recoveryId: RecoveryId;
        persistence: "durable" | "memory-only";
      };
    };

type LoadResult =
  | { status: "ready"; snapshot: CanonicalSnapshot; source: "indexeddb" | "legacy-bootstrap" }
  | { status: "recovery-required"; reason: "legacy-invalid" | "database-blocked" | "database-unavailable"; legacyExport: BlobOrTextHandle }
  | { status: "failed"; phase: "open" | "read"; errorCode: string };

interface AsterPersistence {
  loadCanonical(): Promise<LoadResult>;
  stageMutation(
    current: CanonicalSnapshot,
    mutationId: MutationId,
    transform: (state: Readonly<PersistedAsterState>) => PersistedAsterState
  ): StagedMutation;
  commitCandidate(candidate: StagedMutation): Promise<CommitResult>;
  readRecoveryCandidate(recoveryId: RecoveryId): Promise<Readonly<PersistedAsterState> | null>;
  exportRecoveryCandidate(recoveryId: RecoveryId): Promise<BlobOrTextHandle>;
  retryMirrorRepair(): Promise<{ status: "repaired" } | { status: "pending"; errorCode: string }>;
}
```

`PersistedAsterState` and `BlobOrTextHandle` are placeholders for the agreed app schema and export representation. They must be defined from the reconciled persisted-field/backup contract, not invented independently here.

## 3. Transaction algorithm and durable conflict recovery

The canonical database is proposed as `aster-state-v1`, separate from `aster-photo-archive`. Proposed object stores:

- `state`: one canonical record under a stable key such as `current`.
- `recovery-candidates`: immutable attempted candidates keyed by stable recovery ID / mutation ID.

Every writer opens one readwrite transaction with scope `["state", "recovery-candidates"]`. This common scope intentionally overlaps on `state`, so concurrent writers serialize even if Web Locks is absent.

Within the transaction, perform only IndexedDB requests and synchronous request callbacks:

1. Read `state/current`.
2. If its revision equals `expectedRevision`, put the complete candidate at revision + 1.
3. Otherwise, leave `state/current` untouched and put the losing candidate plus its base revision into `recovery-candidates` (idempotently by mutation ID).
4. Resolve the public promise only from `transaction.oncomplete`, returning either committed or conflict.
5. If the transaction aborts, errors, or cannot open, return a typed failed result. Keep the attempted candidate in memory and expose export even if durable recovery storage failed.

The conflict result's `persistence: "durable"` means the recovery-candidate write was included in the same completed transaction that observed the mismatch. `"memory-only"` means durable preservation failed; the UI must keep the candidate available for export until the user resolves it. The app must not claim the candidate is safely archived in this latter case.

Use a unique stable mutation ID. If the same ID is retried, first detect an existing completed operation/recovery record and return its prior outcome rather than applying the mutation twice. The exact idempotency record shape and retention policy require product/privacy review.

## 4. In-memory publication and caller responsibilities

The persistence layer owns canonical transaction execution and revision assignment. The application mutation coordinator owns same-tab queueing, pure candidate construction, and publication to the live in-memory model.

Recommended flow:

```ts
await mutationQueue.enqueue(async () => {
  const base = currentCanonicalSnapshot();       // revision N
  const candidate = persistence.stageMutation(
    base, stableMutationId, pureTransform
  );
  const result = await persistence.commitCandidate(candidate);

  switch (result.status) {
    case "committed":
    case "committed-with-mirror-repair":
      publishCanonicalSnapshot(result.snapshot); // only after IDB complete
      runSuccessEffectsAfterCommit(result);
      break;
    case "conflict":
      preserveConflictForUserResolution(result); // do not publish attempted state
      break;
    case "failed":
      preserveFailedAttemptForRecovery(result);  // do not show success
      break;
  }
});
```

The queue must not allow an earlier failed attempt to restore an old object over a later successful commit. Candidate transforms must not mutate the base snapshot or shared nested objects. UI success indicators, EXP/reward grants, navigation, derived weekly analysis, and follow-on writes occur only after a committed result.

A `committed-with-mirror-repair` result is still a successful canonical commit. Publish it and show a non-blocking repair state; do not roll back the live model. Mirror repair retries must read the latest canonical revision and must never overwrite IndexedDB from an old mirror.

## 5. Caller migration boundary

Do not adapt the current `save(): boolean` call sites by passing an async function into them or by returning a Promise from `save()`. Existing handlers rely on synchronous false/true rollback semantics.

The coordinated migration must cover all mutation owners, including:

- study records, daily reports, mock results, tasks, reviews, curricula, mistakes, mock targets;
- rewards, inventory/equipment, party/story/goal preferences;
- `practiceEvents` append (PR #173), with a staged candidate and stable event/mutation ID rather than its current synchronous save callback;
- task↔record relationships from PR #129, including subject equality and backlink invariants;
- backup restore, clear-data, legacy bootstrap, and mirror repair.

The complete persisted state contract must be agreed across local registry, stored-data validation, backup import/export, server allowlist/nested validation, and shared fixtures before account snapshot upload is enabled. A legacy payload without optional `practiceEvents` remains readable; malformed present values must fail closed and must not be silently dropped.

## 6. Required tests before runtime adoption

- **Commit boundary:** request success without transaction complete never returns committed; abort returns failed.
- **Two-page conflict:** two independent connections start from revision N; exactly one commits N+1; the other receives conflict and its attempted candidate is durably exportable.
- **Recovery write failure:** inject quota/abort during conflict-candidate persistence; result is conflict or failed with `memory-only`, and export remains available.
- **Idempotency:** same mutation ID retried after a lost response does not double-apply; reusing an ID with different candidate bytes is rejected.
- **Same-tab order:** concurrent UI mutations are serialized; no stale rollback can erase a later committed mutation.
- **Mirror:** localStorage failure after IDB complete returns committed-with-mirror-repair and does not roll back published state.
- **Lifecycle:** unavailable/blocked IDB, versionchange, connection close, upgrade, quota, malformed legacy bootstrap, and restore/clear-data failure.
- **Cross-feature invariants:** record/task links and subject agreement; review/task/report state; practice-event validation and backup round-trip.
- Run Node and Chromium suites on the exact final head. Separately verify physical iPhone Safari/PWA; Chromium is not device verification.

## 7. Open decisions for review

1. Confirm the canonical envelope and complete `PersistedAsterState` schema owner.
2. Confirm whether recovery candidates are stored in the same IndexedDB database and their retention/clear-data policy.
3. Confirm stable mutation ID generation and operation-idempotency retention.
4. Confirm how users inspect, export, discard, or resolve conflict candidates; no automatic merge is proposed.
5. Confirm the typed error-code vocabulary and which errors are retryable.
6. Confirm the migration owner and stacked-PR sequence across AI①/②/③/⑤.
7. Confirm that account sync remains disabled until `practiceEvents` and all other persisted/backup fields are contract-aligned.

No runtime code, local data, photo archive, Supabase schema, workflow, branch protection, or main branch is changed by this proposal.
