// apps/cli/src/engine/drivers.test.ts
import { describe, test, expect } from "bun:test";
import { claudeDriverPlan, codexDriverPlan, codexToml } from "./drivers";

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

  test("codex driver: file only when absent", () => {
    // existsSync on real ~/.codex - in test env usually absent; assert either branch is coherent
    const p = codexDriverPlan(7410, "sec");
    if (p.files.length) {
      expect(p.files[0].existed).toBe(false);
      expect(p.notes.join(" ")).toContain("wrote");
    } else {
      expect(p.notes.join(" ")).toContain("nothing to change");
    }
    expect(p.env.OCPROXY_API_KEY).toBe("sec");
  });
});
