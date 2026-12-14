import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAuthEnv, hasApiAuth } from "./AuthPreflight";

describe("hasApiAuth", () => {
  it("accepts an API key, a gateway token or a cloud provider", () => {
    expect(hasApiAuth({ ANTHROPIC_API_KEY: "k" })).toBe(true);
    expect(hasApiAuth({ ANTHROPIC_AUTH_TOKEN: "t" })).toBe(true);
    expect(hasApiAuth({ CLAUDE_CODE_USE_BEDROCK: "1" })).toBe(true);
    expect(hasApiAuth({ CLAUDE_CODE_USE_VERTEX: "true" })).toBe(true);
  });

  it("rejects an env with only a subscription OAuth token", () => {
    expect(hasApiAuth({ CLAUDE_CODE_OAUTH_TOKEN: "o" })).toBe(false);
    expect(hasApiAuth({})).toBe(false);
  });
});

describe("buildAuthEnv", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("injects the saved key and drops the subscription token", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("CLAUDE_CODE_OAUTH_TOKEN", "o");
    const r = await buildAuthEnv("/nonexistent", "saved-key");
    expect(r.env.ANTHROPIC_API_KEY).toBe("saved-key");
    expect(r.env.CLAUDE_CODE_OAUTH_TOKEN).toBeUndefined();
    expect(r.hasApiAuth).toBe(true);
  });

  it("reports missing API auth instead of falling back to a login", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "");
    vi.stubEnv("CLAUDE_CODE_OAUTH_TOKEN", "o");
    const r = await buildAuthEnv("/nonexistent");
    expect(r.hasApiAuth).toBe(false);
    expect(r.env.CLAUDE_CODE_OAUTH_TOKEN).toBeUndefined();
  });
});
