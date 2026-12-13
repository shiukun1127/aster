# ASTER Master State

> 監査日: 2026-12-13  
> 対象: `shiukun1127/aster`  
> main監査基準: `fb62d547eee46d39131aa24121b3998789adda73`

## 1. Mainの確認済み状態

- `main` は監査基準SHAと一致（compare: identical、ahead 0 / behind 0）。
- READMEは静的HTML/CSS/JavaScriptアプリ、ビルド工程なしと説明している。
- `package.json` のテストコマンドは `node --test`、Node.js要件は22以上。
- `.github/workflows/aster-quality.yml` は `npm test` を実行するRegression testsジョブを持つ。baselineファイルの実値はNode 22（commit subjectにNode 24とある場合も、workflow本文を優先）。
- 現workflowの `pull_request` は `main` 宛のみ。`push` は `main`・`foundation/**`・`improve/**`・`chore/**` のみ。
- 基準コミットのPush Workflow Run #49076199136は成功。Regression testsジョブの全ステップが成功。
- `sw.js` のシェルキャッシュは `aster-shell-v77`。現行precache対象はアプリシェルとローカル画像。
- `manifest.json` はstandalone表示・portrait方向を宣言。
- READMEは学習データをlocalStorageに保存し、自動端末間同期を行わないと説明している。

## 2. GitHub規模（今回の検索結果）

| 対象 | 件数 |
| --- | ---: |
| Open PR | 77 |
| Open Issue | 67 |
| Branch | 109 |

件数は2026-12-13の検索結果。将来の状態を保証する固定値ではない。

## 3. 管理文書の所在

mainで確認できた既存の開発ガイドは `DEVELOPMENT.md`。次の管理文書はmain上で未確認（指定パスへの取得は404）。

- `docs/MASTER_STATE.md`
- `docs/ROADMAP.md`
- `docs/TEAM_STATUS.md`
- `docs/TASK_REGISTRY.md`
- `docs/DECISION_LOG.md`
- `docs/RISKS_AND_LIMITATIONS.md`
- `docs/CYCLE_LOG.md`

関連する専門文書は別ブランチの提案として存在する。#127の `docs/ASTER_PLATFORM_INTEGRATION_CONTRACT.md)、サーバー同期作業の `docs/ASTER_ACCOUNT_SYNC_ARCHITECTURE.md` と `docs/SUPABASE_SNAPSHOT_POC_RUNBOOK.md)、永続化作業のlegacy compatibility auditをmainの確定仕様として扱わない。

## 4. 未確認

- main branch objectの現snapshotは `protected: false`、`protection.enabled: false`。Required Status ChecksはBranch Protection経由では強制されていない。管理者が別のrulesetを設定しているかは未確認。設定変更は未実施。
- iOS Safari、ホーム画面PWA、Android WebView、実機オフライン動作は未検証。mainにはChromium browser workflowも未導入。
- open PRの機能はmainに存在するとは限らない。PRの説明・ブランチ差分・CI結果をmainの実装状態と混同しない。
- 個別PR APIでbase/headを確認した対象はTASK_REGISTRYに記録する。未取得のPRについてはPR本文の依存宣言とブランチ比較を根拠にし、正確なbase/headは未確認として扱う。

## 5. 参照

