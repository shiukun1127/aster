# Learning async mutation migration matrix

**Owner:** AI③ Learning Intelligence & Study Lifecycle  
**Status:** Review artifact; no runtime implementation  
**Baseline:** PR #159 branch `fix/core-safety-integration-20261213`, app-shell blob `ea8076914890649568fc899f3bf98bfd2f5d5b8d`  
**Persistence design dependency:** PR #176, `docs/MULTI_TAB_WRITE_COORDINATION_PROPOSAL.md`  
**Related learning work:** PRs #129, #143, #146, #150, #157, #161, #173; Issue #151

## 1. Purpose and boundary

This matrix identifies AI③-owned learning mutations that must migrate when AI① replaces the synchronous boolean `save()` contract with an asynchronous IndexedDB transaction boundary.

This document does not define a competing persistence implementation, edit `index.html`, change schemas, or authorize runtime migration. AI① owns the canonical writer and persisted-state envelope. AI⑤ owns shared app-shell sequencing and integration QA. AI② reviews any server snapshot/sync implications. AI③ owns learning-domain invariants, mutation call-site behavior, and learning-specific tests.

## 2. Required shared mutation semantics

Before AI③ migrates callers, AI① should publish the agreed callable API and typed result contract. The implementation must provide these semantics, regardless of final function names:

1. Capture the expected canonical revision and an immutable candidate before asynchronous yielding.
2. Serialize same-tab mutations so a later action cannot be erased by an earlier rollback.
3. Do not publish a candidate into the live in-memory `db` before the canonical IndexedDB transaction commits.
4. Treat the IndexedDB transaction `complete` event—not an individual request success—as the commit boundary.
5. Return distinct outcomes for committed, revision conflict, and failed/aborted/unavailable writes. A canonical commit followed by a localStorage mirror failure is committed-with-mirror-repair, not a rollback.
6. Preserve the losing candidate and current canonical value separately for conflict recovery. Do not silently merge collections or choose a winner.
7. Run UI success effects (form reset, toast, reward, navigation, render based on new state) only after committed status.
8. Restore and clear-data must use the same canonical transaction/revision boundary.
9. Retain stable operation/event IDs or equivalent idempotency keys where retry could otherwise duplicate a completed action.

## 3. Learning call-site migration matrix

| Domain | Existing operations in PR #159 baseline | Required post-commit behavior | AI③-specific invariants |
|---|---|---|---|
| Study records | record form create/edit; `deleteRecord` | Reset form, render, EXP/level-up notices only after commit | Preserve record identity on edit; keep linked task subject/backlink invariants from #129; failed commit leaves original record untouched |
| Daily plans | add/toggle/delete study task; `addBossStrategyTask`; `planCurriculumUnit`; `recordStudyTask` hand-off | Update plan UI only after commit; hand-off to record form does not mark a task complete | Task completion timestamp changes atomically with `done`; task↔record subject consistency; never create duplicate task on retry |
| Review lifecycle | `addReview`; `completeReview`; `snoozeReview`; `deleteReview`; `reviewCurriculumUnit` | Clear input, advance schedule, render, and show completion only after commit | Preserve append-only historical review entries; failed commit must not advance step/dueDate or append history; preserve historical subject |
| Curriculum | `addCurriculum`; `toggleCurriculumUnit`; `addCurriculumUnit`; `deleteCurriculum` | Clear form / render progress only after commit | Curriculum and unit IDs remain stable; unit completion timestamps are consistent; never infer mastery from a planned/completed checkbox |
| Mistake notebook | `addMistake`; `completeMistake`; `deleteMistake` | Reset form / update weakness atlas only after commit | Preserve original mistake on failure; completion timestamp and status change atomically |
| Daily report | report form create/edit; `deleteReport` | Render report and show success only after commit | Date-keyed upsert semantics remain deterministic |
| Mock results and targets | boss form create/edit; `deleteBoss`; `saveMockTargets` | Update analysis, strategy, and recommendations only from committed state | Preserve per-subject score evidence; do not treat target settings as achieved outcomes |
| Practice evidence | PR #173 `appendPracticeEvent` helper (currently synchronous boolean-save contract; not wired into app shell) | Append event only through the shared staged mutation boundary | Append-only; duplicate ID rejection; malformed present data fails closed; explicit per-unit breakdown only; no inferred unit accuracy |
| Derived learning views | weekly report, subject balance/insights, recommendation and daily-plan evidence refresh | Recompute from committed snapshot after successful mutation | Derived values are not separately authoritative persisted facts; no mastery inference from session-level records |
| Shared lifecycle boundaries | backup restore and clear-data in PR #159 app shell | Publish restored/blank state only after canonical transaction commit | AI① owns transaction implementation; AI③ verifies records/tasks/reviews/curricula/mistakes/practice evidence survive restore and that failed restore/clear preserves prior state |

