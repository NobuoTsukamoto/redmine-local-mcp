// SPDX-License-Identifier: MIT

import type { RedmineConfig } from "./config.js";

export type QueryValue = string | number | boolean | undefined;

// Redmineの一覧APIは { issues: [...], total_count, offset, limit } のような形で返ります。
// TKey に "issues" や "projects" を渡すことで、同じ型を複数の一覧APIで使い回します。
export type RedmineListResponse<TItem, TKey extends string> = {
  [key in TKey]: TItem[];
} & {
  total_count?: number;
  offset?: number;
  limit?: number;
};

export type RedmineProject = {
  id: number;
  name: string;
  identifier: string;
  description?: string;
  status?: number;
  created_on?: string;
  updated_on?: string;
};

// Redmine APIが返す代表的なチケット項目だけを型にしています。
// Redmineの設定やプラグインで増える項目は、必要になった時点で足せます。
export type RedmineIssue = {
  id: number;
  subject: string;
  description?: string;
  project?: { id: number; name: string };
  tracker?: { id: number; name: string };
  status?: { id: number; name: string; is_closed?: boolean };
  priority?: { id: number; name: string };
  author?: { id: number; name: string };
  assigned_to?: { id: number; name: string };
  fixed_version?: { id: number; name: string };
  done_ratio?: number;
  start_date?: string;
  due_date?: string;
  estimated_hours?: number;
  spent_hours?: number;
  created_on?: string;
  updated_on?: string;
  closed_on?: string;
  journals?: unknown[];
  attachments?: unknown[];
  relations?: unknown[];
  children?: unknown[];
};

export type IssueSearchParams = {
  project_id?: string | number;
  assigned_to_id?: string | number;
  status_id?: string | number;
  tracker_id?: string | number;
  priority_id?: string | number;
  query_id?: string | number;
  sort?: string;
  offset?: number;
  limit?: number;
  text?: string;
};

export type CreateIssueParams = {
  project_id: string | number;
  subject: string;
  description?: string;
  tracker_id?: number;
  status_id?: number;
  priority_id?: number;
  assigned_to_id?: number;
  fixed_version_id?: number;
  parent_issue_id?: number;
  start_date?: string;
  due_date?: string;
  estimated_hours?: number;
  done_ratio?: number;
  custom_fields?: Array<{
    id: number;
    value: string | number | boolean | Array<string | number>;
  }>;
};

export class RedmineClient {
  constructor(private readonly config: RedmineConfig) {}

  // ここから下の public メソッドが、MCPツールから呼ばれるRedmine操作です。
  async listProjects(params: { offset?: number; limit?: number } = {}) {
    return this.get<RedmineListResponse<RedmineProject, "projects">>("/projects.json", params);
  }

  async searchIssues(params: IssueSearchParams = {}) {
    const { text, ...query } = params;
    const response = await this.get<RedmineListResponse<RedmineIssue, "issues">>("/issues.json", query);

    // Redmine標準APIには単純な本文検索として扱いにくいケースがあるため、
    // text は取得後に subject / description へ軽く絞り込みます。
    if (!text?.trim()) {
      return response;
    }

    const needle = text.trim().toLowerCase();
    return {
      ...response,
      issues: response.issues.filter((issue) => {
        return (
          issue.subject.toLowerCase().includes(needle) ||
          issue.description?.toLowerCase().includes(needle)
        );
      })
    };
  }

  async getIssue(id: number, include?: string[]) {
    const params = include?.length ? { include: include.join(",") } : undefined;
    return this.get<{ issue: RedmineIssue }>(`/issues/${id}.json`, params);
  }

  async createIssue(params: CreateIssueParams) {
    // Redmineへの書き込みは事故防止のため、環境変数で明示許可された場合だけ実行します。
    this.assertWriteEnabled("create_issue");

    return this.post<{ issue: RedmineIssue }>("/issues.json", {
      issue: params
    });
  }

  async addIssueNote(id: number, notes: string) {
    // コメント追加もRedmine上のデータ変更なので、作成と同じ書き込みガードを通します。
    this.assertWriteEnabled("add_issue_note");

    return this.put<void>(`/issues/${id}.json`, {
      issue: {
        notes
      }
    });
  }

  private async get<T>(path: string, query?: Record<string, QueryValue>): Promise<T> {
    return this.request<T>("GET", path, undefined, query);
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>("POST", path, body);
  }

  private async put<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>("PUT", path, body);
  }

  private assertWriteEnabled(toolName: string) {
    if (!this.config.enableWrite) {
      throw new Error(`Write operations are disabled. Set REDMINE_ENABLE_WRITE=true to allow ${toolName}.`);
    }
  }

  private async request<T>(
    method: "GET" | "POST" | "PUT",
    path: string,
    body?: unknown,
    query?: Record<string, QueryValue>
  ): Promise<T> {
    const url = new URL(`${this.config.baseUrl}${path}`);

    // undefined や空文字はRedmineへ送らず、指定された検索条件だけURLに追加します。
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }

    const response = await fetch(url, {
      method,
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "X-Redmine-API-Key": this.config.apiKey
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });

    // MCP側に分かりやすいエラーを返すため、Redmineのレスポンス本文も可能な範囲で含めます。
    if (!response.ok) {
      const details = await response.text().catch(() => "");
      throw new Error(`Redmine API ${method} ${url.pathname} failed: ${response.status} ${response.statusText}${details ? ` - ${details}` : ""}`);
    }

    // Redmineの更新APIは成功時に 204 No Content を返すことがあります。
    if (response.status === 204 || response.headers.get("content-length") === "0") {
      return undefined as T;
    }

    return response.json() as Promise<T>;
  }
}
