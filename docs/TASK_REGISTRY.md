# ASTER Task Registry

> 2026-12-13時点。PRのbase/headはGitHub RESTの個別PR情報で確認。ahead/behindは今回のmain `fb62d547eee46d39131aa24121b3998789adda73` とhead branchのcompare結果。stacked PRは親baseとの比較値とmainとの比較値を混同しない。

| PR / Issue | 領域 | 現在のbase → head | 依存・統合条件 |
| --- | --- | --- | --- |
| #68 | Stacked PR CI | `main` → `foundation/stacked-pr-ci-v1` / `53114cb6` | main比較1 ahead / 35 behind、merge-base `d18db7de`。workflowのpull_request baseを全branchへ広げる提案。古いため現mainへ再積層してから評価。 |
| #174 | Charter | `main` → `docs/common-development-charter-v1-20261213` / `ac033d44` | Draft。1 commit ahead / 0 behind。Run #49105608580 success。文書レビュー待ち。 |
| #175 | Integration control docs | `main` → `docs/integration-control-center-cycle-01` / current PR head (resolve via PR API) | Draft。7 docs only。Previous head `a4bbbfc9` passed Run #49110550036; newer documentation updates have no exact-head pull_request/push run returned yet. No merge. |
| #127 / #125 | Platform integration contract | `main` → `integration/platform-contract-20261213` / `6d3bf4eb` | Draft。merge-baseは旧SHA `206652d9`、main比較8 ahead / 2 behind。契約文書のbaselineを更新し、現mainとの差分を再監査。 |
| #13 | PWA / quality gates | `main` → `foundation/quality-gates-and-sw-safety` / `4977f3b0` | main比較41 ahead / 41 behind、merge-base `8062d8c6`。mergeable=false。#148・mainのworkflow/testと重複・差分を精査し、直接統合しない。 |
| #148 / #114 | Chromium journeys | `main` → `test/browser-smoke-journeys-20261213` / `3debf5ab` | main比較8 ahead / 2 behind、merge-base `206652d9`。Playwright workflowとjourneysを持つ。exact-head CI結果を確認してmain向けに再積層。 |
| #159 / #91 / #128 | Local persistence | `main` → `fix/core-safety-integration-20261213` / `439bab90` | Draft解除済み・open。main比較90 ahead / 0 behind。Exact-head Node Run #49091525065 + Chromium Run #49091525061 success。Source audit confirms `practiceEvents` is absent from `PERSISTED_STATE_FIELDS` and `validateBackup`; AI⑤ comment #7672286870 records the required legacy-compatible event/backup integration gate. tutorial/offline/SW/WebKit/iOS/Android/実機は未確認。 |
| #129 / #111 | Task-record lifecycle | `main` → `feat/study-task-record-link-v1` / `4f0cf87e` | Draft。#159より古いmain base。#159を新しい保存基盤として再積層し、task-record relation validation、rollback、delegated action安全性をcombined test。 |
| #160 | Server concurrency | `fix/supabase-runbook-test-count-20261213` → `test/snapshot-concurrency-20261213` / `8dfd9108` | #168の親。独立session競合検証。親PRの現状とexact-head CIを確認してから後段へ。 |
| #168 / #154 | Server snapshot schema | `test/snapshot-concurrency-20261213` → `test/server-snapshot-schema-rebased-20261213` / `8b6bdddfe7` | #160に積層。Run #49077600801 successの報告あり。local/server契約、legacy fixtures、RLS/競合をレビュー。 |
| #170 / #155 | Snapshot retention/recovery | `test/server-snapshot-schema-rebased-20261213` → `feat/snapshot-retention-recovery-20261213` / `565b5095` | Draft。#168に積層。30日payload/5 revision/90日historyはPOC案。privacy・product・operations承認前に本番方針へしない。 |
| #146 / #115 | Unit/subject evidence | `feat/study-review-curriculum-links-v1` → `feat/evidence-based-unit-mastery-v1` / `883fdc6a` | Draft。#143に積層。review/record/mock evidenceを分離。#157とのcombined validation。 |
| #150 / #84 | Weekly report | `feat/evidence-based-unit-mastery-v1` → `feat/weekly-review-history-report-v1` / `68255d5f` | Draft。#146を親に持つ。history eventベースの週次集計。#157/#173を含むcombined regressionが必要。 |
| #157 / #151 | Practice outcome evidence | `feat/weekly-review-history-report-v1` → `feat/practice-outcome-evidence-v1` / `f75aaf83` | Draft。#150の後段。multi-unitの明示的breakdownなしに単元正答率を推定しない。 |
| #173 / #151 | Practice-event persistence | `feat/practice-outcome-evidence-v1` / `f75aaf83` → `feat/practice-event-persistence-v1` / `ee6fc019` | Draft。#157に積層。Shared validator now has browser global + CommonJS bridge and strict identity/key/subject/numeric checks. Still helper-only and not connected to #159 backup. AI① flagged unbounded top-level collection + timezone-offset range semantics; no exact-head PR/push run. AI⑤ comment #7680753697. |
| #161 / #118 | Evidence-based recommendations | `feat/practice-event-persistence-v1` → `feat/practice-based-daily-recommendations-v1` / `1ca289f8` | Draft。#173の後段。既存#74 planner adapter。practice evidenceとdue-review候補を利用し、独立plannerを作らない。 |
| #172 / #34 | Companion portrait resolver | `main` → `creative/character-art-resolver-unification-20261213` / `dc7b8e1a` | Draft。main比較3 ahead / 0 behind。変更ファイルは`index.html`。#159と同時統合せず、app-shell ownership合意後にrebase/差分確認。 |

