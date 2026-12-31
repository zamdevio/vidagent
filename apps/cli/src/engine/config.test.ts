// apps/cli/src/engine/config.test.ts - V2 wiring contract, in-memory.
import { describe, test, expect } from "bun:test";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  wireMcpServers, setProvider, mcpSpecsFor, mcpSpecFor, readConfig, backupFileName, type OpenCodeConfig,
} from "./config";

const base = (): OpenCodeConfig => ({ $schema: "https://opencode.ai/config.json" });

describe("opencode config engine", () => {
  test("wireMcpServers adds selected servers (V2 shape)", () => {
    const cfg = wireMcpServers(base(), [
      { id: "cuthol", entry: { type: "local", command: ["cuthol", "mcp"] } },
      { id: "kinocut", entry: { type: "local", command: ["uvx", "--from", "kinocut", "kino", "--mcp"] } },
    ]);
    expect(Object.keys(cfg.mcp!.servers!)).toEqual(["cuthol", "kinocut"]);
    expect(cfg.mcp!.servers!.cuthol.command).toEqual(["cuthol", "mcp"]);
  });

  test("unselected servers are dropped (rebuild semantics)", () => {
    const cfg = base();
    cfg.mcp = { servers: { cuthol: { type: "local", command: ["x"] }, yabbe: { type: "local", command: ["y"] } } };
    const out = wireMcpServers(cfg, [
      { id: "cuthol", entry: { type: "local", command: ["cuthol", "mcp"] } },
    ]);
    expect(Object.keys(out.mcp!.servers!)).toEqual(["cuthol"]); // yabbe dropped
  });

  test("V1-style stray entries (mcp.<name>) are migrated away", () => {
    const cfg = base();
    cfg.mcp = { cuthol: { type: "local", command: ["old"] } } as never;
    const out = wireMcpServers(cfg, [
      { id: "cuthol", entry: { type: "local", command: ["cuthol", "mcp"] } },
    ]);
    expect(out.mcp!.cuthol).toBeUndefined(); // V1 field gone
    expect(out.mcp!.servers!.cuthol.command).toEqual(["cuthol", "mcp"]);
  });

  test("existing unknown servers the user added survive when still selected", () => {
    const cfg = base();
    cfg.mcp = { servers: { mine: { type: "local", command: ["mine", "mcp"] } } };
    const specs = [
      { id: "cuthol", entry: { type: "local", command: ["cuthol", "mcp"] } },
      { id: "mine", entry: { type: "local", command: ["mine", "mcp"] } },
    ];
    const out = wireMcpServers(cfg, specs);
    expect(out.mcp!.servers!.mine).toBeDefined();
  });

  test("setProvider merges without clobbering siblings", () => {
    const cfg = base();
    cfg.provider = { anthropic: { apiKey: "keep-me" } };
    const out = setProvider(cfg, "http://127.0.0.1:7410/v1", "sk-test");
    expect(out.provider!.anthropic!.apiKey).toBe("keep-me");
    expect(out.provider!.openai!.baseURL).toBe("http://127.0.0.1:7410/v1");
    expect(out.provider!.openai!.apiKey).toBe("sk-test");
  });

  test("mcpSpecsFor: cuthol always, others by selection, win32 shim handling", () => {
    const sel = new Set(["agentcut", "kinocut", "yabbe"]);
    const linux = mcpSpecsFor(sel, "linux");
    expect(linux.map((s) => s.id)).toEqual(["cuthol", "agentcut", "kinocut", "yabbe"]);
    // win32 branch: falls back to cmd shim when APPDATA path is absent (linux test env)
    const win = mcpSpecsFor(new Set(), "win32");
    expect(["node", "cmd"]).toContain(win[0].entry.command[0]);
  });

  test("mcpSpecFor: Claude excludes cuthol by default, includes it for the fallback", () => {
    expect(mcpSpecFor("claude", new Set(["agentcut"]), "linux").map((s) => s.id)).toEqual(["agentcut"]);
    expect(mcpSpecFor("claude", new Set(["agentcut"]), "linux", { includeCuthol: true }).map((s) => s.id)).toEqual(["cuthol", "agentcut"]);
  });

  test("readConfig returns {} for missing file", () => {
    expect(readConfig("/nonexistent/opencode.json")).toEqual({});
  });

  test("backupFileName handles Windows and POSIX paths", () => {
    expect(backupFileName("C:\\Users\\me\\.config\\opencode\\opencode.json")).toBe("opencode.json");
    expect(backupFileName("/home/me/.config/opencode/opencode.json")).toBe("opencode.json");
  });

  test("readConfig accepts UTF-8 BOM (Windows PowerShell 5.x output)", () => {
    const dir = mkdtempSync(join(tmpdir(), "vidagent-cfg-"));
    try {
      const p = join(dir, "opencode.json");
      writeFileSync(p, "\uFEFF" + JSON.stringify({ mcp: { servers: { cuthol: { type: "local", command: ["cuthol", "mcp"] } } } }));
      expect(Object.keys(readConfig(p).mcp!.servers!)).toEqual(["cuthol"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
