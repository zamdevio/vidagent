// apps/cli/src/engine/agents.ts - single source of supported agent clients.
// Order per agent: ensure CLI -> home dir -> skills -> MCP -> model/provider wire.
import { existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadManifest } from "../../../../packages/manifest/src/index";
import { buildInstallPlan, type Platform } from "./plan";
import { runAction } from "./runner";
import { detectPM } from "./pm";
import { askConfirm, isTTY, msg } from "../ui";

export type AgentId = "opencode" | "claude" | "codex";
export const AGENT_IDS: AgentId[] = ["opencode", "claude", "codex"];

export interface AgentDescriptor {
  id: AgentId;
  label: string;
  bin: string;
  componentId: string;
  /** id accepted by `cuthol setup --agent` */
  cutholAgentId: string;
  homeDir: () => string;
  skillsDir: () => string;
  mcpTarget: "opencode-config" | "claude-cli" | "codex-toml";
}

function opencodeConfigDir(): string {
  return join(process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "opencode");
}

export const AGENTS: Record<AgentId, AgentDescriptor> = {
  opencode: {
    id: "opencode",
    label: "OpenCode CLI",
    bin: "opencode",
    componentId: "opencode",
    cutholAgentId: "opencode",
    homeDir: opencodeConfigDir,
    skillsDir: () => join(opencodeConfigDir(), "skills"),
    mcpTarget: "opencode-config",
  },
  claude: {
    id: "claude",
    label: "Claude Code",
    bin: "claude",
    componentId: "claudedriver",
    cutholAgentId: "claude-code",
    homeDir: () => join(homedir(), ".claude"),
    skillsDir: () => join(homedir(), ".claude", "skills"),
    mcpTarget: "claude-cli",
  },
  codex: {
    id: "codex",
    label: "Codex CLI",
    bin: "codex",
    componentId: "codexdriver",
    cutholAgentId: "codex",
    homeDir: () => join(homedir(), ".codex"),
    skillsDir: () => join(homedir(), ".codex", "skills"),
    mcpTarget: "codex-toml",
  },
};

export function isAgentId(v: string): v is AgentId {
  return (AGENT_IDS as string[]).includes(v);
}

/** Parse --agents values (comma/space separated, repeatable). */
export function parseAgentList(raw: string | string[] | undefined): { agents: AgentId[]; invalid: string[] } {
  const parts = (Array.isArray(raw) ? raw : raw ? [raw] : [])
    .flatMap((v) => v.split(/[,\s]+/))
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  const agents: AgentId[] = [];
  const invalid: string[] = [];
  for (const p of parts) {
    if (isAgentId(p)) {
      if (!agents.includes(p)) agents.push(p);
    } else if (!invalid.includes(p)) invalid.push(p);
  }
  return { agents, invalid };
}

/** Manifest component ids needed for the selected agent clients. */
export function componentsForAgents(agents: AgentId[]): string[] {
  const out: string[] = [];
  const add = (id: string) => { if (!out.includes(id)) out.push(id); };
  for (const a of agents) {
    if (a === "opencode") add("opencode");
    if (a === "claude") { add("ocproxy"); add("claudedriver"); }
    if (a === "codex") { add("ocproxy"); add("codexdriver"); }
  }
  return out;
}

/** Base stack for an explicit --agents selection when no lane preset was chosen. */
export function defaultComponentsForAgents(agents: AgentId[]): string[] {
  return [
    "node", "uv", "cuthol", "agentcut", "kinocut", "tts",
    ...componentsForAgents(agents),
  ];
}

export function agentIdsFromComponents(ids: string[]): AgentId[] {
  const out: AgentId[] = [];
  if (ids.includes("opencode")) out.push("opencode");
  if (ids.includes("claudedriver")) out.push("claude");
  if (ids.includes("codexdriver")) out.push("codex");
  return out;
}

export interface AgentProbe {
  present: boolean;
  path?: string;
  version?: string;
}

export function probeAgent(id: AgentId): AgentProbe {
  const d = AGENTS[id];
  const path = Bun.which(d.bin);
  if (!path) return { present: false };
  try {
    const r = Bun.spawnSync([d.bin, "--version"], { stdout: "pipe", stderr: "pipe" });
    const out = `${String(r.stdout)}${String(r.stderr)}`.replace(/node:internal[\s\S]*$/m, "").trim();
    const m = out.match(/(\d+\.\d+\.\d+)/);
    return { present: true, path, version: m ? m[1] : out.split("\n")[0]?.slice(0, 40) || "?" };
  } catch {
    return { present: true, path };
  }
}

export function ensureAgentHome(id: AgentId): string {
  const dir = AGENTS[id].homeDir();
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function agentInstallActions(id: AgentId, platform: Platform): ReturnType<typeof buildInstallPlan>["steps"][number]["actions"] {
  const d = AGENTS[id];
  const plan = buildInstallPlan(loadManifest(), { platform, selected: [d.componentId] });
  return plan.steps.find((s) => s.id === d.componentId)?.actions ?? [];
}

export async function ensureAgent(
  id: AgentId,
  opts: { yes?: boolean } = {}
): Promise<{ ok: boolean; installed?: boolean; path?: string; error?: string }> {
  const d = AGENTS[id];
  const found = probeAgent(id);
  if (found.present) {
    ensureAgentHome(id);
    return { ok: true, installed: false, path: found.path };
  }
  if (!opts.yes) {
    if (!isTTY()) {
      return {
        ok: false,
        error: `${d.bin} is not installed - run: vidagent install --id ${d.componentId} --yes`,
      };
    }
    const go = await askConfirm(`${d.bin} not found - install ${d.label} now?`);
    if (!go) return { ok: false, error: "cancelled" };
  }
  const platform: Platform = process.platform === "darwin" ? "darwin" : process.platform === "win32" ? "win32" : "linux";
  const actions = agentInstallActions(id, platform);
  if (!actions.length) {
    return { ok: false, error: `no portable installer for ${d.label} (${d.componentId})` };
  }
  const pm = detectPM();
  msg.info(`installing ${d.label}...`);
  for (const action of actions) {
    const r = await runAction(action, { pm });
    if (!r.ok) return { ok: false, error: `${d.label} install failed: ${r.output.split("\n").slice(-1)[0]?.slice(0, 120)}` };
  }
  const after = probeAgent(id);
  if (!after.present) {
    return { ok: false, error: `${d.bin} still not found on PATH after install - open a new terminal and retry` };
  }
  ensureAgentHome(id);
  return { ok: true, installed: true, path: after.path };
}

export function agentSkillsPath(id: AgentId): string {
  return AGENTS[id].skillsDir();
}

export function agentHomeExists(id: AgentId): boolean {
  return existsSync(AGENTS[id].homeDir());
}
