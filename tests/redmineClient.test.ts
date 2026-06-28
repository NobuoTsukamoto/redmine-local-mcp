// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";

import { RedmineClient } from "../src/redmineClient.js";

const baseConfig = {
  baseUrl: "https://redmine.example.local",
  apiKey: "secret",
  enableWrite: false
};

function mockJsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      "Content-Type": "application/json"
    },
    ...init
  });
}

describe("RedmineClient", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("lists projects with API key authentication", async () => {
    const fetchMock = vi.fn().mockResolvedValue(mockJsonResponse({ projects: [] }));
    vi.stubGlobal("fetch", fetchMock);

    const client = new RedmineClient(baseConfig);
    await client.listProjects({ limit: 10, offset: 20 });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("https://redmine.example.local/projects.json?limit=10&offset=20");
    expect(init.method).toBe("GET");
    expect(init.headers).toMatchObject({
      "X-Redmine-API-Key": "secret"
    });
  });

  it("filters search results by subject or description text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        mockJsonResponse({
          issues: [
            { id: 1, subject: "Login fails" },
            { id: 2, subject: "Dashboard", description: "Login count is wrong" },
            { id: 3, subject: "Billing" }
          ]
        })
      )
    );

    const client = new RedmineClient(baseConfig);
    const result = await client.searchIssues({ text: "login" });

    expect(result.issues.map((issue) => issue.id)).toEqual([1, 2]);
  });

  it("blocks issue creation when write access is disabled", async () => {
    const client = new RedmineClient(baseConfig);

    await expect(
      client.createIssue({
        project_id: "sample",
        subject: "Investigate login error"
      })
    ).rejects.toThrow("REDMINE_ENABLE_WRITE=true");
  });

  it("creates issues when write access is enabled", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      mockJsonResponse({
        issue: {
          id: 123,
          subject: "Investigate login error"
        }
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = new RedmineClient({ ...baseConfig, enableWrite: true });
    const result = await client.createIssue({
      project_id: "sample",
      subject: "Investigate login error",
      description: "Steps to reproduce"
    });

    expect(result.issue.id).toBe(123);
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("https://redmine.example.local/issues.json");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      issue: {
        project_id: "sample",
        subject: "Investigate login error",
        description: "Steps to reproduce"
      }
    });
  });

  it("adds issue notes when write access is enabled", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const client = new RedmineClient({ ...baseConfig, enableWrite: true });
    await client.addIssueNote(123, "Started investigation.");

    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("https://redmine.example.local/issues/123.json");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({
      issue: {
        notes: "Started investigation."
      }
    });
  });

  it("includes Redmine error details when requests fail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("Forbidden", {
          status: 403,
          statusText: "Forbidden"
        })
      )
    );

    const client = new RedmineClient(baseConfig);
    await expect(client.listProjects()).rejects.toThrow(
      "Redmine API GET /projects.json failed: 403 Forbidden - Forbidden"
    );
  });
});
