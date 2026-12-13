# ASTER Master State

> 監査日: 2026-12-13  
> 対象: `shiukun1127/aster`  
> main監査基準: `fb62d547eee46d39131aa24121b3998789adda73`

## 1. Mainの確認済み状態

- `main` は監査基準SHAと一致（compare: identical、ahead 0 / behind 0）。
- READMEは静的HTML/CSS/JavaScriptアプリ、ビルド工程なしと説明している。
- `package.json` のテストコマンドは `node --test`、Node.js要件は22以上。
- `.github/workflows/aster-quality.yml` は `npm test` を実行するRegression testsジョブを持つ。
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

- mainのBranch Protection / Required Status Checks設定はGitHub APIで読み取りを試みたが403 `Resource not accessible by integration`。設定値は未確認。
- iOS Safari、ホーム画面PWA、Android WebView、実機オフライン動作は未検証。
- open PRの機能はmainに存在するとは限らない。PRの説明・ブランチ差分・CI結果をmainの実装状態と混同しない。
- 個別PR APIでbase/headを確認した対象はTASK_REGISTRYに記録する。未取得のPRについてはPR本文の依存宣言とブランチ比較を根拠にし、正確なbase/headは未確認として扱う。

## 5. 参照

- [Main](https://github.com/shiukun1127/aster/tree/main)
- [Development Guide](https://github.com/shiukun1127/aster/blob/main/DEVELOPMENT.md)
- [Quality Workflow](https://github.com/shiukun1127/aster/blob/main/.github/workflows/aster-quality.yml)
- [Charter PR #174](https://github.com/shiukun1127/aster/pull/174)