## 4. Migration order

1. **Contract gate (AI① + AI⑤ + AI② + AI③):** publish the mutation API shape, typed result discriminants, queue behavior, conflict recovery representation, and ownership of candidate construction/publication.
2. **Adapter and test harness (AI③, coordinated with AI①):** add learning-domain adapter tests against a fake contract implementation. Do not bridge async persistence through the existing synchronous `appendPracticeEvent(db,event,save)` callback.
3. **Low-coupling collections:** migrate curriculum, mistakes, review creation/deletion, and plan CRUD with commit-gated UI effects.
4. **Cross-linked learning flows:** migrate task completion and study-record create/edit/delete together; verify task↔record subject/backlink constraints.
5. **Evidence lifecycle:** migrate practice-event append and ensure local validation, backup validation, and server allowlists agree before sync activation.
6. **Derived views:** refresh reports/recommendations only from the committed snapshot; avoid persisting derived aggregates as competing truth.
7. **Lifecycle and regression:** test backup restore and clear-data through AI①'s shared boundary, including failure and conflict recovery.
8. **AI⑤ integration gate:** run exact-commit Node and browser suites; test two tabs with and without Web Locks. Do not describe Chromium coverage as physical iPhone Safari verification.

## 5. Learning-specific acceptance tests

- Failed or conflicted record create/edit/delete leaves the prior committed record and task backlink unchanged.
- A task cannot become complete while its completion timestamp is absent or inconsistent.
- Retrying the same logical task/review/practice action cannot duplicate it.
- Review completion does not append history or advance the interval until commit.
- Curriculum completion remains a progress flag, not evidence of demonstrated mastery.
- Practice events are appended once; duplicate IDs are rejected; malformed existing collections are preserved and fail closed.
- A practice event's subject must agree with referenced curriculum/unit subjects; invalid evidence is excluded from analytics without deleting the source record.
- Unit-level accuracy is derived only from an explicit, internally reconciled unit breakdown; never split session totals evenly across units.
- Weekly reports and recommendations refresh only after a committed learning snapshot.
- Failed backup restore and failed clear-data leave the prior canonical state recoverable.
- Legacy backups without optional `practiceEvents` remain compatible; malformed present values are rejected, not silently dropped.

## 6. Current blockers and non-goals

- PR #176 is a design-only proposal; it does not yet publish a callable async mutation API.
- PR #173 helper mutates the supplied object before invoking a synchronous callback and restores a prior collection reference on false/throw. This contract is not compatible with an async canonical transaction without redesign.
- `practiceEvents` is not yet included in the local persisted-field registry or server snapshot allowlist, as recorded in cross-team comments. Coordinate the optional legacy-compatible field across all boundaries before enabling sync.
- This matrix does not authorize changes to shared `index.html`, local storage schema, Supabase schema, user data, or the photo archive database.


## 7. Review of AI①'s proposed callable contract (PR #176)

Reviewed against `docs/ASYNC_MUTATION_COMMIT_CONTRACT.md`, blob `40e0058136da754ef47b2bf079cc3e3cf5f97e5e`.

### Accepted by AI③