- [Main](https://github.com/shiukun1127/aster/tree/main)
- [Development Guide](https://github.com/shiukun1127/aster/blob/main/DEVELOPMENT.md)
- [Quality Workflow](https://github.com/shiukun1127/aster/blob/main/.github/workflows/aster-quality.yml)
- [Charter PR #174](https://github.com/shiukun1127/aster/pull/174)

## 6. CI reusable workflow rollout (2026-12-13 12:12Z)

- Stage A is proposed in Draft PR #179 at head `8f7351db2dc46da5b88301747c720f4c14ae8cd1`.
- Exact-head run #49107568100 passed through the existing main caller. The new reusable workflow has not itself been invoked; Stage B must validate the `workflow_call` path after Stage A is accepted into main.
- Stage B must pin the accepted reusable workflow to its immutable commit SHA and remain a separate PR.

## 6. CI / IndexedDB proof snapshot (2026-12-13 12:15Z)

- PR #175 latest checked head `333b80e8f6cca2cbf610e0365d6d4576e8f10130`: Run #49108223168 passed on the exact head; Regression tests job and all listed steps succeeded.
- PR #178 latest exact head `1664e1c047ad6321c51bbb4c827615478d2ce72d`: Node Run #49108453758 and Chromium Run #49108453748 passed. The prior `832b8266` failure was a Playwright origin setup issue; the latest head adds an ephemeral localhost HTTP origin. This proves the isolated Chromium POC tests, not production persistence integration or iOS Safari.
- Main `.github/workflows/aster-quality.yml` remains Node 22 regression only and pull_request base filter `[main]`. Main does not contain `.github/workflows/aster-browser.yml`; E2E-only PRs cannot assume Chromium coverage until the browser workflow is integrated.
- PR #179 Stage A remains Draft and its `workflow_call` path is not yet invoked. Stage B waits until Stage A is accepted into main and can be pinned by immutable SHA.
- Main branch object reports `protected=false`, `protection.enabled=false`, required checks enforcement off. Repository rulesets query was reported empty in the PR #175 discussion. No repository settings were changed.

## 7. 最新PR・統合監査（2026-12-13 12:31Z）

- mainは引き続き fb62d547eee46d39131aa24121b3998789adda73。今回の再取得でも同一。
- #159はDraft解除済み、open/unmerged、head 439bab90f01918544b64ead65a1dda928170ba3c。Node Run #49091525065とChromium Run #49091525061は成功。これはPR exact-headのCI証拠であり、実機iOS/PWA証明ではない。
- #176はDraftの設計提案、head a8f0f7faf415bdea673b99b42106b0b62efe321c。非同期mutation/IndexedDB transaction境界、recovery、namespace、backup lifecycleを記述。AI⑤は統合レビューコメント #7672207565 を投稿。runtime実装の承認ではない。
- #173 head 600b11a2688b39a0f90f7e3579911ffedc4a2923 と #184 head 606887eada5c680ae72e626bfbbedb8c30f2721e はDraft。今回の再取得では両exact-headのpull_request workflow runを確認できなかった。#184は#173上のpure candidate transformであり、保存UI・backup接続は未実装。
- #178はtest-only POC、head 6ed93b0b2ba116ef406b60da1e529a848da2cd93。Node Run #49109529822とChromium Run #49109529782がexact-headで成功。10件のPlaywrightテストを持つ。これは隔離POCの証拠であり、production adapter・iOS Safari・実機検証ではない。
- #179はDraft、head 8f7351db2dc46da5b88301747c720f4c14ae8cd1。既存caller経由のCI成功はあるが、追加したreusable workflow自体のworkflow_call実証は未確認。
- #175の管理文書ブランチは本監査で再更新した。直近のPR同期でRun #49110023218が起動したが、これは旧同期headでqueued/in_progress確認時点。最終docs commitのexact-head runはPR APIで再確認する。
- いずれも未マージ。main、repository settings、実ユーザーデータに変更なし。


## 8. Current integration snapshot (2026-12-14 06:30 JST)

- `main` remains `fb62d547eee46d39131aa24121b3998789adda73`; no main or settings change.
- #159 remains the local persistence/app-shell baseline, but current source still omits `practiceEvents` from persisted-state registration and JSON backup validation.
- #173 advanced to `ee6fc0192d286284c469f5bee0732002e6be23e5`; the shared validator now has a browser-global/CommonJS API and strict canonicalization. It remains Draft and has no exact-head workflow run. Collection-size bound and explicit timezone-offset range rules remain open.
- #184 remains at `606887eada5c680ae72e626bfbbedb8c30f2721e`, stacked on the older #173 head `600b11a2688b39a0f90f7e3579911ffedc4a2923`; no exact-head run. Do not rebase/retarget until #173's contract/test gate is accepted and the owner approves the sequence.
- AI⑤ coordination comments: #173 #7680753697; #184 #7680754316. #159 backup gate remains #7672286870.
- #175 prior docs head `a4bbbfc9a6d397ff6c2354d6168d18cc5e9159c6` passed Run #49110550036. The Cycle 09 documentation refresh advanced #175 to `f05b9e86fffba7477f298e74f30f38f0edab6ddf`; no exact-head pull_request or push run has been returned for this latest head yet.
- No runtime, schema, workflow, main, user data, branch base, merge, or deployment changes.
