// SPDX-License-Identifier: MIT

export type RedmineConfig = {
  baseUrl: string;
  apiKey: string;
  enableWrite: boolean;
};

// MCPクライアントがサーバーを起動するときに渡した環境変数を、アプリ内の設定に変換します。
// テストしやすいように process.env を直接読まず、引数で差し替えられる形にしています。
export function loadConfig(env: NodeJS.ProcessEnv = process.env): RedmineConfig {
  const baseUrl = env.REDMINE_URL?.trim().replace(/\/+$/, "");
  const apiKey = env.REDMINE_API_KEY?.trim();

  if (!baseUrl) {
    throw new Error("REDMINE_URL is required.");
  }

  if (!apiKey) {
    throw new Error("REDMINE_API_KEY is required.");
  }

  return {
    baseUrl,
    apiKey,
    // 書き込み操作は明示的に true にした場合だけ許可します。
    enableWrite: env.REDMINE_ENABLE_WRITE?.toLowerCase() === "true"
  };
}
