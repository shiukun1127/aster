# ASTER Decision Log

## 2026-12-13 — D-001: mainを唯一の実装基準とする

- Decision: 現main `fb62d547eee46d39131aa24121b3998789adda73` を今回の監査基準とする。
- Rationale: 旧監査値・古いPR本文を現在のmainと誤認しないため。
- Consequence: branch-only機能はmainに統合されるまで未リリース扱い。

## 2026-12-13 — D-002: Charterと統合契約を分離する

- Decision: 全担当者の権限・安全・Git・報告ルールをCharterに集約し、プラットフォーム機能間の詳細契約は#127の統合契約で扱う。
- Rationale: 共通規則と具体的なnavigation/persistence/PWA/API契約を重複させない。
- Evidence: [Charter PR #174](https://github.com/shiukun1127/aster/pull/174)、[Platform contract PR #127](https://github.com/shiukun1127/aster/pull/127)。

## 2026-12-13 — D-003: PR #159をlocal persistence統合候補として扱う

- Decision: #91と#128を別々に独立マージする前に、#159が統合する成果・追加差分・受け入れ条件を一つの保存基盤としてレビューする。
- Rationale: #159本文が両作業の統合を宣言し、保存rollback・backup・schema validationをまとめている。
- Limitation: #159は最終リリースではない。offline/device/tutorial等は未検証。

## 2026-12-13 — D-004: Server snapshot stackを#160 → #168 → #170として扱う

- Decision: 依存順を維持し、#170を#168より先に統合しない。
- Rationale: #168は#160のindependent-session concurrency workに積層、#170は#168のschemaに積層。
- Limitation: retention valuesはPOC案。privacy/operations approval前に本番方針へ昇格しない。

## 2026-12-13 — D-005: Learning stackは証拠の出所を維持する

- Decision: #146/#150/#157/#173/#161を依存順に統合し、既存#74 plannerを再利用する。
- Rationale: 学習時間、復習自己評価、模試科目得点、演習単元正答率を混同しない。明示的な単元breakdownがない演習結果を単元masteryへ推定配分しない。
- Limitation: actual backup-import integrationとcombined exact-head testが未完了。

## 2026-12-13 — D-006: Shared app-shell edits are serialized

- Decision: #159、#172、学習stackの累積branch差分が`index.html`を含むため、同じ基盤上で再比較し、統合担当合意なしに並行して統合しない。
- Rationale: 同一ファイルの保存処理・表示処理・イベントhandler競合を防ぐ。
- Limitation: branch compareは累積差分を示す場合がある。各PR固有の変更と親PR由来の差分を分けてレビューする。

## 2026-12-13 — D-007: Branch protectionは未変更・未確認

- Decision: branch protection設定を変更しない。
- Rationale: Charterにより事前承認が必要。今回の利用可能なGitHub操作では現設定を取得できなかった。
- Next: 設定を読み取れる手段で現状を確認し、required checks案を司令塔へ提示してから変更判断する。
