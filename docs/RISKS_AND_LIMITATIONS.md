# ASTER Risks and Limitations

| ID | Risk | Evidence / impact | Mitigation / gate | Status |
| --- | --- | --- | --- | --- |
| R-01 | PR dependency drift | 77 open PR、109 branches。複数stackがmainから乖離 | exact base/head SHAとparent chainをPR本文・registryに記録 | Open |
| R-02 | Shared `index.html` conflicts | persistence (#159)、portrait (#172)、learning cumulative branchがapp shellを含む | feature slicesを直列化し、combined diff・testsを確認 | High |
| R-03 | Data/backup mismatch | #173 practice event storeがactual backup-import validatorへ未接続 | #159のstored/backup contractにoptional legacy-compatible fieldを統合、round-trip tests | High |
| R-04 | Server/local schema drift | #168 server v1 schemaとlocal validatorの整合性が重要 | shared contract inventory、legacy fixtures、synthetic Supabase tests | High |
| R-05 | Retention policy unapproved | #170の30-day payload / 5 revisions / 90-day historyはPOC案 | privacy・operations・product approvalまでproduction defaultにしない | Open |
| R-06 | Incomplete CI coverage | #178 exact head `1664e1c0`: Node Run #49108453758 and Chromium Run #49108453748 both success in isolated POC. Main quality workflow remains Node-only; main lacks browser workflow. | Integrate browser workflow separately for main and active stacks; combine Node + Chromium + relevant Supabase tests. iOS/PWA/offline remains separate device verification. Keep POC scope distinct from production persistence acceptance. | High |
| R-07 | Stacked PR CI gaps and workflow drift | mainのpull_requestはbase=mainのみ。#168 baseはtest/fix/feat filterとDB job、#173 baseはmain onlyでDB jobなし。mainにはChromium workflowもない。 | Stage A reusable workflowはDraft PR #179。Run #49107568100は既存caller経由で成功しただけで、reusable workflow自体は未実行。Stage BはStage Aがmainに入った後、active baseへparent-firstでcallerを展開しchild PRで実証する。Browser workflowとDB jobは必要なbaseで保持。 | High |
| R-08 | Branch protection disabled | main branch objectの現snapshotで`protected=false`、`protection.enabled=false`。required status checksはBranch Protection経由では強制されていない。別rulesetの有無は未確認。 | Owner/adminにrequired-check policyを提案し、stableなexact-head CI後に承認を得る。設定変更は承認まで禁止 | High |
| R-09 | Mobile/PWA unverified | iOS Safari、installed PWA、offline/SW update、Android WebView未確認 | 実機release checklistを必須化 | High |
| R-10 | Optional assets not fully offline | main SW precacheは明示的な小規模list。すべてのimageをoffline保証しない | required/optional assets inventory、offline cold-start test | Open |
| R-11 | Docs fragmentation | mainに7つの管理文書が未存在。専門文書は複数PR branchに分散 | 本ディレクトリを管理文書のsource of truthとし、domain docsへリンク | Medium |
| R-12 | Historical CI mistaken for current | PR descriptions cite successful runs on earlier exact heads | every acceptance record must cite tested SHA and run | High |

## Release stop conditions

- 保存失敗時に元データが保持されない、またはbackup restoreで既存データが失われる。
- current PR headでrequired regressionが失敗、またはCI未実行。
- shared data contractに未合意の変更がある。
- offline/PWAを変更したのに対応する実機またはbrowser検証がない。
- production secretsや実ユーザーデータがテスト・ログに含まれる。
