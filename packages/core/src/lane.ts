// packages/core/src/lane.ts - brain-lane detection + advice (shared by CLI + web).
// Decision 0006: lane A (opencode) / lane B (ocproxy); exactly one required.
import { join } from "node:path";
import { existsSync } from "node:fs";
import { homedir } from "node:os";

export interface LaneState {
  laneA: { installed: boolean; path: string | null };
  laneB: { installed: boolean; path: string | null; port: number };
  active: "a" | "b" | "both" | "none";
  advice: string;
}

function which(cmd: string): string | null {
  try {
    const r = Bun.spawnSync(["which", cmd], { stdout: "pipe", stderr: "pipe" });
    const out = String(r.stdout).trim();
    return r.exitCode === 0 && out ? out : null;
  } catch {
    return null;
  }
}

export function laneState(): LaneState {
  const aPath = which("opencode");
  const bPath = which("ocproxy");
  const laneA = { installed: Boolean(aPath), path: aPath };
  const laneB = { installed: Boolean(bPath), path: bPath, port: 7410 };
  const active = laneA.installed && laneB.installed ? "both" : laneA.installed ? "a" : laneB.installed ? "b" : "none";
  const advice = {
    a: "lane A active - OpenCode drives the MCPs; free-lane built in",
    b: "lane B active - ocproxy hub; mint client tokens for claude/codex in the dashboard",
    both: "both lanes active - opencode drives directly, ocproxy feeds other clients",
    none: "no brain lane - run 'vidagent install --id opencode' (lane A, free) or add ocproxy (lane B)",
  }[active];
  return { laneA, laneB, active, advice };
}

// MCP wiring state from the user's real opencode config (lane A's contract)
export function mcpWiringStatus(configPath?: string): { wired: string[]; missing: string[]; configPath: string } {
  const path = configPath ?? join(homedir(), ".config", "opencode", "opencode.json");
  const wanted = ["cuthol", "agentcut", "kinocut", "yabbe"];
  try {
    const cfg = JSON.parse(existsSync(path) ? Bun.file(path).text() as unknown as string : "{}");
    const servers = cfg.mcp?.servers ?? {};
    const wired = wanted.filter((id) => servers[id]);
    return { wired, missing: wanted.filter((id) => !servers[id]), configPath: path };
  } catch {
    return { wired: [], missing: wanted, configPath: path };
  }
}