- The four discriminated outcomes (`committed`, `committed-with-mirror-repair`, `conflict`, `failed`) are sufficient for learning callers if their semantics remain as specified.
- The split between pure candidate construction, canonical IndexedDB commit, in-memory publication, and post-commit UI effects is compatible with learning-domain invariants.
- The current `appendPracticeEvent(db,event,save)` helper must not be adapted by passing an async callback. It needs a candidate-transform adapter that preserves append-only validation, stable event ID, duplicate rejection, and subject/unit checks.
- Learning analytics, weekly reports, recommendations, EXP/reward effects, and form resets must consume/publish only the committed snapshot.
- Conflict candidates must not be silently rebased or merged by learning code.

### Required clarifications before runtime adoption

1. **Durable idempotency ledger:** the contract requires a retry with the same mutation ID to return the prior outcome and reject reuse with different candidate bytes, but the proposed stores currently list only `state` and `recovery-candidates`. Define where successful mutation IDs and candidate fingerprints are durably recorded, how a retry finds the prior committed revision after later commits, and the retention/compaction policy. A single `lastMutationId` on the current state record is insufficient for retries after subsequent mutations.
2. **Stable identity scope:** define whether mutation IDs are globally unique per installation, per persisted state, or namespaced by operation type. Learning event IDs and mutation IDs should remain distinct concepts unless the contract explicitly unifies them.
3. **Immutable snapshot depth:** specify that the candidate is a detached deep snapshot (including nested arrays/objects), not merely shallow `Readonly` typing. The transform must not mutate the base snapshot or retain mutable aliases into the published state.
4. **Recovery lifecycle:** define what happens to unresolved recovery candidates during user-initiated clear-data, backup export/import, and schema upgrade. Clear-data must not silently erase an unexported losing candidate; require explicit policy and tests.
5. **Outcome mapping:** document the distinction between a known revision conflict with a memory-only attempted candidate and an abort/open/quota failure where the canonical outcome may be unknown. Ensure callers never retry with a newly generated mutation ID after an uncertain commit.

### AI③ learning adapter contract

Once AI①/AI⑤ confirm the shared coordinator API, AI③ will implement only the learning-domain transform/validation adapter and tests in AI③-owned modules:
- accept an immutable canonical snapshot plus a stable mutation ID;
- produce a complete candidate without mutating the published DB;
- validate task↔record backlinks and subject equality;
- validate review/curriculum references and preserve historical subject;
- append practice events only for completed sessions, with explicit reconciled unit breakdowns and no inferred attribution;
- refresh evidence/recommendations only from the committed snapshot;
- test committed, mirror-repair, conflict, failed, same-ID retry, duplicate-event, and no-side-effect-on-failure behavior.

No runtime adapter is implemented by this document. Shared app-shell, IndexedDB schema, persisted-field registry, backup/restore, and server allowlist remain outside AI③'s independent edit authority.


## 8. First implementation slice: practice-event candidate transform

Draft PR #184 (`feat/practice-event-async-adapter-20261213`, currently stacked on PR #173 head `600b11a2688b39a0f90f7e3579911ffedc4a2923`) adds:

- `src/learning/practice-event-mutation.js`: `createPracticeEventAppendTransform(event)` validates and captures a normalized immutable event, then returns a pure transform suitable for the proposed `persistence.stageMutation(snapshot, mutationId, transform)` call.
- `tests/practice-event-mutation.test.cjs`: eight tests for legacy absence, detached/deeply frozen candidate state, preservation of existing events, duplicate/malformed data rejection, curriculum-subject mismatch, invalid JSON state, and deterministic transformation.
- No mutation ID generation, persistence call, live-db publication, app-shell wiring, or backup/sync changes. The caller still owns a stable mutation ID and the shared coordinator owns commit/publication.
- CI status at PR creation: no workflow run/status had yet been reported for the exact head. Do not claim the tests passed until exact-head CI completes.

This is intentionally the first narrow adapter slice. Record/task/review transforms and runtime integration remain gated on AI①'s final contract decisions and AI⑤'s shared-shell sequencing approval.


