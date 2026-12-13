# Multi-tab write coordination proposal

**Status:** design proposal; no runtime behavior changed  
**Parent baseline:** PR #159, `fix/core-safety-integration-20261213`  
**Baseline commit:** `439bab90f01918544b64ead65a1dda928170ba3c`  
**Issue:** #169  
**Owner:** AI① Core Infrastructure & Data Integrity  
**Coordination required:** AI⑤ and AI② before any shared save-contract or persisted-state-envelope change

## 1. Problem statement

The current persistence baseline protects against a stale tab after another tab has completed a write. It uses a stored last-known payload, a compare-before-write check, and the `storage` event.

That is useful conflict detection, but localStorage does not expose an atomic compare-and-swap operation. Two independent same-origin contexts can both observe the same prior payload before either commits. A sequential stale-tab test does not prove that overlapping writes are serialized.

The current app-shell `save()` contract is synchronous and returns a boolean. The current PR #159 `index.html` has 44 call sites using that contract. A correct transaction boundary is asynchronous, so changing only the helper would break callers and rollback timing.

## 2. Options considered

| Option | Strength | Limitation / risk | Current disposition |
|---|---|---|---|
| IndexedDB readwrite transaction over one canonical state/revision record | The browser serializes overlapping readwrite transactions that cover the same object store; one transaction can perform revision check and replacement atomically | Requires a versioned database lifecycle, careful transaction callback discipline, migration/bootstrap rules, and compatibility review | **Recommended authoritative commit boundary**, subject to a focused two-connection proof-of-concept |
| Web Locks API | Same-origin exclusive lock shared by windows/workers; useful for queueing and reducing redundant transaction contention | Secure-context requirement; all writers must cooperate; must not be the only correctness primitive if IndexedDB is available | Optional optimization around the IndexedDB commit path, not the source of truth |
| localStorage lease / homemade lock key | No schema or DB migration | Lock acquisition/expiry is itself a non-atomic read/write race; tab suspension/crash and clock expiry create unsafe ownership assumptions | Reject as correctness primitive |
| Compare-before-write only | Simple; catches sequential stale writes | Not atomic; overlapping read/compare/write remains possible | Retain only as legacy diagnostics / mirror consistency check |

The design must not assume Web Locks availability. IndexedDB transaction serialization is the proposed correctness boundary, but it must be demonstrated with two independent same-origin connections before implementation is approved.

## 3. Proposed persisted-state contract

1. Introduce one canonical IndexedDB state record containing a schema version, monotonically increasing revision, and the complete serialized ASTER state. Use a dedicated database identity (proposed: `aster-state-v1`) and a single canonical object store; do not reuse or upgrade the existing `aster-photo-archive` database.
2. Every mutation submits an immutable candidate plus the revision it was based on.
3. In one readwrite transaction whose scope includes the same canonical state object store for every writer, re-read the current record, compare its revision with the candidate's expected revision, and either write revision + 1 or return a typed conflict. The serialization guarantee depends on all writers using overlapping readwrite transaction scopes on that same database/store. No await or unrelated asynchronous work may occur while relying on a live IDB transaction.
4. A stale candidate MUST NOT overwrite the canonical record. Preserve the attempted candidate and the current canonical record as separate recoverable versions; do not silently merge arrays or choose a winner.
5. Report success only after the IndexedDB transaction's `complete` event. A request-level success is not a committed transaction.
6. Keep localStorage as a legacy bootstrap/read-through mirror only. It must not remain a second independent write authority. Mirror failure after an IDB commit must be reported as a mirror-repair condition, not as a failed canonical commit that causes the caller to roll back already-committed state.
7. Define one-time legacy bootstrap explicitly: within the same IDB readwrite transaction, seed the canonical record only if absent. Preserve the original localStorage bytes until migration has been verified; malformed or ambiguous legacy data must remain recoverable and must never be replaced with blank state.
8. If IndexedDB is unavailable, blocked, or fails to open, fail closed for writes while preserving the attempted candidate and legacy data for export/recovery. Do not silently fall back to unprotected localStorage writes.
9. Preserve offline/local-first operation. No account sync is enabled by this change.

### Web Locks role

If available, a stable exclusive Web Lock (for example `aster-data-v1-write`) may serialize the higher-level mutation pipeline and reduce contention. Correctness must still be enforced by the IndexedDB transaction and revision compare, including when Web Locks is absent or disabled.

