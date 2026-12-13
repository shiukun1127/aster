# AI会話・キャラクター人格の実装接続監査（初回・スコープ限定）

> 調査対象：GitHub default branch の index.html（296 KB、取得時点の内容）。
>
> 目的：キャラクター人格バイブル・口調ルールが、実際のAI会話生成処理へ接続されているかを調べる。
>
> **重要なスコープ制限：** この監査で直接確認したのは index.html のみ。リポジトリ全体のファイルツリーや外部バックエンド、ホスティング設定、別リポジトリ、実機ネットワーク通信は未確認。したがって「ASTERにAI機能が存在しない」とは結論しない。

## index.html で確認できたこと

1. キャラクター表示・プロフィール・固定台詞・個別ストーリーのデータは index.html 内に存在する。
2. PARTY に12人のキャラクター情報と各3行の固定台詞がある。
3. COMPANION_PROFILES にキャラクターの性格・信念・口調などのプロフィールがある。
4. COMPANION_EPISODES に個別ストーリー本文がある。
5. index.html 内では、以下のAI連携・会話生成の明確な実装識別子を確認できなかった。
   - OpenAI / Gemini / Anthropic などのプロバイダー識別子
   - chat completions / generateContent 等の会話生成エンドポイント
   - system prompt / system_instruction 等のプロンプト組み立て識別子
   - fetch() によるAI API呼び出し
6. HTMLから読み込まれる外部scriptとして確認できたのは JSZip CDNのみ。ES module importは確認できなかった。

## 現時点の判定

- **未確認：** AI会話がどこで実装されているか。
- **未確認：** 外部バックエンド、別ファイル、別リポジトリ、ホスティング側Function、第三者サービスが使われているか。
- **確認済：** index.html のキャラクタープロフィール・固定台詞・個別ストーリーは、現時点で確認した範囲では静的データとして定義されている。
- **確認済：** index.html 内で人格ルールをAIプロンプトへ渡す処理は見つけられていない。

したがって、人格バイブルを作っただけでは、AI会話の応答品質が自動的に改善するとは言えない。実際の生成経路を特定し、どのプロフィール項目がどのタイミングでモデルへ渡されるかを確認する必要がある。

## 次に必要な監査

1. リポジトリのファイル構成を確認し、api / functions / server / worker / supabase / firebase 等のバックエンド候補を探す。
2. package.json、ビルド設定、デプロイ設定、環境変数名、Function定義を確認する。秘密鍵・トークンの値は取得・表示・記録しない。
3. AI会話の入口、リクエスト組み立て、キャラクター選択、履歴の渡し方、応答表示までの経路を図示する。
4. キャラクタープロフィールがAIへ渡されているか、全件か一部か、固定台詞だけか、毎回再送かを確認する。
5. プロンプトの肥大化・重複送信・履歴過多・不要なプロフィール再送があれば、キャッシュや差分送信、キャラクター別の必要最小限コンテキストを検討する。
6. 変更は現行経路の把握後に行う。AIプロバイダーやモデルを推測で変更しない。

## 安全上の実装原則

- APIキーや秘密情報をフロントエンドへ置かない。
- 会話履歴や学習記録を送信する範囲を明確にする。
- キャラクター人格と学習者データを分離し、必要なデータだけを送る。
- 未成年ユーザーへの会話では、過度な依存・罪悪感・学習強制を促さない。
- プロフィールやストーリーの未承認案を、本番プロンプトへ自動投入しない。

## 結論

index.html の範囲では、キャラクター人格データとAI会話生成処理の接続を確認できなかった。これは「AI機能がない」という意味ではなく、接続先が別ファイル・バックエンド・別サービスにある可能性が残っているという意味。

次の最優先は、リポジトリ全体の構成とデプロイ先を確認し、AI会話の実装場所を特定すること。実装場所が分かるまでは、プロンプト最適化やAIモデル変更には着手しない。