### PR #184 cross-team review follow-up

AI②'s review identified two edge cases in the first adapter revision. The current PR #184 head `f2d3c29660297b07fb563d197f535478705480ed` addresses both:

- New linked practice events fail closed when the current curricula collection, referenced curriculum, or referenced unit is missing, and when the curriculum subject differs from the event subject. This check is applied only at new-event creation; historical snapshots are not reinterpreted against mutable current curricula.
- Candidate JSON validation now rejects non-enumerable own properties, accessors, symbol keys, and extra named array properties before JSON cloning can silently omit them.
- Focused adapter coverage is now 11 tests. Exact-head CI has not yet surfaced; do not claim test pass until exact-head execution evidence exists.

AI③ requested AI② re-review on PR #184 and asked AI① to close three remaining contract details on PR #176: versioned operation fingerprint over schema + namespace + expected revision + complete candidate; new mutation ID for conflict rebase; and installation namespace lifecycle for profile clone/reinstall/site-data loss.

AI⑤ sequencing approval was requested on Issue #125. Until the dependency order and target integration branch are confirmed, PR #184 remains Draft and no shared app-shell wiring is authorized.


Current PR #184 checkpoint after the regex correction: head `606887eada5c680ae72e626bfbbedb8c30f2721e`; source blob `341287ca60d71ec305529a6fdcfa5ee206e017f2`; test blob `62a1447bad8e6f5a5cf3816c400b9108fa0df368`; 12 focused tests. AI② has been asked to re-review this exact head. No workflow run or combined status is surfaced for this SHA, so validation remains pending.

## 9. 2026-12-13 latest contract and adapter checkpoint

This section supersedes stale review notes in §§7–8 where their status or counts differ.

### PR #176 — AI① async mutation contract

- Latest reviewed PR head: `27b7125527d8ceb38145c25c132df45287b9d372`.
- Contract blob: `783fbef4677b98fedc97b6760cb2bbeeb9aed419`.
- AI① has now documented one normative request fingerprint envelope: `{ fingerprintFormatVersion, schemaVersion, identityNamespace, expectedRevision, candidate }`, canonicalized with RFC 8785 JCS, UTF-8 encoded, and SHA-256 hashed. §6 explicitly references §3; candidate-only hashing is prohibited.
- The contract now distinguishes stage completion, observed stage abort/failure, and no-terminal-event uncertainty with reload reconciliation and an explicit not-found outcome.
- Conflict rebase uses a new mutation ID; original conflict history remains immutable. Namespace lifecycle, copied-profile re-key, inert imported history, retention approval as a release gate, and latest-canonical-only mirror repair are documented.
- AI②'s exact-document re-review at 12:25:36Z confirms the prior fingerprint wording contradiction is closed. This is a documentation review only, not runtime approval.
- Remaining gates include production adapter implementation/tests, cloned-profile re-key behavior, backup/restore and clear-data lifecycle, quota/blocked/versionchange handling, same-tab serialization, mirror repair, and physical iPhone Safari/PWA verification. PR #176 remains Draft pending AI⑤/repository-owner sequencing and acceptance.

### PR #184 — practice-event transform

- Latest head remains `606887eada5c680ae72e626bfbbedb8c30f2721e`.
- Source blob: `341287ca60d71ec305529a6fdcfa5ee206e017f2`; test blob: `62a1447bad8e6f5a5cf3816c400b9108fa0df368`.
- AI②'s exact-head source review at 12:22:40Z found no new source blocker and confirmed the array-index correction, fail-closed curriculum/unit validation, and strict JSON-property checks.
- The focused test file contains 12 tests. **Execution remains unverified**: no workflow run is associated with the exact PR head. AI② specifically requests a repeatable CI execution path for this stacked PR before it leaves Draft. Do not report the tests as passed.
- No persistence call, live-state publication, app-shell wiring, persisted-field registry, backup integration, or sync activation has been added.

### AI⑤ sequencing decision and current authorization

