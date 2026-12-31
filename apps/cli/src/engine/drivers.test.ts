// apps/cli/src/engine/drivers.test.ts
import { describe, test, expect } from "bun:test";
import { claudeDriverPlan, codexDriverPlan, codexMerge, codexToml } from "./drivers";

describe("driver wiring (lane B)", () => {
  test("claude driver: anthropic env vars, token name", () => {
    const p = claudeDriverPlan(7410, "sec123");
    expect(p.tokenName).toBe("claude-studio");
    expect(p.env.ANTHROPIC_BASE_URL).toBe("http://127.0.0.1:7410");
    expect(p.env.ANTHROPIC_AUTH_TOKEN).toBe("sec123");
    expect(p.files.length).toBe(0); // claude is env-only
  });

  test("codex driver: toml shape with env_key", () => {
    const toml = codexToml(7410);
    expect(toml).toContain('model_provider = "ocproxy"');
    expect(toml).toContain('base_url = "http://127.0.0.1:7410/v1"');
    expect(toml).toContain('env_key = "OCPROXY_API_KEY"');
  });

  test("codex merge: existing tables get root keys on top, block appended", () => {
    const existing = [
      '[mcp_servers.browse]',
      'command = "browse"',
      'args = ["mcp"]',
      '',
      '[tui]',
      'screen_reader_detection_done = true',
    ].join("\n");
    const out = codexMerge(existing, 7410, "opencode-free/big-pickle");
    expect(out.indexOf('model = "opencode-free/big-pickle"')).toBe(0);
    expect(out).toContain('model_provider = "ocproxy"');
    // root model_provider must appear before the first table header
    expect(out.indexOf('model_provider = "ocproxy"')).toBeLessThan(out.indexOf("[mcp_servers.browse]"));
    expect(out).toContain("[mcp_servers.browse]");
    expect(out).toContain("[tui]");
    expect(out).toContain("[model_providers.ocproxy]");
    expect(out).toContain('base_url = "http://127.0.0.1:7410/v1"');
  });

  test("codex merge: repairs root key misplaced inside a table by old buggy write", () => {
    const buggy = [
      '[some.table]',
      'key = 1',
      '',
      '# >>> vidagent ocproxy provider >>>',
      'model_provider = "ocproxy"',
      '',
      '[model_providers.ocproxy]',
      'name = "ocproxy"',
      'base_url = "http://127.0.0.1:7410/v1"',
      'env_key = "OCPROXY_API_KEY"',
      '# <<< vidagent ocproxy provider <<<',
    ].join("\n");
    const out = codexMerge(buggy, 7410, "opencode-free/big-pickle");
    const lines = out.split("\n");
    const firstTable = lines.findIndex((l) => l.startsWith("["));
    expect(lines.slice(0, firstTable)).toContain('model_provider = "ocproxy"');
    expect(lines.slice(0, firstTable)).toContain('model = "opencode-free/big-pickle"');
    expect(out).not.toContain("key = 1\n# >>> vidagent ocproxy provider >>>\nmodel_provider");
    expect(out.match(/model_provider = "ocproxy"/g)?.length).toBe(1);
    expect(out.match(/\[model_providers\.ocproxy\]/g)?.length).toBe(1);
  });

  test("codex merge: idempotent on a wired config", () => {
    const base = 'model_provider = "openai"\n\n[tui]\nfoo = true';
    const once = codexMerge(base, 7410, "venice/gemini-4-carbon");
    const twice = codexMerge(once, 7410, "venice/gemini-4-carbon");
    expect(twice).toBe(once);
    expect(once).toContain('model_provider = "ocproxy"');
    expect(once).not.toContain('model_provider = "openai"');
    expect(once).toContain('model = "venice/gemini-4-carbon"');
  });

  test("codex driver: env token + coherent notes", () => {
    const p = codexDriverPlan(7410, "sec");
    expect(p.env.OCPROXY_API_KEY).toBe("sec");
    expect(p.tokenName).toBe("codex-studio");
    expect(p.notes.length).toBe(1);
  });
});
