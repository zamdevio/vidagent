// apps/cli/src/engine/agents.test.ts - pure agent inventory/selection builders.
import { describe, test, expect } from "bun:test";
import {
  AGENTS,
  parseAgentList,
  componentsForAgents,
  defaultComponentsForAgents,
  agentIdsFromComponents,
  agentInstallActions,
} from "./agents";

describe("agent inventory", () => {
  test("descriptors map to the right components, cuthol ids and MCP targets", () => {
    expect(AGENTS.opencode.componentId).toBe("opencode");
    expect(AGENTS.opencode.cutholAgentId).toBe("opencode");
    expect(AGENTS.claude.componentId).toBe("claudedriver");
    expect(AGENTS.claude.cutholAgentId).toBe("claude-code");
    expect(AGENTS.claude.mcpTarget).toBe("claude-cli");
    expect(AGENTS.codex.componentId).toBe("codexdriver");
    expect(AGENTS.codex.mcpTarget).toBe("codex-toml");
    expect(AGENTS.claude.skillsDir()).toMatch(/\.claude[/\\]skills$/);
    expect(AGENTS.codex.skillsDir()).toMatch(/\.codex[/\\]skills$/);
  });

  test("parseAgentList handles comma/space, case, duplicates and invalid", () => {
    expect(parseAgentList("Claude, codex claude")).toEqual({ agents: ["claude", "codex"], invalid: [] });
    expect(parseAgentList(["opencode", "cursor"])).toEqual({ agents: ["opencode"], invalid: ["cursor"] });
    expect(parseAgentList(undefined)).toEqual({ agents: [], invalid: [] });
  });

  test("componentsForAgents adds ocproxy for lane-B agents", () => {
    expect(componentsForAgents(["claude"])).toEqual(["ocproxy", "claudedriver"]);
    expect(componentsForAgents(["codex"])).toEqual(["ocproxy", "codexdriver"]);
    expect(componentsForAgents(["opencode"])).toEqual(["opencode"]);
    expect(componentsForAgents(["claude", "codex"])).toEqual(["ocproxy", "claudedriver", "codexdriver"]);
    expect(defaultComponentsForAgents(["opencode"])).toEqual(["node", "uv", "cuthol", "agentcut", "kinocut", "tts", "opencode"]);
  });

  test("agentIdsFromComponents reads the selected agent components", () => {
    expect(agentIdsFromComponents(["cuthol", "claudedriver", "codexdriver"])).toEqual(["claude", "codex"]);
    expect(agentIdsFromComponents(["opencode"])).toEqual(["opencode"]);
  });

  test("install actions reuse the plan (npm for claude/codex; script/npm opencode)", () => {
    const claude = agentInstallActions("claude", "linux");
    expect(claude.some((a) => a.type === "npm-install" && a.pkg === "@anthropic-ai/claude-code")).toBe(true);
    const codex = agentInstallActions("codex", "win32");
    expect(codex.some((a) => a.type === "npm-install" && a.pkg === "@openai/codex")).toBe(true);
    const oc = agentInstallActions("opencode", "linux");
    expect(oc.some((a) => a.type === "script")).toBe(true);
    const ocWin = agentInstallActions("opencode", "win32");
    expect(ocWin.some((a) => a.type === "npm-install" && a.pkg === "opencode-ai")).toBe(true);
  });
});
