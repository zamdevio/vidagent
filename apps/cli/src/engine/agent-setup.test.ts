// apps/cli/src/engine/agent-setup.test.ts - pure MCP merge/command builders.
import { describe, test, expect } from "bun:test";
import {
  codexMcpMerge,
  CODEX_MCP_BEGIN,
  CODEX_MCP_END,
  claudeMcpAddArgs,
  claudeMcpMatches,
} from "./agent-setup";

const specs = [
  { id: "agentcut", command: ["agentcut", "mcp"] },
  { id: "kinocut", command: ["uvx", "--from", "kinocut", "kino", "--mcp"] },
  { id: "yabbe", command: ["uvx", "--from", "git+https://x", "yabbe-mcp"], env: { YABBE_URL: "http://localhost:8000" } },
];

describe("codex MCP marked block", () => {
  test("appends marked block and preserves user tables + root keys", () => {
    const existing = 'model = "Venice/m"\nmodel_provider = "ocproxy"\n\n[mcp_servers.browse]\ncommand = "browse"\nargs = ["mcp"]\n';
    const out = codexMcpMerge(existing, specs).content;
    expect(out).toContain(CODEX_MCP_BEGIN);
    expect(out).toContain(CODEX_MCP_END);
    expect(out).toContain('model = "Venice/m"');
    expect(out).toContain("[mcp_servers.browse]");
    expect(out).toContain("[mcp_servers.agentcut]");
    expect(out).toContain('command = "agentcut"');
    expect(out).toContain('command = "uvx"\nargs = ["--from", "kinocut", "kino", "--mcp"]');
    expect(out).toContain('env = { YABBE_URL = "http://localhost:8000" }');
  });

  test("idempotent on re-run", () => {
    const once = codexMcpMerge("[mcp_servers.browse]\ncommand = \"browse\"\n", specs).content;
    const twice = codexMcpMerge(once, specs).content;
    expect(twice).toBe(once);
  });

  test("skips cuthol (owned by cuthol setup) and user-defined server tables", () => {
    const existing = '[mcp_servers.cuthol]\ncommand = "node"\nargs = ["mcp"]\n\n[mcp_servers.agentcut]\ncommand = "custom"\nargs = []\n';
    const r = codexMcpMerge(existing, [{ id: "cuthol", command: ["cuthol", "mcp"] }, ...specs]);
    expect(r.skipped).toContain("cuthol");
    expect(r.skipped).toContain("agentcut");
    expect(r.content.match(/\[mcp_servers\.agentcut\]/g)?.length).toBe(1);
    expect(r.content).toContain('command = "custom"');
    expect(r.content).toContain("[mcp_servers.kinocut]");
    expect(r.content).toContain("[mcp_servers.cuthol]");
  });

  test("removing all specs strips our old block only", () => {
    const once = codexMcpMerge("[mcp_servers.browse]\ncommand = \"browse\"\n", specs).content;
    const out = codexMcpMerge(once, []).content;
    expect(out).not.toContain(CODEX_MCP_BEGIN);
    expect(out).toContain("[mcp_servers.browse]");
  });
});

describe("claude MCP CLI args/matching", () => {
  test("add args include scope, env and -- separator", () => {
    const args = claudeMcpAddArgs({ id: "yabbe", command: ["uvx", "--from", "x", "yabbe-mcp"], env: { YABBE_URL: "http://localhost:8000" } });
    expect(args).toEqual(["mcp", "add", "--scope", "user", "yabbe", "-e", "YABBE_URL=http://localhost:8000", "--", "uvx", "--from", "x", "yabbe-mcp"]);
  });

  test("matches existing entry only when command/args/env are equal", () => {
    const spec = { id: "agentcut", command: ["agentcut", "mcp"] };
    expect(claudeMcpMatches({ type: "stdio", command: "agentcut", args: ["mcp"], env: {} }, spec)).toBe(true);
    expect(claudeMcpMatches({ type: "stdio", command: "agentcut", args: ["other"], env: {} }, spec)).toBe(false);
    expect(claudeMcpMatches(undefined, spec)).toBe(false);
  });
});
