# Multi-tab write coordination proposal

**Status:** design proposal; no runtime behavior changed  
**Parent baseline:** PR #159, `fix/core-safety-integration-20261213`  
**Baseline commit:** `439bab90f01918544b64ead65a1dda928170ba3c`  
**Issue:** #169  
**Owner:** AI① Core Infrastructure & Data Integrity  
**Coordination required:** AI⑤ before any `index.html` or shared save-contract change

## 1. Problem statement

The current persistence baseline protects against a stale tab after another tab has completed a write. It uses a stored last-known payload, a compare-before-write check, and the `storage` event.

That is useful conflict detection, but localStorage does not expose an atomic compare-and-swap operation. Two independent same-origin contexts can both observe the same prior payload before either commits. A sequential stale-tab test does not prove that overlapping writes are serialized.

The current app-shell `save()` contract is synchronous and returns a boolean. The current PR #159 `index.html` has 44 call sites using that contract. A correct cross-tab lock is asynchronous, so changing only the helper would break callers and rollback timing.

## 2. Options considered

| Option | Strength | Limitation / risk | Current disposition |
|---|---|---|---|
| Web Locks API | Same-origin exclusive lock shared by windows/workers; queued acquisition; lock released when callback completes | Secure-context requirement; all writers must use the same lock; does not merge stale in-memory state | Preferred primary primitive |
| IndexedDB readwrite transaction | Transactions on a shared object store provide serialized write access across connections | Requires database lifecycle/version handling; holding a transaction around a localStorage side effect needs careful abort semantics; cannot atomically commit both IndexedDB and localStorage | Viable fallback only after a focused proof-of-concept |
| localStorage lease / homemade lock key | No schema or DB migration | Lock acquisition/expiry is itself a non-atomic read/write race; tab suspension/crash and clock expiry create unsafe ownership assumptions | Reject as correctness primitive |
| Compare-before-write only | Simple; catches sequential stale writes | Not atomic; overlapping read/compare/write remains possible | Retain as an additional conflict check, not as the lock |

Web Locks is broadly available in current major browsers (MDN Baseline: widely available since March 2022), but only in secure contexts. Feature detection is still required.

## 3. Proposed safety contract

The write path must satisfy all of the following:

1. Every writer for the ASTER dataset uses one stable same-origin lock name, e.g. `aster-data-v1-write`.
2. The current canonical payload is re-read only after lock acquisition.
3. A tab whose expected baseline differs from the canonical payload MUST NOT overwrite it.
4. A conflict preserves the attempted payload and the canonical payload as separate recoverable versions; it must not silently select one or merge arrays by guesswork.
5. The lock covers the entire critical section that checks the baseline and performs the canonical write.
6. A successful save is reported only after `localStorage.setItem` has completed without throwing and the in-memory baseline has been updated.
7. Storage quota/security exceptions preserve the previous canonical value and keep the attempted version available for recovery.
8. Existing offline/local-first behavior and the `aster-data-v1` format remain unchanged in this issue.

### Important integration constraint

The existing call sites mutate `db` before invoking `save()`, then roll back when the save returns false. A Web Locks request is asynchronous. Therefore the migration must audit not only the 44 call sites but also:

- when each attempted JSON snapshot is captured;
- same-tab overlapping UI mutations while a lock request is queued;
- rollback ordering when more than one mutation is pending;
- whether success UI/rewards/rendering happen only after the awaited save succeeds;
- whether every event handler can safely become async.

Do not mechanically replace `save()` with an async function and prepend `await` without proving these invariants. A central mutation queue or an explicit mutation transaction API may be required.

## 4. Fallback policy

### Initial safe fallback

If `navigator.locks` is unavailable (including a non-secure context), do not silently fall back to the old unprotected write. Keep the current canonical payload untouched, preserve the attempted payload for export/recovery, and show an actionable explanation that safe multi-tab saving is unavailable in this context.

This is a fail-closed fallback, not a loss of offline read access.

### IndexedDB fallback evaluation

A dedicated IndexedDB readwrite transaction may serialize cooperating contexts if they transact on the same object store. Before adopting it, prove:

- two independent same-origin connections cannot enter the critical section simultaneously;
- the transaction remains active for the complete synchronous localStorage compare/write section;
- transaction abort/error after the localStorage side effect cannot produce a false failure result or corrupt caller rollback;
- database open/version-change/blocked/close paths fail safely;
- browsers with IndexedDB unavailable or blocked fail closed.

Do not add a new database or schema version as part of the first implementation without a separate compatibility review.

## 5. Required tests

### Unit / contract tests

- lock acquisition and release on success, thrown callback, and rejected callback;
- two queued same-tab save attempts preserve order and correct rollback semantics;
- stale expected payload refuses to write;
- localStorage quota/security exception leaves the canonical payload unchanged;
- lock unavailable uses fail-closed recovery behavior;
- lock callback exception always releases the lock;
- attempted and canonical payloads remain separately recoverable.

### Real browser test

Use two Playwright pages sharing the same browser context and origin. Add a test-only synchronization seam around the critical section (not a production timing delay) so the test can prove:

1. both tabs start from the same exact payload;
2. both attempt an update from that version;
3. the first acquires the lock and pauses at the controlled seam;
4. the second attempts the same lock and remains queued;
5. the first commits and releases;
6. the second re-reads the canonical payload, detects the stale baseline, and refuses to overwrite;
7. the canonical value equals the first committed payload and the second attempted payload remains available for recovery.

Also test the feature-disabled fallback. Keep the seam test-only and ensure it cannot be activated by persisted user data.

### Regression

Run the full Node quality suite and Chromium browser suite against the exact final commit. Do not describe Chromium as iPhone Safari or physical-device verification.

## 6. Scope boundaries

- No Supabase schema or server contract changes.
- No automatic account sync.
- No local data migration or deletion.
- No UI redesign.
- No changes to the photo archive database.
- Any `index.html` / shared save-contract change requires AI⑤ coordination.
- PR #129 task↔record work remains a separate dependency and must be reconciled without losing its immutable rollback fix or hostile-ID protections.

## 7. Decision gate

Before implementation, AI① and AI⑤ should agree on:

1. whether Web Locks + fail-closed fallback is the first safe release, or whether an IndexedDB fallback is required immediately;
2. the async mutation/save contract and same-tab ordering strategy;
3. the test-only synchronization seam;
4. the recovery representation for both competing versions.

No implementation is authorized by this proposal alone.

## 8. References

- MDN, Web Locks API (availability and secure-context requirement): https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API
- W3C, Web Locks API specification: https://www.w3.org/TR/web-locks/
- MDN, Using IndexedDB (transaction lifecycle and shutdown caveats): https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
