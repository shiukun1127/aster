# ASTER Integration Roadmap

> 2026-12-13監査時点。統合順序の提案であり、マージ承認ではない。

## Wave 0 — 統合ルールと状態の固定

### CI共通化の設計・展開ゲート（Cycle 02）

GitHub Actionsの積み上げPR対応は、共通workflowと各base branch上のcaller workflowを分離する方式を第一候補とする。

1. **Stage A — reusable workflowを先行導入**: `.github/workflows/aster-quality-reusable.yml` にNode regressionの共通処理を定義し、`workflow_call` のみで提供する。既存のmain callerはこの段階では変更しない。PRで通常の既存CIを通し、共通workflowファイル自体をmainへ安全に導入する。
2. **Stage B — main callerを切替**: Stage Aがmainに入った後、mainのcallerを `pull_request.branches: ["**"]` で全base branch対象にし、Stage Aで導入した共通workflowをimmutable SHAで呼び出す。 `pull_request_target` は使用しない。権限は `contents: read` を基本とし、secretsは継承しない。
3. **Stage C — active stackへcallerを展開**: 子PRのbase branchにcaller workflowが存在しないとpull_requestイベントの起点が作れないため、各active stackの親から順にcallerを展開する。既存のDB integration jobなどbranch固有の検証は削除せず、共通regressionとは別jobとして保持する。
4. **Stage D — event実証**: main宛PR、`test/**` 宛PR、`feat/**` 宛PR、`fix/**` 宛PRを各1件以上用意し、workflow runのevent、base/head SHA、job一覧を確認する。特に#173系のbaseにcallerを置いた後、子PRで起動することを確認する。
5. **Stage E — required check提案**: stableなjob名とexact-head runが確認できてから管理者にrequired status check案を提示する。2026-12-13時点のmain branch objectは`protected=false` / `protection.enabled=false`。別rulesetの有無は未確認。管理者の承認なしに設定変更しない。

設計上の注意:
- mainのworkflowだけを変更しても、古いstack base branchにworkflowが自動で伝播するわけではない。
- reusable workflowはmainに存在してから呼び出す。caller切替を同一の初回PRに混在させない。
- 共通workflowの参照はimmutable commit SHAでpinし、更新時は明示的にcallerを更新する。
- Node regressionは共通化対象。Supabase/DB jobは必要なstackでのみ実行し、共通化の際に検証を落とさない。
- Chromiumは#148/#159の受け入れと依存関係を確認後、path-filtered caller/reusable workflowとして別段階で統合する。
- concurrencyはPR単位の識別を維持し、異なるPR間のrunを誤ってcancelしない。pushとpull_requestの重複runコストは実測してから調整する。
- `pull_request_target`、secretsの不用意な受け渡し、実ユーザーデータ・本番DBの利用は禁止。