## 追加確認：README・package.json・Service Worker

index.html 以外に、README.md、package.json、sw.js も確認した。

### README.md
- アプリを「静的なHTML/CSS/JavaScriptアプリ。ビルド工程なし」と説明している。
- GitHub Pagesでリポジトリのルートを公開元にする構成と記載。
- 学習データはブラウザのローカルストレージに保存し、端末・ブラウザ間の自動同期はしないと説明。
- 公開されている主な機能一覧にはAI会話・AI API連携の記載がない。

### package.json
- scripts は node --test のみ。
- dependencies / devDependencies の宣言はない。
- 現在のpackage.jsonだけを見る限り、AI SDKやサーバーフレームワークの依存関係は確認できない。

### sw.js
- 静的シェルと画像のキャッシュ、ネットワーク取得、オフライン時のindex.htmlフォールバックを実装。
- AI会話生成やAI APIへのプロキシ処理は確認できない。

### 追加判定
README・package.json・sw.jsも、静的なクライアントアプリという説明と整合する。これらのファイルからもAI会話バックエンドの所在は特定できなかった。

ただし、READMEの記載が古い可能性、GitHub Pagesから別サービスを呼び出している可能性、外部の別リポジトリ・サービスにAI処理がある可能性は残る。リポジトリ全体のファイル一覧と実際のブラウザ通信を確認するまでは、AI機能の有無や利用先を断定しない。

## 追加で確認すべき場所
- GitHub Actionsのworkflow（公開・デプロイ手順）
- GitHub Pagesの公開元とカスタムドメイン設定
- index.html内の全外部URL・iframe・script・フォーム送信先
- 実機の開発者ツールで、AI会話操作時に発生する通信先とリクエスト形式（秘密情報はマスク）
- 別サービスや別リポジトリでAI機能を管理している場合、その構成と責任範囲

実際のAI会話機能がユーザーの環境で動作しているなら、最も重要なのは、会話操作時のネットワーク通信先を特定すること。ソース内にプロバイダー名がないままでも、外部サービス経由で動作している可能性はある。


## 追加監査：リポジトリ全体・Actions・Pagesデプロイ（2026-12-13）

### リポジトリ全体のファイル構成

default branch `main` のGit treeを再帰取得し、全ファイル・ディレクトリを確認した。

- アプリ本体はルートの `index.html`。
- `.github/workflows/aster-quality.yml` が唯一の明示的な独自workflow。
- `tests/service-worker.test.cjs` が唯一のテストファイル。
- `assets/` は `home-scenes.webp` と `lilia.webp`。
- `docs/` 以下は設計・監査資料。
- `api/`、`functions/`、`server/`、`workers/`、`supabase/`、`firebase/`、`netlify/`、`vercel/`、`src/`、`js/` 等の実行コード用ディレクトリは、現在の `main` のtreeでは確認できなかった。
- 外部AIサービスを呼び出す専用のソースファイルやサーバー関数もtree上では確認できなかった。

### index.html の通信・外部依存スキャン

現行 `main` の `index.html` を全文走査し、次を検索した。

- AIプロバイダー名（OpenAI / Gemini / Anthropic / Groq）
- 会話関連識別子（chat / conversation / messages / sendMessage）
- API・endpoint・model・generateContent
- `fetch(`、`XMLHttpRequest`、`WebSocket`、`EventSource`
- module import / 外部script / 外部URL

結果：
- AI・会話生成・モデル呼び出しを示すコードは確認できなかった。
- `fetch(`、XHR、WebSocket、EventSourceも確認できなかった。
- 外部scriptはJSZip CDNのみ。
- 確認できた外部URLは主にGitHub user-attachmentsの画像素材とJSZip CDNで、AI APIの接続先は見つからなかった。
- `prompt()` の出現はブラウザ標準の入力ダイアログ用途であり、AIプロンプトではない。

### GitHub Actions と Pages

