# ASTER Integration Roadmap

> 2026-12-13監査時点。統合順序の提案であり、マージ承認ではない。

## Wave 0 — 統合ルールと状態の固定

1. [共通開発憲章PR #174](https://github.com/shiukun1127/aster/pull/174) をレビューする。
2. [プラットフォーム統合契約PR #127](https://github.com/shiukun1127/aster/pull/127) を現行main `fb62d547` に対して再監査する。PR本文の旧baseline `206652d9` を現行事実として使わない。
3. Master State・Task Registry・Decision Logを更新し、すべての検証結果に対象SHAを付ける。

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
