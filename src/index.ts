#!/usr/bin/env node
// SPDX-License-Identifier: MIT

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import { loadConfig } from "./config.js";
import { RedmineClient } from "./redmineClient.js";

const config = loadConfig();
const redmine = new RedmineClient(config);

// MCPサーバー本体です。Codex/Copilotから見ると、この中に登録した tool が使える機能になります。
const server = new McpServer({
  name: "redmine-local-mcp",
  version: "0.1.0"
});

// zod は「MCPツールに渡される入力値のルール」を書くために使っています。
// 不正な値はRedmineへ送る前にMCP側で弾かれます。
const limitSchema = z.number().int().min(1).max(100).default(25);
const offsetSchema = z.number().int().min(0).default(0);
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format.");

// MCPのツール結果は content 配列で返します。JSONを文字列にしておくと、LLMが読みやすい形になります。
function asText(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(value, null, 2)
      }
    ]
  };
}

// registerTool(name, metadata, handler) の形で、MCPクライアントへ公開する機能を登録します。
server.registerTool(
  "list_projects",
  {
    title: "List Redmine Projects",
    description: "List projects visible to the configured Redmine API user.",
    inputSchema: {
      limit: limitSchema,
      offset: offsetSchema
    }
  },
  async ({ limit, offset }) => {
    const result = await redmine.listProjects({ limit, offset });
    return asText(result);
  }
);

server.registerTool(
  "search_issues",
  {
    title: "Search Redmine Issues",
    description: "Search Redmine issues by common filters. Optional text is applied client-side to subject and description.",
    inputSchema: {
      project_id: z.union([z.string(), z.number()]).optional(),
      assigned_to_id: z.union([z.string(), z.number()]).optional(),
      status_id: z.union([z.string(), z.number()]).optional(),
      tracker_id: z.union([z.string(), z.number()]).optional(),
      priority_id: z.union([z.string(), z.number()]).optional(),
      query_id: z.union([z.string(), z.number()]).optional(),
      sort: z.string().optional(),
      text: z.string().optional(),
      limit: limitSchema,
      offset: offsetSchema
    }
  },
  async (params) => {
    const result = await redmine.searchIssues(params);
    return asText(result);
  }
);

server.registerTool(
  "get_issue",
  {
    title: "Get Redmine Issue",
    description: "Get a Redmine issue by id, optionally including journals, attachments, relations, children, or watchers.",
    inputSchema: {
      id: z.number().int().positive(),
      include: z.array(z.enum(["children", "attachments", "relations", "journals", "watchers"])).optional()
    }
  },
  async ({ id, include }) => {
    const result = await redmine.getIssue(id, include);
    return asText(result);
  }
);

server.registerTool(
  "get_my_issues",
  {
    title: "Get My Redmine Issues",
    description: "Get issues assigned to the configured Redmine API user.",
    inputSchema: {
      status_id: z.union([z.literal("open"), z.literal("closed"), z.literal("*"), z.number()]).default("open"),
      project_id: z.union([z.string(), z.number()]).optional(),
      sort: z.string().default("updated_on:desc"),
      limit: limitSchema,
      offset: offsetSchema
    }
  },
  async ({ status_id, project_id, sort, limit, offset }) => {
    const result = await redmine.searchIssues({
      assigned_to_id: "me",
      status_id,
      project_id,
      sort,
      limit,
      offset
    });
    return asText(result);
  }
);

server.registerTool(
  "create_issue",
  {
    title: "Create Redmine Issue",
    description: "Create a Redmine issue. Requires REDMINE_ENABLE_WRITE=true.",
    inputSchema: {
      project_id: z.union([z.string(), z.number()]),
      subject: z.string().min(1).max(255),
      description: z.string().max(10000).optional(),
      tracker_id: z.number().int().positive().optional(),
      status_id: z.number().int().positive().optional(),
      priority_id: z.number().int().positive().optional(),
      assigned_to_id: z.number().int().positive().optional(),
      fixed_version_id: z.number().int().positive().optional(),
      parent_issue_id: z.number().int().positive().optional(),
      start_date: dateSchema.optional(),
      due_date: dateSchema.optional(),
      estimated_hours: z.number().min(0).optional(),
      done_ratio: z.number().int().min(0).max(100).optional(),
      custom_fields: z.array(z.object({
        id: z.number().int().positive(),
        value: z.union([
          z.string(),
          z.number(),
          z.boolean(),
          z.array(z.union([z.string(), z.number()]))
        ])
      })).optional()
    }
  },
  async (params) => {
    const result = await redmine.createIssue(params);
    return asText(result);
  }
);

server.registerTool(
  "add_issue_note",
  {
    title: "Add Redmine Issue Note",
    description: "Add a note/comment to a Redmine issue. Requires REDMINE_ENABLE_WRITE=true.",
    inputSchema: {
      id: z.number().int().positive(),
      notes: z.string().min(1).max(5000)
    }
  },
  async ({ id, notes }) => {
    await redmine.addIssueNote(id, notes);
    return asText({ ok: true, issue_id: id });
  }
);

// 最後にSTDIOトランスポートへ接続します。
// これにより、親プロセスのCodex/Copilotと stdin/stdout で通信します。
const transport = new StdioServerTransport();
await server.connect(transport);