確認できた独自workflow `.github/workflows/aster-quality.yml` は、Node.js 22で `npm test` を実行する品質ゲート。AIデプロイやサーバー関数の公開処理は含まれていない。

GitHub Actionsの最新実行を確認：
- 品質ゲート：成功。
- 実行されたテスト：6件、6件成功、失敗0件。
- テスト対象はService Workerのキャッシュ、GET以外の非介入、キャッシュ失敗時の応答維持、オフラインフォールバック。
- GitHub Pagesの自動生成workflowも同じcommitで実行され、Jekyll build・Deployとも成功。

リポジトリメタデータでは `has_pages=true`。ただしPagesの公開元ブランチ／ディレクトリ設定を返すAPIは、この調査接続では取得できなかった。READMEには `main` のルート公開と記載されているが、設定画面/APIでの独立確認は未完了。

### 現時点の結論（更新）

`main` の完全なファイルツリー、アプリ本体、独自workflow、テスト、Service Worker、README、package.jsonを確認した範囲では、AI会話の実装・API接続先・バックエンドは見つかっていない。PagesはJekyll経由で正常にビルド・デプロイされているが、そのworkflowは静的サイト公開であり、AI処理の存在を示すものではない。

**これはユーザー環境でAI機能が動いていないという証明ではない。** ほかのリポジトリ、外部ホスト、埋め込みサービス、ブラウザ拡張・別アプリ、実機だけに存在する設定などはこの調査から確認できない。次に必要なのは、ユーザーが実際にAI会話を操作した際のブラウザ／端末の通信記録（URL・method・payloadのうち秘密情報と個人情報を除いたもの）を確認すること。

### 品質上の追加所見

現在のCIは6件すべてService Workerテストで、AI会話やキャラクター人格の接続テストは存在しない。AIの実装場所が判明した後は、少なくとも「選択中キャラクターの人格だけが渡る」「履歴の上限が守られる」「秘密鍵がクライアントへ露出しない」「通信失敗時に固定会話や画面が壊れない」等の境界テストが必要になる。


## 追加監査：AI基盤の別ブランチを発見（2026-12-13）

### ブランチの特定

リポジトリの全ブランチを確認したところ、`feature/ai-foundation-design` にAI基盤のまとまった実装が存在した。したがって、先の「mainにAI実装がない」という結果だけでは全体像として不十分だった。

ただし、このブランチは現在の `main` と大きく分岐している。
- 比較結果：`feature/ai-foundation-design` は `main` より121コミット先行、36コミット遅れ（diverged）。
- 当該ブランチをheadとするPull Requestは見つからなかった。
- 現在の公開版 `main` には、このブランチの `src/ai/`・`src/server/`・AI専用テスト群は含まれていない。

よって、これは「公開版に統合済みのAI機能」ではなく、未統合の開発ブランチにあるAI基盤と扱う。

### ブランチ内で実装されているもの

- 5つの論理エージェント：ANALYST / PLANNER / TUTOR / GAME_MASTER / ARCHIVIST。
- version 1のrequest/response contract、agent/task allowlist、応答schema検証。
- localStorage上のASTERデータを読み取り専用の集計へ変換するread model。
- エージェントごとの最小権限コンテキスト選択。
- ブラウザ側のlocal request bridge（recovery状態では生成を拒否、JSON上限・task allowlist・deep freeze）。
- Chat Completions互換のprovider adapter。
- Node HTTP gateway、control tower、rate limit、in-memory quota、telemetry。
- proposal / approval / backup / restore preview / data-integrity / outcome evaluation等の安全基盤。
- AI関連の単体テスト群。

### 実際にAIモデルが呼び出されるか

このブランチの `index.html` は `aster-read-model.js`、`browser-bridge.js`、`browser-safety.js` を読み込む。AI LABパネルも存在するが、表示内容は「ローカル接続プレビュー」であり、選択したagent/taskのrequest JSONを端末内で組み立てて表示するだけ。

