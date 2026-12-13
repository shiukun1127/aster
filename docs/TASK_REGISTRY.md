# ASTER Task Registry

> 2026-12-13時点。状態はGitHub検索結果とPR本文に基づく。PRのbase/headを直接取得できないものは、本文の依存宣言を記録する。

| PR / Issue | 領域 | 依存・現状 | 次の統合条件 |
| --- | --- | --- | --- |
| #174 | Charter | Draft。main基準 `fb62d547`、品質CI成功 | 文書レビュー。マージは司令塔判断 |
| #127 / #125 | Platform integration contract | Draft。branch compare: mainより8 ahead / 2 behind。文書baselineは旧SHA `206652d9` | 現mainを再監査し、古い状態記述を更新 |
| #159 / #91 / #128 | Local persistence | #159は#91/#128の成果を最新mainへ統合したと説明。exact head `439bab90...` のNode/Chromium CI成功と報告 | tutorial/offline/SW/iOS/Android/実機未確認。#129・#173との契約統合 |
| #129 / #111 | Task-record lifecycle | Draft。#159の永続化基盤へ再積層が必要 | relation validation、inline ID安全性、rollback、combined regression |
| #160 | Server concurrency | CIで独立session競合試験成功と報告 | #168の親としてexact SHA/依存を再確認 |
| #168 / #154 | Server snapshot schema | #160に積層。pgTAP・schema・concurrency CI成功と報告 | current headで再確認。local/server契約差分をレビュー |
| #170 / #155 | Snapshot retention/recovery | #168に積層。Draft。retention valuesはPOC案 | privacy/operations/product approval、current-head CI、restore tests |
| #150 / #84 | Weekly report | Draft。境界条件の修正がcombined branchへ追加。CI pending | #146との組合せで再実行 |
| #146 / #115 | Unit/subject evidence | #143に積層。48 tests成功と報告 | #157との統合・実機UX検証 |
| #157 / #151 | Practice outcome evidence | #150と#146の後段。Draft | practiceEvents schema/backup contractの合意 |
| #173 / #151 | Practice-event persistence | #157に積層。helper-only。actual backup-import path未接続 | #159 validation/backup integration、full combined regression |
| #161 / #118 | Evidence-based recommendations | existing #74 plannerのadapter。Draft。テスト追加、latest CI未確認 | #173/#150/#146とexact-head combined tests。approval UIとno-mutation |
| #172 / #34 | Companion portrait resolver | Draft。mainより3 commits ahead/0 behind。#159と同じ`index.html`を変更 | #159とapp-shell差分調整、offline/device check |
| #13 | PWA/quality gates | Open。該当branchはmainと41/41 diverged | current-main diffを再監査し、重複・既存main実装を分離 |
| #148 / #114 | Chromium journeys | Open。browser branchはmainより8 ahead/2 behind。E2E workflowはmain未導入 | exact-head CI、dependency install再現性、backup/offline journeys追加 |

## 運用

- PRを閉じる・Issueを完了にする前に受け入れ条件とexact-head証拠を確認する。
- stacked PRは親が確定するまでDraftを維持する。
- 同一ファイルを触るPRは、統合担当が積層順・競合解消担当を決める。
- PR本文のCI報告は、現在のheadで再実行されていない限り歴史的証拠として扱う。
