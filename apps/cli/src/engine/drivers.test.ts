// apps/cli/src/engine/drivers.test.ts
import { describe, test, expect } from "bun:test";
import { claudeDriverPlan, codexDriverPlan, codexMerge, codexToml, codexModelCatalog, codexCatalogPath, claudeModelPicker, claudeSettingsMerge, readCodexModelFrom } from "./drivers";

describe("driver wiring (lane B)", () => {
  test("claude driver: anthropic env vars, gateway model discovery, token name", () => {
    const p = claudeDriverPlan(7410, "sec123");
    expect(p.tokenName).toBe("claude-studio");
    expect(p.env.ANTHROPIC_BASE_URL).toBe("http://127.0.0.1:7410/anthropic");
    expect(p.env.ANTHROPIC_AUTH_TOKEN).toBe("sec123");
    expect(p.env.CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY).toBe("1");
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

  test("codex model catalog: upstream-prefixed slugs, required fields, unique", () => {
    const json = codexModelCatalog(["gemini-4-carbon", "gemini-4-carbon", "gemini-4-argon"], "Venice");
    const cat = JSON.parse(json) as { models: Array<Record<string, unknown>> };
    expect(cat.models.length).toBe(2);
    expect(cat.models[0].slug).toBe("Venice/gemini-4-carbon");
    expect(cat.models[0].display_name).toBe("gemini-4-carbon");
    expect(cat.models[0].visibility).toBe("list");
    expect(cat.models[0].supported_in_api).toBe(true);
    expect(cat.models[0].apply_patch_tool_type).toBe("freeform");
    expect(cat.models[1].slug).toBe("Venice/gemini-4-argon");
    expect(cat.models[1].priority).toBe(2);
    expect(codexCatalogPath()).toContain("vidagent");
    expect(codexCatalogPath()).toMatch(/codex-models\.json$/);
  });

  test("codex model catalog: multi-upstream entries keep provider names unique", () => {
    const json = codexModelCatalog(
      [{ id: "auto/coding:free", upstream: "FreeAI" }, { id: "gemini-4-carbon", upstream: "Venice" }],
      "FreeAI"
    );
    const cat = JSON.parse(json) as { models: Array<{ slug: string; display_name: string; description: string }> };
    expect(cat.models.map((m) => m.slug)).toEqual(["FreeAI/auto/coding:free", "Venice/gemini-4-carbon"]);
    expect(cat.models[0].display_name).toBe("auto/coding:free");
    expect(cat.models[1].description).toContain("Venice");
  });

  test("codex merge: model_catalog_json root key before first table", () => {
    const existing = '[mcp_servers.browse]\ncommand = "browse"';
    const out = codexMerge(existing, 7410, "Venice/gemini-4-carbon", "/home/u/.config/vidagent/codex-models.json");
    expect(out.indexOf('model_catalog_json = "/home/u/.config/vidagent/codex-models.json"')).toBeGreaterThan(0);
    expect(out.indexOf("model_catalog_json")).toBeLessThan(out.indexOf("[mcp_servers.browse]"));
    // re-wiring with a new catalog path replaces the old line, idempotently
    const out2 = codexMerge(out, 7410, "Venice/gemini-4-carbon", "/home/u/.config/vidagent/codex-models.json");
    expect(out2).toBe(out);
  });

  test("codex merge: legacy model_provider-only root gets catalog added", () => {
    const out = codexMerge('model_provider = "ocproxy"\n\n[tui]\nfoo = true', 7410, "Venice/m", "/tmp/c.json");
    expect(out).toContain('model_catalog_json = "/tmp/c.json"');
    expect(out).toContain('model = "Venice/m"');
  });

  test("claude modelPicker + settings merge: clears conflicts, preserves user keys", () => {
    const entries = [
      { id: "gemini-4-carbon", upstream: "Venice" },
      { id: "auto/coding:free", upstream: "FreeAI" },
    ];
    const picker = claudeModelPicker(entries, "Venice");
    expect(picker.replaceBuiltInOptions).toBe(true);
    expect(picker.options.map((o) => o.model)).toEqual(["gemini-4-carbon", "auto/coding:free"]);
    const existing = JSON.stringify({
      theme: "dark",
      model: "old-broken",
      modelPicker: { options: [{ model: "old", label: "old" }], replaceBuiltInOptions: false },
      env: {
        ANTHROPIC_MODEL: "broken",
        ANTHROPIC_BASE_URL: "http://old",
        NO_PROXY: "127.0.0.1",
      },
    });
    const merged = claudeSettingsMerge(existing, entries, "Venice");
    const cfg = JSON.parse(merged.content);
    expect(merged.changed).toBe(true);
    expect(cfg.theme).toBe("dark");
    expect(cfg.model).toBe("gemini-4-carbon");
    expect(cfg.modelPicker.options.length).toBe(2);
    expect(cfg.modelPicker.replaceBuiltInOptions).toBe(true);
    expect(cfg.env).toEqual({ NO_PROXY: "127.0.0.1" });
    // idempotent
    expect(claudeSettingsMerge(merged.content, entries, "Venice").changed).toBe(false);
  });

  test("claude settings merge: keeps valid user model, maps prefixed slug", () => {
    const entries = [
      { id: "gemini-4-carbon", upstream: "Venice" },
      { id: "auto/coding:free", upstream: "FreeAI" },
    ];
    const userModel = JSON.stringify({ model: "auto/coding:free" });
    expect(JSON.parse(claudeSettingsMerge(userModel, entries, "Venice").content).model).toBe("auto/coding:free");
    const prefixed = JSON.stringify({ model: "Venice/gemini-4-carbon" });
    expect(JSON.parse(claudeSettingsMerge(prefixed, entries, "Venice").content).model).toBe("gemini-4-carbon");
  });

  test("codex merge: updates provider base_url when ocproxy port changes", () => {
    const existing = 'model = "m"\nmodel_provider = "ocproxy"\n\n[model_providers.ocproxy]\nname = "ocproxy"\nbase_url = "http://127.0.0.1:7410/v1"\nenv_key = "OCPROXY_API_KEY"\n';
    const out = codexMerge(existing, 7421, "m");
    expect(out).toContain('base_url = "http://127.0.0.1:7421/v1"');
    expect(out).not.toContain("7410");
  });

  test("codex merge: no blank-line growth on repeated rewires", () => {
    const existing = 'model = "Venice/m"\nmodel_provider = "ocproxy"\nmodel_catalog_json = "/p/c.json"\n\n\n[mcp_servers.browse]\ncommand = "browse"\n';
    const once = codexMerge(existing, 7410, "Venice/m", "/p/c.json");
    const twice = codexMerge(once, 7410, "Venice/m", "/p/c.json");
    expect(twice).toBe(once);
  });

  test("codex merge: removes reasoning none that breaks providers like Venice", () => {
    const existing = 'model = "Venice/gemini-4-carbon"\nmodel_provider = "ocproxy"\nmodel_reasoning_effort = "none"\n\n[tui]\nfoo = true';
    const out = codexMerge(existing, 7410, "Venice/gemini-4-carbon");
    expect(out).not.toContain('model_reasoning_effort = "none"');
    expect(out).toContain('model = "Venice/gemini-4-carbon"');
  });

  test("readCodexModelFrom reads only root model before first table", () => {
    expect(readCodexModelFrom('model = "Venice/gemini-4-carbon"\nmodel_provider = "ocproxy"\n[tui]\nmodel = "nope"')).toBe("Venice/gemini-4-carbon");
    expect(readCodexModelFrom('[tui]\nmodel = "nope"')).toBe(null);
  });

  test("codex driver: env token + coherent notes", () => {
    const p = codexDriverPlan(7410, "sec");
    expect(p.env.OCPROXY_API_KEY).toBe("sec");
    expect(p.tokenName).toBe("codex-studio");
    expect(p.notes.length).toBe(1);
  });
});
