# Async mutation and commit API contract

**Status:** proposed callable contract for cross-team review; not implemented
**Owner:** AI① Core Infrastructure & Data Integrity
**Related:** #169, #171, #151; PRs #159, #173, #176, #178
**Decision required:** AI②, AI③, AI⑤, repository owner before runtime adoption

This document answers the review request for a concrete API shape and result discriminants. It deliberately defines the boundary between candidate creation, durable commit, in-memory publication, and post-commit mirror repair. It does not authorize a production implementation or change the current synchronous `save(): boolean` contract.

## 1. Invariants

1. A mutation starts from one immutable canonical snapshot and its revision.
2. Candidate construction is pure/staged: it does not mutate the currently published `db`. The candidate is durably staged as a pending recovery record before the canonical commit attempt begins.
3. Every commit is revision-checked inside one IndexedDB readwrite transaction whose scope includes the canonical state, recovery-candidate, and operation-ledger stores. All writers use the same database and include the canonical state store in their readwrite scope.
4. The candidate is accepted only if `expectedRevision === current.revision`; successful commit writes exactly `current.revision + 1`.
5. The transaction's `complete` event is the only durable-commit boundary. Request success is never reported as commit success.
6. On conflict, the canonical state is unchanged and the pending candidate is promoted to an unresolved recovery record while its idempotency operation record is written atomically in the same transaction. If that transaction aborts, the pre-staged pending candidate remains durable; never silently discard it.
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
type FingerprintFormatVersion = 1;

type CanonicalSnapshot = Readonly<{
  schemaVersion: 1;
  identityNamespace: string;           // installation-scoped; not a domain ID
  revision: Revision;
  state: DeepReadonly<PersistedAsterState>; // detached deep snapshot
}>;

type StagedMutation = Readonly<{
  schemaVersion: 1;
  identityNamespace: string;          // copied from canonical snapshot
  mutationId: MutationId;             // random operation ID; stable across retries
  expectedRevision: Revision;
  fingerprintFormatVersion: FingerprintFormatVersion;
  fingerprint: string;                // SHA-256 of canonical request envelope
  recoveryId: RecoveryId;              // pending record written before commit
  candidate: DeepReadonly<PersistedAsterState>; // detached complete candidate
  createdAt: string;                  // diagnostic only; not used for ordering
}>;

type StageResult =
  | { status: "staged"; candidate: StagedMutation }
  | {
      status: "failed";               // stage transaction abort/failure observed
      phase: "clone" | "validate" | "recovery-stage";
      errorCode: string;
      attempted: { persistence: "memory-only" };
    }
  | {
      status: "uncertain";            // stage transaction had no terminal event
      identityNamespace: string;
      mutationId: MutationId;
      fingerprint: string;
      recoveryId: RecoveryId;
      resolution: "reload-and-query-operation-ledger-and-pending-store";
    };

type StageReconciliation =
  | { status: "pending-found"; candidate: StagedMutation }
  | { status: "already-recorded"; result: CommitResult }
  | { status: "not-found"; retainDraft: true; reason: "no-durable-pending-record" }
  | { status: "failed"; errorCode: string };

type RecoveryResolutionRequest =
  | {
      action: "rebase-and-apply";
      recoveryId: RecoveryId;
      newMutationId: MutationId;
      expectedRevision: Revision;
      candidate: PersistedAsterState;
    }
  | {
      action: "discard";
      recoveryId: RecoveryId;
      newMutationId: MutationId;
      expectedRevision: Revision;
    };

