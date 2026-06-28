# Design Notes

このプロジェクトは、Codex / GitHub Copilot CLI から呼ばれるローカルMCPサーバーです。

## 設計のポイント

- ローカルSTDIO型のMCPサーバーとして動かし、Redmineを外部公開しない。
- Codex / Copilot CLI が必要なタイミングで子プロセスとして起動する。
- Redmineとの通信は `src/redmineClient.ts` に集約する。
- MCPツール定義と入力検証は `src/index.ts` に集約する。
- 書き込み操作は `REDMINE_ENABLE_WRITE=true` の明示設定がある場合だけ許可する。
- 実Redmineに接続しないテストを中心にし、URL・HTTPメソッド・リクエスト本文・安全ガードを検証する。

## 構成

```text
Codex / Copilot CLI
  -> src/index.ts のMCPツール
  -> src/redmineClient.ts のRedmine API呼び出し
  -> Redmine REST API
```

`src/index.ts` はMCPクライアントに公開するツールを登録します。
`src/redmineClient.ts` はRedmine REST APIへのHTTP通信を担当します。
`src/config.ts` は環境変数をアプリ内の設定に変換します。

## 境界の分け方

MCP層とRedmine API層を分けています。

- `src/index.ts`: ツール名、説明、入力スキーマ、MCPレスポンス形式
- `src/redmineClient.ts`: Redmineのエンドポイント、認証ヘッダー、HTTPエラー処理
- `src/config.ts`: `REDMINE_URL` / `REDMINE_API_KEY` / `REDMINE_ENABLE_WRITE`

この分け方により、MCPツールを増やすときもRedmine API呼び出しの共通処理を再利用できます。

## 入力検証

MCPツールの入力は `zod` で検証します。
例えば `create_issue` は `project_id` と `subject` を必須にし、日付は `YYYY-MM-DD` だけを許可します。

不正な値をRedmineへ送る前に止めることで、LLMからの曖昧な入力でも失敗の範囲を小さくしています。

## 書き込みガード

チケット作成やコメント追加はRedmine上のデータを変更します。
そのため、読み取り系と異なり `REDMINE_ENABLE_WRITE=true` のときだけ実行されます。

該当箇所は `src/redmineClient.ts` の `assertWriteEnabled` です。

```ts
this.assertWriteEnabled("create_issue");
```

今後 `update_issue_status` や `log_time` などを追加する場合も、同じガードを通してください。

## Redmine APIの扱い

Redmineの一覧APIは `{ issues: [...], total_count, offset, limit }` のような形式です。
このため `RedmineListResponse<TItem, TKey>` という共通型で、プロジェクト一覧とチケット一覧を扱っています。

検索の `text` はRedmine標準のクエリだけでは扱いにくいケースがあるため、取得後に `subject` / `description` で軽く絞り込んでいます。
大量データを扱う場合は、Redmine側のカスタムクエリや検索APIに寄せる設計を検討してください。

## テスト方針

`tests/redmineClient.test.ts` では `fetch` をモックしています。
実Redmineには接続せず、正しいURL・HTTPメソッド・本文・APIキーheaderで呼ぼうとしているかを確認します。

`tests/mcpServer.test.ts` は、ビルド済みの `dist/index.js` をMCPクライアントから起動し、ツール登録が壊れていないことを確認します。

## 拡張時のチェックリスト

- Redmine API呼び出しは `RedmineClient` に追加する。
- MCPツール登録は `src/index.ts` に追加する。
- 書き込み系は `assertWriteEnabled` を必ず通す。
- 入力値は `zod` で範囲・形式を制限する。
- 実Redmineに接続しない単体テストを先に追加する。
- 変更後は `npm run typecheck`、`npm run build`、`npm test` を実行する。

## 検証コマンド

```bash
npm run typecheck
npm run build
npm test
```