## 4. Async mutation and rollback migration

The existing call sites mutate `db` before invoking `save()`, then roll back when the save returns false. An asynchronous commit requires a deliberate migration across all 44 call sites, including:

- capture an immutable candidate and expected revision before yielding;
- serialize same-tab mutations so a later UI action cannot be accidentally erased by an earlier rollback;
- do not mutate the canonical in-memory state until the transaction commits, or use an explicit mutation transaction that can safely stage and publish state;
- show success UI, rewards, navigation, or follow-on effects only after the awaited commit succeeds;
- map conflict, quota, blocked/open failure, and transaction abort to distinct typed outcomes;
- migrate backup restore and clear-data through the same canonical transaction boundary.

Do not mechanically replace `save()` with an async function and prepend `await`. A central mutation queue or explicit immutable mutation API is likely required. AI③ learning call sites and AI⑤ shared-shell coordination must be included in the migration review.

## 5. Required proof and tests

### IndexedDB proof-of-concept gate

Before changing the application:

- Open two independent same-origin IndexedDB connections to the dedicated state database (separate from `aster-photo-archive`).
- Start readwrite transactions against the same canonical state store from both connections, synchronized at a deterministic test barrier.
- Prove that overlapping readwrite transactions whose scopes include the same canonical object store are serialized, so the second transaction cannot read/commit against the same old revision after the first transaction commits.
- Verify a stale expected revision produces a typed conflict and leaves the canonical record unchanged.
- Verify transaction abort/error, blocked upgrade, versionchange, connection close, quota, and unavailable-IDB paths fail safely.
- Prove that no transaction is kept alive across an `await`, timer, or unrelated asynchronous task.
- Test legacy bootstrap from a valid localStorage payload and preserve malformed legacy bytes for recovery.

### Unit / contract tests

- two queued same-tab mutations preserve order and do not roll back each other's state;
- revision N candidate commits as N+1 exactly once;
- two candidates from N cannot both commit;
- stale candidate and canonical candidate remain separately recoverable;
- IDB transaction `complete` is the only success boundary;
- mirror write failure after canonical commit does not trigger an unsafe rollback;
- blocked/unavailable IDB fails closed and preserves the attempted payload;
- restore and clear-data use the same revision/transaction semantics.

### Real browser test

Use two Playwright pages sharing the same browser context and origin, each with its own database connection. Add a test-only synchronization seam around transaction creation/request scheduling (not a production timing delay) so the test proves:

1. both tabs load the same exact revision N;
2. both submit distinct candidates based on N;
3. the transactions contend on the same object store;
4. exactly one candidate commits as N+1;
5. the other receives a conflict and cannot overwrite the winner;
6. the losing candidate remains exportable/recoverable;
7. the same guarantee holds with Web Locks enabled and disabled.

Run the full Node quality suite and Chromium browser suite against the exact final commit. Do not describe Chromium as iPhone Safari or physical-device verification.

## 6. Coordination and scope boundaries

- AI① owns the local persistence and revision/transaction design.
- AI② must review any future server snapshot/schema interaction; this proposal does not enable sync or change Supabase.
- AI③ must review learning mutation call sites and preserve existing rollback/evidence semantics.
- AI⑤ must approve the shared app-shell migration sequence, test integration, and stacked-PR order before implementation.
- No local data migration or deletion is authorized by this proposal.
- No changes to the photo archive database.
- No UI redesign.
- PR #129 task↔record work and PR #173 practice-event backup integration remain dependencies to reconcile against the same persisted-state envelope.
- No implementation is authorized by this proposal alone.

## 7. Decision gate

Before implementation, AI①, AI②, AI③, and AI⑤ should agree on:

1. canonical IndexedDB database/store/record identity and schema version;
2. legacy localStorage bootstrap, mirror, and recovery semantics;
3. async mutation API, same-tab serialization, and rollback/publication strategy;
4. conflict representation and user-controlled recovery flow;
5. test-only synchronization seam and browser/IDB test matrix;
6. exact stacked-PR sequence and owner for the shared `index.html` change.

## 8. References

- MDN, Web Locks API (availability and secure-context requirement): https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API
- W3C, Web Locks API specification: https://www.w3.org/TR/web-locks/
- MDN, Using IndexedDB (transaction lifecycle and shutdown caveats): https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