確認結果：
- ブラウザ側に `fetch()`、XHR、WebSocket、`/v1/ai/run` 呼び出しは見つからなかった。
- AI LABはサーバー送信を行わないと画面上でも明示している。
- provider adapterはNode側に存在するが、テストではmock fetchを使用し、実プロバイダーへのライブ通信は行っていない。
- `src/server/ai-server.cjs` は任意起動のNodeサーバー。起動には `ASTER_AI_EXTERNAL_PROCESSING=true` が必要。
- サーバーはデフォルトで `127.0.0.1` にbindする。
- 本番の認証ID基盤、ブラウザへの安全なセッショントークン発行、外部AI処理の説明・同意・撤回UI、デプロイ済みサーバー、共有quota/cost管理は未実装と設計資料に明記されている。

したがって、**provider transport adapterは実装されているが、ユーザーが公開版ブラウザから実際にモデルへ接続する本番AI機能はまだ完成していない**。

### 12人のキャラクター人格との接続

このAI基盤の5エージェントは学習分析・学習計画・教材解説・ゲーム提案・記憶候補作成を担当する論理ロールであり、12人の仲間キャラクターではない。

provider側のsystem promptも「ASTER learning assistant」と各agentの役割説明を使う構成で、12人のCOMPANION_PROFILES、voiceStyle、固定台詞、個別ストーリーを選択して渡す処理は確認できなかった。

よって、現時点では次の2系統を分けて管理する必要がある。
1. **学習支援AI**：ANALYST等の5エージェント。別ブランチに安全基盤とprovider adapterがある。
2. **仲間キャラクターAI会話**：12人の人格・口調・関係性を使う会話機能。今回確認したAI基盤では未接続。

### CI・テストの状態

`feature/ai-foundation-design` の最新確認可能なActions実行（2026-12-12）は失敗している。
- 148テスト中140成功、8失敗。
- AI関連の失敗：3件。
  - backup corruptionテストが `checksum_mismatch` を期待する一方、実装は先に `payload_size_mismatch` を返す（テストの改変手順・期待値の不整合）。
  - browser read-model parityテストで、別VM realm由来のplain objectをNode側の厳密なprototype判定が拒否する。
  - TUTORのevidenceRefs重複を実装がSetで黙って重複排除し、テストが期待する拒否にならない。
- 残り5件はapp-shell側のテスト失敗（inline script parse、backup validation、recovery等）。

一方、現在の `main` の最新CIは6/6成功。ただしmainのテストはService Workerのみで、AIテストは含まれていない。

### ドキュメントと実装の不一致

`docs/ai/BACKEND.md` の最初のserver composition例は `ASTER_AI_PROVIDER_API_KEY` / `ASTER_AI_PROVIDER_ENDPOINT` を参照するが、実際の `src/server/ai-server.cjs` が読む環境変数は `ASTER_AI_API_KEY` / `ASTER_AI_ENDPOINT`。起動手順の例と実装が一致していないため、統合前に修正が必要。

### 統合判断

このブランチをそのままmainへmergeするのは推奨しない。
理由：
1. mainと36コミット分の差分があり、index.html・Service Workerを含む広い変更がある。
2. 最新CIが8件失敗している。
3. 本番認証・同意・サーバー運用が未完成。
4. 5エージェント基盤と12人の仲間AIは別機能であり、人格接続がない。
5. AI利用の実通信が存在するというユーザー環境の事実は、この公開リポジトリの現行コードだけでは説明できていない。

次の安全な進め方は、AI基盤ブランチをmainへ一括mergeするのではなく、まず最新mainを基準に差分を再構成し、失敗テストを解消したうえで、read model・contract・provider gatewayを小さな単位で移植すること。その後に認証・同意・運用制限を実装し、最後に12人の仲間人格を別レイヤーとして接続する。
