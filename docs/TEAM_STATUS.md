# ASTER Team Status

> 2026-12-13時点の担当境界案。各AIの正式な担当指示に従い、共通ファイルは事前合意を必須とする。

| 担当 | 主責任 | 共有領域への関与 |
| --- | --- | --- |
| AI① Data Integrity | local persistence、backup/restore、rollback、schema validation、stale-tab safety | `index.html`内の保存境界・DB契約を主導。UI全体を独断変更しない |
| AI② Account & Cloud | Supabase、server snapshot schema、account isolation、sync lifecycle | server API/schemaを主導。local schemaとの変更はAI①と合意 |
| AI③ Learning | records/tasks/reviews/curriculum/practice/report/planning lifecycle | 学習領域の純粋ロジック・テストを主導。保存契約とUI統合はAI①/⑤と調整 |
| AI④ Character & Visual | character IDs/profiles/art assets/visual direction | キャラクター素材・表示規則を主導。共通CSSやapp shell変更はAI⑤と調整 |
| AI⑤ Integration & Release | integration graph、shared-file coordination、CI/release gates、mobile UX verification、docs | 共有変更の調整・品質ゲートを担う。担当機能の実装を横取りしない |

## Shared file ownership proposal

| Shared area | Primary owner | Required coordination |
| --- | --- | --- |
| `index.html` / app shell | AI①（保存・起動安全）＋AI⑤（統合調整） | AI③/④の機能差分は事前に同一head・同一PR積層方針を合意 |
| Common CSS / global tokens | AI⑤（統合） | AI④がvisual tokens/art directionを提案・承認 |
| `manifest.json` | AI⑤ | AI④のicon/asset変更、AI①のdata/privacy要件を確認 |
| `sw.js` / shell cache | AI⑤ | AI④のasset追加、AI①のoffline/recovery要件を確認。cache versionとfixtureを同期 |
| Local persisted data contract | AI① | AI③がlearning fields、AI④がcharacter IDs、AI⑤が横断整合性をレビュー |
| Server snapshot/API contract | AI② | AI①のlocal contract、AI③のlearning fields、AI④のstable IDsと合意 |
| GitHub Actions workflows | AI⑤ | 各担当が必要なfocused test・service dependencyを提示 |
| Feature tests | 各機能担当 | AI⑤が統合suiteとrelease evidenceを確認 |
| Cross-team docs | AI⑤ | 各担当が自領域の仕様・制約・検証結果を更新 |

この表は調整用の提案。担当AI間で合意が成立するまで、共有ファイルの変更権限を確定したものとして扱わない。
