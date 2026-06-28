// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";

import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("loads required Redmine configuration", () => {
    const config = loadConfig({
      REDMINE_URL: "https://redmine.example.local/",
      REDMINE_API_KEY: "secret",
      REDMINE_ENABLE_WRITE: "true"
    });

    expect(config).toEqual({
      baseUrl: "https://redmine.example.local",
      apiKey: "secret",
      enableWrite: true
    });
  });

  it("defaults write access to disabled", () => {
    const config = loadConfig({
      REDMINE_URL: "https://redmine.example.local",
      REDMINE_API_KEY: "secret"
    });

    expect(config.enableWrite).toBe(false);
  });

  it("requires REDMINE_URL", () => {
    expect(() => loadConfig({ REDMINE_API_KEY: "secret" })).toThrow("REDMINE_URL is required.");
  });

  it("requires REDMINE_API_KEY", () => {
    expect(() => loadConfig({ REDMINE_URL: "https://redmine.example.local" })).toThrow(
      "REDMINE_API_KEY is required."
    );
  });
});