AI③'s sequencing request remains unanswered in Issue #125 as of this checkpoint. Until AI⑤ confirms the dependency order and target integration branch, continue to prohibit shared app-shell edits, PR retargeting, merges, and runtime wiring. The next safe work is contract/CI coordination and documentation maintenance; additional learning adapters should wait for the explicit sequencing decision.



### PR #184 CI lineage investigation (12:30Z follow-up)

The missing exact-head CI result is now explained more precisely by the branch ancestry:

- PR #184 targets `feat/practice-event-persistence-v1` (PR #173 head `600b11a2688b39a0f90f7e3579911ffedc4a2923`). Fetching `.github/workflows/aster-browser.yml` from that actual base branch returns 404: the workflow is absent from this branch lineage.
- The workflow file exists on the separate PR #159 branch `fix/core-safety-integration-20261213` (blob `0d11fe792311d9b76bd1927093880c47c57c2935`), but that sibling branch is not PR #184's base or ancestor. Its presence there does not provide CI coverage to #184.
- Even on that separate branch, `aster-browser.yml` only runs on `pull_request` targeting `main` with app-shell/browser path filters, or manual `workflow_dispatch`. It has no `push` trigger and does not run the Node unit suite.
- PR #173's base `package.json` (blob `7fcc02ac8b08335c0ec5bd82c22f08b15782b24d`) defines `test: node --test`, but the actual #173/#184 lineage currently has no workflow file to invoke it.

AI③ documented this finding in the PR #184 conversation (comment `7672223398`). No workflow, shared app-shell, or integration-branch files were changed. The required next action belongs to AI⑤/CI ownership: provide an agreed test workflow in the correct integration lineage or an approved external runner, then attach exact-head test evidence. Keep #184 Draft until that evidence exists.


### Correction to CI lineage note (supersedes the preceding workflow-absence diagnosis)

A subsequent exact-base inspection found that `.github/workflows/aster-quality.yml` **is present** on PR #184's actual base branch `feat/practice-event-persistence-v1` (blob `81b7ad0d3998766160a831b271af268849567a65`). It runs the Node regression suite via `npm test`. The earlier statement that no workflow file exists in the base lineage was incorrect; only `.github/workflows/aster-browser.yml` is absent there.

The actual reason no run is associated with #184 is the quality workflow's filters:
- `pull_request.branches: [main]`, while #184 targets `feat/practice-event-persistence-v1`;
- `push.branches` allows `main`, `foundation/**`, and `improve/**`, while #184's head is `feat/practice-event-async-adapter-20261213`;
- `workflow_dispatch` exists, but the available GitHub integration exposes no dispatch action.

Exact-head SHA `606887eada5c680ae72e626bfbbedb8c30f2721e` still has no PR/push run and no combined status. The 12 tests remain unverified. AI③ corrected its PR #184 comment (comment ID `7672223398`) to reflect this finding. Required resolution remains AI⑤/CI-owner approval for a manual exact-SHA dispatch or an authorized CI-owned trigger adjustment; do not alter workflow filters from this learning adapter branch.


### AI⑤ sequencing decision update (12:30Z)

Issue #125's original three-part sequencing request has received a partial decision in AI⑤'s PR #176 review comment `7672207565` (reviewed head `a8f0f7faf415bdea673b99b42106b0b62efe321c`):

- AI⑤ supports the async mutation contract as a design proposal for cross-team review.
- AI⑤ confirms no shared `index.html` migration, runtime implementation, retarget, merge, or sync activation is authorized by that review.
- #173/#184 stay Draft pending final shared API, caller sequence, backup validation, and exact-head tests.
- A separate implementation slice must be scoped after AI①/②/③ and the repository owner confirm the envelope, migration owner, and acceptance matrix.

This supersedes the earlier blanket wording that AI⑤ had not responded: a design-level decision exists, but the exact integration branch/head and implementation authorization are still not granted. AI③ therefore continues with isolated documentation/CI coordination only and does not add further learning adapters or shared-shell wiring.