1. [共通開発憲章PR #174](https://github.com/shiukun1127/aster/pull/174) をレビューする。
2. [プラットフォーム統合契約PR #127](https://github.com/shiukun1127/aster/pull/127) を現行main `fb62d547` に対して再監査する。PR本文の旧baseline `206652d9` を現行事実として使わない。
3. Master State・Task Registry・Decision Logを更新し、すべての検証結果に対象SHAを付ける。

## Wave 0 — CI Stage A実装状況（2026-12-13 12:12Z update）

- Stage AはDraft PR #179として作成済み。head `8f7351db2dc46da5b88301747c720f4c14ae8cd1`。reusable workflowは `workflow_call` only、Node 22 regression、`contents: read`。
- Run #49107568100はexact headで成功。ただしこれは既存main callerによるRegression testsであり、新しいreusable workflowの呼び出し実証ではない。
- Stage Bは#179がmainへ受け入れられ、immutable commit SHAが確定するまで開始しない。mergeは本担当では実施しない。
- main branch objectではprotection=false / protection.enabled=falseを確認。required checksは現状強制されていない。管理者への提案・承認が必要で、設定変更は未実施。

### Chromium / IndexedDB proof gate (Cycle 04 update)

- PR #178 is a test-only IndexedDB cross-page POC. Latest exact head `6ed93b0b2ba116ef406b60da1e529a848da2cd93`: Node Run #49109529822 and Chromium Run #49109529782 both passed. The current suite has 10 Playwright tests spanning competing writes, idempotent replay/ID reuse, request fingerprint binding, pending recovery, conflict rebase, namespace re-key, mirror repair, and abort/interruption.
- Earlier invalid-origin harness failures were fixed by adding an ephemeral localhost HTTP origin. The latest exact-head Chromium job completed successfully; this remains isolated POC evidence, not production acceptance.
- Main baseline does not contain `.github/workflows/aster-browser.yml`; PR #178 adds it on its own branch. Do not assume main-targeted E2E-only changes receive Chromium validation until browser workflow integration is accepted.
- Keep browser workflow integration separate from Stage A reusable Node workflow. Stage A (#179) remains Draft; Stage B waits for Stage A acceptance and immutable SHA.
- Main quality workflow content currently specifies Node 22 (despite the latest main commit subject mentioning Node 24 action updates); the file itself is the source of truth for current runtime configuration.

## Wave 1 — ローカルデータ保護の統合基盤

1. PR #159を永続化統合候補として優先レビューする。PR本文では#91と#128の作業を最新mainへ統合したと説明している。
2. PR #159の現headでNode回帰・Chromium結果が成功と報告されているが、チュートリアル、オフライン、SW更新、WebKit/iPhone、Android、実機は未確認。
3. PR #129を#159の保存契約へ再積層し、task-record関係の検証と回帰を追加する。
4. PR #173のpracticeEventsを#159の保存検証・JSON backup/restoreへ接続する設計を合意する。接続完了前に#151を完了扱いしない。

## Wave 2 — サーバーsnapshotの整合性

1. PR #160の独立DBセッション競合検証を親として確認する。
2. PR #168のsnapshot v1検証をレビューする。PR本文に記載されたSupabase/pgTAP/競合CI成功を現headで再確認する。
3. PR #170は#168の後段。30日payload保持、5 revision、90日historyはPOC初期値であり、プロダクト・プライバシー・運用承認前に本番方針へ昇格させない。
4. 本番認証情報・本番DB・実ユーザーデータを使わず、ローカルの合成データで検証する。

## Wave 3 — 学習データと提案の統合

依存宣言に沿った候補順序:

- #143 → #146（unit/subject evidence）
- #150（weekly report）と#146の双方を確認
- #157（practice outcome evidence、#150および#146の後段）
- #173（practice-event persistence、#157の後段）
- #161（practice evidenceとdue-reviewを既存plannerへ接続する提案）

#161は既存の#74 daily-plan engineを再利用するadapterであり、二つ目のplannerを作らない。practice eventが未接続・不足の場合は診断情報を表示し、自由記述から単元正答率を推定しない。全stackを一つの正確なheadでNode + browser検証する。

## Wave 4 — Companion表示とPWA品質

1. #172はportrait resolverの候補。#159と同じ `index.html` に触れるため、永続化統合後に差分を再適用・競合確認する。
2. #148のChromium critical journeysをmain向け品質ゲートに統合する。現mainには同PRのPlaywright設定・E2E workflowは存在しない。
3. #13はブランチがmainと大きくdivergeしている。既存mainのSW/CI実装との差分を再評価し、古いPRをそのままマージしない。

## Wave 5 — 実機リリース判定

- iPhone Safariとホーム画面PWAの新規起動、更新、オフライン、保存/復元、タッチ、キーボード、safe areaを実機で検証する。
- Android WebViewをサポート対象に含める場合は別途検証する。
- 実機証拠とexact-head CIがそろうまでリリース完了としない。
