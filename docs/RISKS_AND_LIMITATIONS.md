# ASTER Risks and Limitations

| ID | Risk | Evidence / impact | Mitigation / gate | Status |
| --- | --- | --- | --- | --- |
| R-01 | PR dependency drift | 77 open PR、109 branches。複数stackがmainから乖離 | exact base/head SHAとparent chainをPR本文・registryに記録 | Open |
| R-02 | Shared `index.html` conflicts | persistence (#159)、portrait (#172)、learning cumulative branchがapp shellを含む | feature slicesを直列化し、combined diff・testsを確認 | High |
| R-03 | Data/backup mismatch | #159 source audit (head `439bab90`): `practiceEvents` is absent from `PERSISTED_STATE_FIELDS` and `validateBackup`; #173 remains helper-only. Current #173 validator also has no top-level event-count cap and awaits explicit timezone-offset range semantics. | First finalize a documented shared collection cap + timestamp rules and exact-head tests in #173; then reuse that same validator in #159 persisted-state + backup export/import. Accept absent legacy field as empty, reject malformed present field, test exact round-trip + failed-import rollback. Keep cloud allowlist under separate AI② approval. | High |
| R-04 | Server/local schema drift | #168 server v1 schemaとlocal validatorの整合性が重要 | shared contract inventory、legacy fixtures、synthetic Supabase tests | High |
| R-05 | Retention policy unapproved | #170の30-day payload / 5 revisions / 90-day historyはPOC案 | privacy・operations・product approvalまでproduction defaultにしない | Open |
| R-06 | Incomplete CI / production acceptance coverage | #178 exact head `6ed93b0b`: Node Run #49109529822 and Chromium Run #49109529782 success across 10 isolated POC tests, including 12 rounds of two-page competing writes, durable conflict records, operations-ledger replay/id reuse, interruption, and multi-store abort. This validates useful transaction primitives only. Main still lacks the browser workflow; production adapter/callers, backup/recovery integration, quota/blocked/versionchange lifecycle, Web Locks fallback equivalence, and iOS Safari/PWA remain unproven. | Integrate browser workflow separately for main and active stacks; test the real persistence adapter + backup/recovery lifecycle on exact combined heads; verify supported/fallback browser paths and physical iOS/PWA separately. | High |
| R-07 | Stacked PR CI gaps and workflow drift | mainのpull_requestはbase=mainのみ。#168 baseはtest/fix/feat filterとDB job、#173 baseはmain onlyでDB jobなし。mainにはChromium workflowもない。 | Stage A reusable workflowはDraft PR #179。Run #49107568100は既存caller経由で成功しただけで、reusable workflow自体は未実行。Stage BはStage Aがmainに入った後、active baseへparent-firstでcallerを展開しchild PRで実証する。Browser workflowとDB jobは必要なbaseで保持。 | High |
| R-08 | Branch protection disabled | main branch objectの現snapshotで`protected=false`、`protection.enabled=false`。required status checksはBranch Protection経由では強制されていない。別rulesetの有無は未確認。 | Owner/adminにrequired-check policyを提案し、stableなexact-head CI後に承認を得る。設定変更は承認まで禁止 | High |
| R-09 | Mobile/PWA unverified | iOS Safari、installed PWA、offline/SW update、Android WebView未確認 | 実機release checklistを必須化 | High |
| R-10 | Optional assets not fully offline | main SW precacheは明示的な小規模list。すべてのimageをoffline保証しない | required/optional assets inventory、offline cold-start test | Open |
| R-11 | Docs fragmentation | mainに7つの管理文書が未存在。専門文書は複数PR branchに分散 | 本ディレクトリを管理文書のsource of truthとし、domain docsへリンク | Medium |
| R-12 | Historical CI mistaken for current | PR descriptions cite successful runs on earlier exact heads; #173/#184 currently have no exact-head workflow runs despite focused tests being present. | Every acceptance record must cite tested SHA and run; do not infer execution from test files or parent PR runs. | High |

## Release stop conditions

- 保存失敗時に元データが保持されない、またはbackup restoreで既存データが失われる。
- current PR headでrequired regressionが失敗、またはCI未実行。
- shared data contractに未合意の変更がある。
- offline/PWAを変更したのに対応する実機またはbrowser検証がない。
- production secretsや実ユーザーデータがテスト・ログに含まれる。