| #178 / #169 | IndexedDB cross-page transaction POC | `main` → `test/indexeddb-state-transaction-poc-20261213` / `6ed93b0b` | Draft、2 files。Exact-head Node Run #49109529822 and Chromium Run #49109529782 success. 10 Playwright tests cover 12 rounds of competing writes, durable conflicts, operations-ledger replay/id reuse, fingerprint envelope, stage interruption, rebase, namespace re-key, mirror repair, and atomic abort. AI⑤ Issue #169 comment #7672327559: strong evidence for transaction model, not production acceptance. Backup/recovery integration, IDB lifecycle/error paths, Web Locks fallback equivalence, and iOS/PWA remain open. |
| #179 | Reusable quality workflow Stage A | `main` → `ci/reusable-quality-workflow-stage-a-20261213` / `8f7351db` | Draft、1 workflow file。Run #49107568100 success via existing main caller; new reusable workflow itself has not yet been invoked. Stage B waits for Stage A acceptance into main. |
| #184 | Async practice-event candidate adapter | `feat/practice-event-persistence-v1` (#173 base still `600b11a2`) → `feat/practice-event-async-adapter-20261213` / `606887ea` | Draft、2 files。Pure candidate transform + 12 tests; no persistence/UI/backup wiring. Stale stacked base: #173 advanced to `ee6fc019`; no exact-head workflow run. Refresh only after #173 contract/test acceptance and owner/AI⑤ coordination; AI⑤ comment #7680754316. |
| #176 | Async mutation / multi-tab coordination proposal | `fix/core-safety-integration-20261213` (#159 head `439bab90`) → head `a8f0f7fa` | Draft、2 design documents only。Async commit API, IndexedDB transaction boundary, recovery/namespace/backup lifecycle proposal. AI⑤ review #7672207565 posted; AI①/②/③ and owner decision still required. No runtime implementation or accepted shared contract implied. |

## 運用

- PRを閉じる・Issueを完了にする前に受け入れ条件とexact-head証拠を確認する。
- stacked PRは親が確定するまでDraftを維持する。
- 同一ファイルを触るPRは、統合担当が積層順・競合解消担当を決める。
- PR本文のCI報告は、現在のheadで再実行されていない限り歴史的証拠として扱う。
- PR APIの`mergeable`は競合判定の補助情報であり、機能統合の安全性や受け入れ条件の達成を意味しない。
