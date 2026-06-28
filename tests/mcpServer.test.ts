// SPDX-License-Identifier: MIT

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { describe, expect, it } from "vitest";

describe("MCP server", () => {
  it("registers Redmine tools", async () => {
    const transport = new StdioClientTransport({
      command: "node",
      args: ["dist/index.js"],
      env: {
        ...process.env,
        REDMINE_URL: "https://redmine.example.local",
        REDMINE_API_KEY: "dummy",
        REDMINE_ENABLE_WRITE: "false"
      }
    });
    const client = new Client({ name: "test-client", version: "0.0.0" });

    try {
      await client.connect(transport);
      const tools = await client.listTools();

      expect(tools.tools.map((tool) => tool.name).sort()).toEqual([
        "add_issue_note",
        "create_issue",
        "get_issue",
        "get_my_issues",
        "list_projects",
        "search_issues"
      ]);
    } finally {
      await client.close();
    }
  });
});