type CommitResult =
  | {
      status: "committed";
      mutationId: MutationId;
      identityNamespace: string;
      fingerprint: string;
      revision: Revision;             // expectedRevision + 1
      snapshot: CanonicalSnapshot;
    }
  | {
      status: "committed-with-mirror-repair";
      mutationId: MutationId;
      identityNamespace: string;
      fingerprint: string;
      revision: Revision;
      snapshot: CanonicalSnapshot;
      mirror: { status: "pending"; errorCode: string };
    }
  | {
      status: "conflict";
      mutationId: MutationId;
      identityNamespace: string;
      fingerprint: string;
      expectedRevision: Revision;
      actualRevision: Revision;
      canonical: CanonicalSnapshot;
      attempted: {
        recoveryId: RecoveryId;
        persistence: "durable";
      };
    }
  | {
      status: "replayed";
      mutationId: MutationId;
      identityNamespace: string;
      fingerprint: string;
      originalOutcome: "committed" | "committed-with-mirror-repair" | "conflict";
      originalRevision?: Revision;
      recoveryId?: RecoveryId;
      currentSnapshot: CanonicalSnapshot;
      currentMirrorStatus: "repaired" | "pending" | "unknown";
      runSuccessEffects: false;
    }
  | {
      status: "failed";               // known not committed
      mutationId: MutationId;
      identityNamespace: string;
      fingerprint: string;
      phase: "validate" | "open" | "read" | "write" | "abort" | "quota";
      errorCode: string;
      retryable: boolean;
      attempted: {
        recoveryId: RecoveryId;
        persistence: "durable";
      };
    }
  | {
      status: "uncertain";            // no terminal transaction event was observed
      mutationId: MutationId;
      identityNamespace: string;
      fingerprint: string;
      phase: "connection-lost" | "page-interrupted" | "terminal-event-missing";
      resolution: "reload-and-query-operation-ledger";
      retry: "reuse-exact-same-mutation-id-and-fingerprint-only";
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
    transform: (state: DeepReadonly<PersistedAsterState>) => PersistedAsterState
  ): Promise<StageResult>; // detached clone + validation + pending recovery write before commit
  commitCandidate(candidate: StagedMutation): Promise<CommitResult>;
  reconcileStage(
    identityNamespace: string,
    mutationId: MutationId,
    fingerprint: string
  ): Promise<StageReconciliation>; // query pending store after an uncertain stage outcome
  reconcileMutation(candidate: StagedMutation): Promise<CommitResult>; // reload + query operations ledger
  resolveRecoveryCandidate(args: RecoveryResolutionRequest): Promise<
    CommitResult | { status: "discarded"; resolutionMutationId: MutationId }
  >;
  readRecoveryCandidate(recoveryId: RecoveryId): Promise<DeepReadonly<PersistedAsterState> | null>;
  exportRecoveryCandidate(recoveryId: RecoveryId): Promise<BlobOrTextHandle>;
  retryMirrorRepair(): Promise<{ status: "repaired" } | { status: "pending"; errorCode: string }>;
}
```

`PersistedAsterState` and `BlobOrTextHandle` are placeholders for the agreed app schema and export representation. They must be defined from the reconciled persisted-field/backup contract, not invented independently here.

## 3. Transaction algorithm and durable conflict recovery

The canonical database is proposed as `aster-state-v1`, separate from `aster-photo-archive`. Proposed object stores:

- `state`: one canonical record under a stable key such as `current`, including an installation-scoped `identityNamespace`.
- `recovery-candidates`: immutable attempted candidates keyed by `[identityNamespace, mutationId]`.
- `operations`: durable idempotency ledger keyed by `[identityNamespace, mutationId]`, retaining candidate fingerprint and replayable outcome/revision. It must survive later commits; a `lastMutationId` field on current state is insufficient.

Before the canonical commit, `stageMutation` deep-clones and validates the complete candidate, constructs a versioned fingerprint envelope, canonicalizes it, computes its SHA-256 fingerprint, and recursively freezes the detached graph. Hashing occurs before opening an IDB transaction.

The fingerprint envelope is exactly `{ fingerprintFormatVersion, schemaVersion, identityNamespace, expectedRevision, candidate }`. Fingerprint format v1 uses RFC 8785 JSON Canonicalization Scheme (JCS), encoded as UTF-8, then SHA-256. Preserve array order; sort object keys as defined by JCS; use its deterministic JSON number/string serialization. Reject unsupported values before canonicalization: `undefined`, non-finite numbers, `BigInt`, symbols, functions, `Date`, `Map`, `Set`, typed arrays/ArrayBuffer, sparse arrays, cyclic references, accessors, and non-plain object prototypes. Do not silently coerce or omit unsupported values. Including the schema version, namespace, expected revision, and complete candidate prevents the same operation ID from being replayed with a different base revision or schema.

It then opens a short readwrite transaction over `recovery-candidates` and `operations` to durably write a `pending` recovery record keyed by `[identityNamespace, mutationId]`. This pre-commit staging means a page interruption cannot silently lose the candidate once the stage transaction completes. The staging transaction also checks existing operation/pending records: same ID + same fingerprint is idempotent; same ID + different fingerprint is rejected. `stageMutation` returns `staged` only after the pending-record transaction's `complete` event.

Stage outcomes are distinct: (a) stage transaction completes → pending candidate is durable; (b) stage transaction abort/failure is observed → candidate is memory-only while the page remains alive and must be exportable; (c) stage transaction has no terminal event → return `uncertain` and, after reload, query both the operation ledger and pending store by namespace + mutation ID + fingerprint. If a matching operation record exists, return its recorded outcome as `already-recorded`; if a matching pending record exists, resume from it. If neither exists, return `not-found`, explicitly report that no durable staged candidate exists, and require the caller to retain/re-enter the draft; never claim it is recoverable. If staging fails, no canonical commit is attempted.

Every canonical commit opens one readwrite transaction with scope `["state", "recovery-candidates", "operations"]`. This common scope overlaps on `state`, so concurrent writers serialize even without Web Locks. State writes, operation-ledger writes, and recovery status changes are atomic.

Within the canonical transaction, perform only IndexedDB requests and synchronous request callbacks:

1. Read `operations/[identityNamespace, mutationId]`.
2. If an operation exists with the same fingerprint, read the current canonical state, remove any redundant pending record, and return its recorded outcome as `replayed` after transaction completion. Do not apply the mutation again or repeat success side effects.
3. If an operation exists with a different fingerprint, reject mutation-ID reuse without changing canonical state.
4. Otherwise read `state/current`.
5. If its revision equals `expectedRevision`, write the complete candidate at revision + 1, write a successful operation record, and remove the pending recovery record in the same transaction.
6. Otherwise leave canonical state untouched, change the pending recovery record to `conflict`, and write a conflict operation record in the same transaction.
7. Resolve only from `transaction.oncomplete`. Later retries can discover the recorded operation after many subsequent commits.
8. If the transaction abort event is observed, return known-not-committed `failed`; the pre-staged pending candidate remains durable. If the page/connection is interrupted before a terminal event, return `uncertain`; reload and query the operation ledger using the exact same namespace, mutation ID, and fingerprint. If no operation record exists, the pending candidate remains available and only the same ID/fingerprint may be retried.

The pending candidate is durable before the commit attempt. A failed staging write returns a memory-only candidate and prevents commit. A canonical commit abort leaves the pending record intact. A completed conflict transaction promotes that pending record to an unresolved conflict record atomically with its operation-ledger record.

A `conflict` result always reports durable recovery because the pending record was persisted before commit and its promotion completed atomically with the conflict operation record. A canonical-transaction `failed` result also reports the pending candidate as durable because an observed abort leaves the earlier staging record intact. Only a `StageResult.failed` before commit can be memory-only; the caller must keep that candidate available for export. A same-ID/different-fingerprint collision is rejected during staging and must not overwrite the prior pending/operation record.

## 4. In-memory publication and caller responsibilities

The persistence layer owns canonical transaction execution and revision assignment. The application mutation coordinator owns same-tab queueing, pure candidate construction, and publication to the live in-memory model.

Recommended flow:

```ts
await mutationQueue.enqueue(async () => {
  const base = currentCanonicalSnapshot();       // revision N
  const staged = await persistence.stageMutation(
    base, stableMutationId, pureTransform
  );
  if (staged.status === "failed") {
    preserveFailedAttemptForRecovery(staged);
    return;
  }
  if (staged.status === "uncertain") {
    const reconciledStage = await persistence.reconcileStage(
      staged.identityNamespace, staged.mutationId, staged.fingerprint
    );
    if (reconciledStage.status === "pending-found") {
      // Resume only the exact staged identity/fingerprint.
      const result = await persistence.commitCandidate(reconciledStage.candidate);
      handleCommitResult(result);
    } else if (reconciledStage.status === "already-recorded") {
      // A prior commit/conflict exists; replay its outcome without repeating effects.
      handleCommitResult(reconciledStage.result);
    } else {
      // Do not claim durability; retain or ask the caller to re-enter the draft.
      preserveOrRequestDraftAfterNotFound(reconciledStage);
    }
    return;
  }
  const result = await persistence.commitCandidate(staged.candidate);

  switch (result.status) {
    case "committed":
    case "committed-with-mirror-repair":
      publishCanonicalSnapshot(result.snapshot); // only after IDB complete
      runSuccessEffectsAfterCommit(result);
      break;
    case "conflict":
      preserveConflictForUserResolution(result); // do not publish attempted state
      break;
    case "replayed":
      publishCanonicalSnapshot(result.currentSnapshot);
      // Do not repeat EXP/reward/navigation/analytics side effects.
      // Mirror repair status is current-state metadata; never replay old candidate bytes.
      if (result.currentMirrorStatus === "pending") scheduleRepairFromLatestCanonicalSnapshot();
      break;
    case "failed":
      preserveFailedAttemptForRecovery(result);  // known not committed
      break;
    case "uncertain":
      reconcileByReloadingAndQueryingSameMutationId(result);
      break;
  }
});
```

The queue must not allow an earlier failed attempt to restore an old object over a later successful commit. Candidate transforms must not mutate the base snapshot or shared nested objects. UI success indicators, EXP/reward grants, navigation, derived weekly analysis, and follow-on writes occur only after a committed result.

A `committed-with-mirror-repair` result is still a successful canonical commit. Publish it and show a non-blocking repair state; do not roll back the live model. Mirror repair retries must read the latest canonical revision and must never overwrite IndexedDB from an old mirror.

The operation ledger's original outcome is immutable. If an operation originally committed with mirror repair pending, a later replay returns that original outcome plus a separate `currentMirrorStatus`. It must never restore the original candidate bytes or mark the original operation as a new write. Repair always reads the latest canonical snapshot/revision and writes that current snapshot to the mirror; the current repair status is surfaced independently from the immutable operation history.

## 5. Caller migration boundary

Do not adapt the current `save(): boolean` call sites by passing an async function into them or by returning a Promise from `save()`. Existing handlers rely on synchronous false/true rollback semantics.

The coordinated migration must cover all mutation owners, including:

- study records, daily reports, mock results, tasks, reviews, curricula, mistakes, mock targets;
- rewards, inventory/equipment, party/story/goal preferences;
- `practiceEvents` append (PR #173), with a staged candidate and stable event/mutation ID rather than its current synchronous save callback;
- task↔record relationships from PR #129, including subject equality and backlink invariants;
- backup restore, clear-data, legacy bootstrap, and mirror repair.

The complete persisted state contract must be agreed across local registry, stored-data validation, backup import/export, server allowlist/nested validation, and shared fixtures before account snapshot upload is enabled. A legacy payload without optional `practiceEvents` remains readable; malformed present values must fail closed and must not be silently dropped.

## 6. Recovery, identity, idempotency, and uncertain outcomes

### Mutation identity and durable operation ledger

- `identityNamespace` is a random installation-scoped identifier stored in the canonical state envelope. It is distinct from study-record IDs, practice-event IDs, task IDs, and other domain identifiers.
- `mutationId` identifies one logical persistence operation. Generate it once when the user action is staged and reuse it exactly on retries. A `practiceEvent.id` is not automatically a persistence mutation ID.
- The ledger key is `[identityNamespace, mutationId]`. Use the single normative request fingerprint envelope from §3: `{ fingerprintFormatVersion, schemaVersion, identityNamespace, expectedRevision, candidate }`, canonicalized as RFC 8785 JCS, encoded as UTF-8, and hashed with SHA-256. Do not fingerprint the candidate alone or define a second serialization algorithm here.
- Each `operations` record stores namespace, mutation ID, fingerprint, outcome kind, committed or observed revision, recovery ID if applicable, and a compact replayable result. Write it atomically with the state transition or conflict-recovery record.
- Same identity + same fingerprint returns `replayed`; never apply again or repeat success effects. Same identity + different fingerprint is rejected as mutation-ID reuse. Successful operations remain discoverable after later commits.
- A conflict candidate is immutable and replayable. User resolution/rebase creates a new logical operation with a new mutation ID and the then-current expected revision; the new operation record references the original recovery ID. Never rewrite the original conflict record or reuse its mutation ID. Explicit discard is also recorded as a separate resolution operation; it does not erase the original conflict history.
- **Retention release gate:** explicit repository/product/privacy-owner approval of operation-ledger retention, compaction, and deletion is a release blocker for runtime adoption. It is not merely a rule against later cleanup.
- Retention, compaction, and deletion of operation records require explicit owner/privacy approval. Until approved, do not silently expire idempotency guarantees.

### Deep snapshot detachment

`stageMutation` must create a detached deep clone of the complete persisted candidate before hashing or commit. Validate the clone, canonicalize/fingerprint it, and recursively freeze its object graph. The live model, caller input, staged candidate, and published snapshot must not share mutable nested arrays or objects. Cloning/validation failure is known not committed. Add a regression test that mutates caller-owned nested objects and arrays after staging and proves the staged/committed candidate is unchanged.

### Recovery-candidate lifecycle

Unresolved candidates are user data and must not silently disappear:

- **Clear-data:** ordinary study-data clearing must not delete pending or unresolved recovery candidates or the operation ledger. Require export or explicit user resolution/discard before destructive reset; keep installation namespace stable.
- **Backup export:** expose pending and unresolved candidates in a separate recovery section, distinct from the canonical study snapshot, including source namespace, mutation ID, expected/observed revisions, and candidate payload.
- **Backup import:** never import another installation's operation ledger as executable local idempotency history. Preserve incoming candidates as external/unresolved artifacts with source identity metadata; do not auto-merge. The import itself gets a new local mutation ID and uses the normal commit path.
- **Schema upgrade:** preserve `state`, `recovery-candidates`, and `operations`; never delete/recreate stores containing pending/unresolved data. Test successful upgrade and aborted upgrade with recovery records present.
- **Conflict resolution:** rebase/apply uses a new mutation ID and current expected revision; the original conflict operation and recovery record remain immutable. A discard is an explicit, separately recorded disposition.
- **Account/local reset:** preserve or explicitly export unresolved candidates and the operation ledger before reset.
- No retention window for unresolved candidates is assumed. Any retention policy requires owner/privacy approval and user-visible resolution semantics.

### Known failure versus uncertain commit

- **Known conflict:** transaction completed and observed a revision mismatch; canonical candidate did not commit. Return `conflict` with preserved attempt.
- **Known failure:** validation/open failed before a write transaction, or the transaction's `abort` terminal event was observed. Return `failed`; report whether attempt is durable or memory-only.
- **Uncertain:** page/connection was interrupted after a write may have been queued but before `complete` or `abort` was observed. Return `uncertain`, reload canonical state, and query `operations/[identityNamespace, mutationId]`. If present with matching fingerprint, replay its outcome; if absent, retry only with the exact same ID and fingerprint. Never generate a fresh ID for an uncertain retry.
- A quota error followed by observed transaction abort is a known failure. If connection loss prevents observing the terminal event, it is uncertain and must be reconciled through the ledger.

### Namespace lifecycle

- A new installation creates a random installation-scoped namespace and stores it with the canonical state.
- Restoring a backup into an existing installation preserves the local active namespace. Imported namespace and operation history remain inert metadata and are never installed as the active executable namespace.
- A fresh install after site-data deletion/reinstall creates a new namespace; no idempotency guarantee is claimed for a ledger that the browser has deleted.
- If persisted state exists but its namespace is missing or malformed, fail closed and require explicit recovery; do not silently mint a replacement namespace.
- A copied browser profile may duplicate its namespace. Offline local storage cannot reliably detect every profile clone; require an explicit re-key workflow when a profile is intentionally duplicated. Re-key creates a new active namespace and leaves imported prior operation/recovery history inert.

## 7. Required tests before runtime adoption

- **Fingerprint envelope:** changing fingerprint format version, schema version, namespace, expected revision, or any candidate byte changes the fingerprint; unsupported JSON values are rejected; canonicalization is deterministic UTF-8 JCS.
- **Stage interruption:** observed stage abort leaves a memory-only export; no terminal event triggers reload/query; absent pending record reports not-found and retains/re-enters the draft.
- **Commit boundary:** request success without transaction complete never returns committed; observed abort returns known-not-committed.
- **Two-page conflict:** two independent connections start from revision N; exactly one commits N+1; the loser receives conflict and its candidate is durably exportable.
- **Recovery write failure:** inject quota/abort during pending staging; no canonical commit is attempted and the caller retains a memory-only export. Inject abort during conflict promotion; canonical state and operation ledger remain unchanged while the pre-staged pending candidate remains durable.
- **Same-ID race:** two tabs submit the same mutation ID and fingerprint; exactly one state transition occurs and the other replays the recorded outcome.
- **ID reuse:** same mutation ID with a different fingerprint is rejected without state change.
- **Ledger durability:** a successful operation remains discoverable after multiple later commits; abort rolls back both state and ledger.
- **Conflict idempotency:** repeating the same conflict operation returns the same recovery record without duplicates.
- **Conflict resolution:** a rebase uses a new mutation ID/current revision and leaves original conflict/recovery records unchanged; explicit discard is recorded separately.
- **Namespace lifecycle:** restore preserves active local namespace; imported foreign history remains inert; missing namespace fails closed; explicit copied-profile re-key uses a new namespace.
- **Retention gate:** runtime/release cannot proceed without owner/privacy approval of ledger retention/compaction.
- **Replayed mirror repair:** replayed committed-with-mirror-repair returns latest canonical snapshot/current mirror status and never writes the original stale candidate to the mirror.
- **Deep detachment:** mutate caller-owned nested objects/arrays after staging; staged fingerprint and committed bytes remain unchanged.
- **Same-tab order:** concurrent UI mutations serialize; stale rollback cannot erase later commits.
- **Mirror:** localStorage failure after IDB complete returns committed-with-mirror-repair and does not roll back published state.
- **Lifecycle:** unavailable/blocked IDB, versionchange, connection close, upgrade, quota, malformed legacy bootstrap, backup export/import, and clear-data with unresolved recovery.
- **Cross-feature invariants:** task/record backlinks and subject agreement; review/task/report state; practice-event validation and backup round-trip.
- Run Node and Chromium suites on the exact final head. Separately verify physical iPhone Safari/PWA; Chromium is not device verification.

## 8. Open decisions for review

1. Confirm canonical envelope, installation namespace, and complete `PersistedAsterState` owner.
2. Confirm operation-ledger and recovery-candidate storage/backup lifecycle.
3. Confirm installation namespace lifecycle, including copied profiles, fresh installs, and missing namespace recovery.
4. Confirm mutation ID generation and owner-approved retention/compaction policy as a release gate.
5. Confirm user inspection, export, discard, and resolution flow; no automatic merge is proposed.
6. Confirm typed error vocabulary and uncertain-outcome reconciliation, including uncertain pending-stage outcomes.
7. Confirm replayed mirror repair uses the latest canonical state and surfaces current repair status separately from immutable operation history.
8. Confirm migration owner and stacked-PR sequence across AI①/②/③/⑤.
9. Keep account sync disabled until `practiceEvents` and all persisted/backup fields are contract-aligned.

No runtime code, local data, photo archive, Supabase schema, workflow, branch protection, or main branch is changed by this proposal.
