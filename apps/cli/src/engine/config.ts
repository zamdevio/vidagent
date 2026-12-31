// apps/cli/src/engine/config.ts - OpenCode config read/write + MCP wiring (V2 shape).
// Cross-platform: managed config at the platform-aware dir.
// (project-local configs are OpenCode's own discovery, not ours to manage).
// Path per platform:
//   linux/mac: ~/.config/opencode/opencode.json
//   win32:     %USERPROFILE%\.config\opencode\opencode.json  (yes, .config on Windows too)
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, cpSync, renameSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";

export interface McpServerEntry {
  type: "local";
  command: string[];
  environment?: Record<string, string>;
  cwd?: string;
}

export interface OpenCodeConfig {
  $schema?: string;
  provider?: {
    [provider: string]: { baseURL?: string; apiKey?: string; [k: string]: unknown };
  };
  mcp?: { servers?: Record<string, McpServerEntry> };
  [k: string]: unknown;
}

export interface OcProxyWire {
  url: string;
  key: string;
}

export const OPENCODE_CONFIG_DIR = () => join(homedir(), ".config", "opencode");
export const OPENCODE_CONFIG_PATH = () => join(OPENCODE_CONFIG_DIR(), "opencode.json");

// ── vidagent's OWN managed namespace (never the user's app configs) ─────────
// Platform-aware (ocproxy parity): XDG on linux, Library on mac, APPDATA on win32.
export function MANAGED_DIR(): string {
  switch (process.platform) {
    case "darwin":
      return join(homedir(), "Library", "Application Support", "vidagent");
    case "win32":
      return join(process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"), "vidagent");
    default:
      return join(process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "vidagent");
  }
}

// migrate a legacy ~/.config/vidagent install to the platform dir (one-time)
export function migrateManagedDir(): void {
  const legacy = join(homedir(), ".config", "vidagent");
  const target = MANAGED_DIR();
  if (process.platform === "linux" || !existsSync(legacy) || target === legacy) return;
  if (existsSync(target)) return; // already migrated / populated
  try {
    mkdirSync(target, { recursive: true });
    for (const name of ["config.json", "env.sh", "env.fish"]) {
      const from = join(legacy, name);
      if (existsSync(from)) copyFileSync(from, join(target, name));
    }
    for (const d of ["backups"]) {
      const from = join(legacy, d);
      if (existsSync(from)) cpSync(from, join(target, d), { recursive: true });
    }
    // legacy dir renamed (not deleted) so nothing is lost silently
    renameSync(legacy, `${legacy}.migrated`);
  } catch {}
}

// the shell whose rc/profile we manage activation hints for
export function userShell(): string {
  if (process.platform === "win32") return process.env.SHELL ?? "powershell";
  return process.env.SHELL ?? "sh";
}
export const MANAGED_CONFIG = () => join(MANAGED_DIR(), "config.json");
export const BACKUPS_DIR = () => join(MANAGED_DIR(), "backups");

export interface ManagedConfig {
  version?: string;
  lane?: string;
  drivers?: { claude?: { tokenName?: string }; codex?: { tokenName?: string } };
  managedEnv?: Record<string, string>;
  [k: string]: unknown;
}

export function readManaged(): ManagedConfig {
  try {
    return JSON.parse(readFileSync(MANAGED_CONFIG(), "utf8")) as ManagedConfig;
  } catch {
    return {};
  }
}

export function writeManaged(cfg: ManagedConfig): void {
  mkdirSync(MANAGED_DIR(), { recursive: true });
  writeFileSync(MANAGED_CONFIG(), JSON.stringify(cfg, null, 2) + "\n");
}

export function setManagedEnv(env: Record<string, string>): void {
  const cfg = readManaged();
  cfg.managedEnv = { ...(cfg.managedEnv ?? {}), ...env };
  writeManaged(cfg);
}

export function unsetManagedEnv(keys: string[]): void {
  const cfg = readManaged();
  for (const k of keys) delete cfg.managedEnv?.[k];
  writeManaged(cfg);
}

// ── safe writes to USER app configs: backup -> write -> validate -> rollback ──
const V2_SERVER_IDS = ["cuthol", "agentcut", "kinocut", "yabbe"] as const;

export function readConfig(path = OPENCODE_CONFIG_PATH()): OpenCodeConfig {
  if (existsSync(path)) {
    try {
      // Windows PowerShell 5.x writes UTF-8 with BOM; strip it before parsing.
      return JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, "")) as OpenCodeConfig;
    } catch {
      // corrupt config -> treat as empty; we never silently delete user data
      console.error("[vidagent] [warn] existing opencode.json is not valid JSON - it will be replaced (a .bak is kept)");
      try {
        writeFileSync(path + ".bak", readFileSync(path));
      } catch {}
    }
  }
  return {};
}

export function writeConfig(cfg: OpenCodeConfig, path = OPENCODE_CONFIG_PATH()): void {
  mkdirSync(dirname(path), { recursive: true });
  cfg.$schema = cfg.$schema ?? "https://opencode.ai/config.json";
  writeFileSync(path, JSON.stringify(cfg, null, 2) + "\n");
}

export function backupFileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

/**
 * Safe write for USER app configs (opencode): timestamped backup -> write ->
 * JSON-validate -> auto-rollback on failure. Never corrupts user originals.
 * Only for JSON configs (opencode); ocproxy is CLI-managed, codex is TOML-marked.
 */
export function writeUserConfigSafely(
  cfg: OpenCodeConfig,
  path = OPENCODE_CONFIG_PATH()
): { ok: boolean; backup?: string; rolledBack?: boolean } {
  const existed = existsSync(path);
  const backupPath = existed
    ? join(BACKUPS_DIR(), `${backupFileName(path)}.${new Date().toISOString().replace(/[:.]/g, "-")}`)
    : undefined;
  let previous: string | null = null;
  if (existed) {
    previous = readFileSync(path, "utf8");
    mkdirSync(BACKUPS_DIR(), { recursive: true });
    writeFileSync(backupPath!, previous);
  }
  try {
    cfg.$schema = cfg.$schema ?? "https://opencode.ai/config.json";
    const out = JSON.stringify(cfg, null, 2) + "\n";
    // validate our own output BEFORE touching the user's file
    JSON.parse(out);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, out);
    return { ok: true, backup: backupPath };
  } catch (e) {
    if (previous !== null) {
      writeFileSync(path, previous); // rollback
      return { ok: false, rolledBack: true };
    }
    throw e;
  }
}

// cuthol must spawn via node + absolute path (cmd shims are unreliable on win32)
export function cutholMcpCommand(platform: string): string[] {
  if (platform === "win32") {
    const bin = join(process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"),
      "npm", "node_modules", "cuthol", "dist", "mcp_bin.js");
    if (existsSync(bin)) return ["node", bin];
    return ["cmd", "/c", "cuthol", "mcp"];
  }
  return ["cuthol", "mcp"];
}

export function mcpSpecsFor(
  selected: Set<string>,
  platform: string
): Array<{ id: string; entry: McpServerEntry }> {
  const specs: Array<{ id: string; entry: McpServerEntry }> = [];
  // cuthol is core: always wired when present in selection (or all-install)
  specs.push({ id: "cuthol", entry: { type: "local", command: cutholMcpCommand(platform) } });
  if (selected.has("agentcut"))
    specs.push({
      id: "agentcut",
      entry: { type: "local", command: platform === "win32" ? ["cmd", "/c", "agentcut", "mcp"] : ["agentcut", "mcp"] },
    });
  if (selected.has("kinocut"))
    specs.push({
      id: "kinocut",
      entry: { type: "local", command: ["uvx", "--from", "kinocut", "kino", "--mcp"] },
    });
  if (selected.has("yabbe"))
    specs.push({
      id: "yabbe",
      entry: {
        type: "local",
        command: ["uvx", "--from", "git+https://github.com/natyavidhan/yabbe-mcp", "yabbe-mcp"],
        environment: { YABBE_URL: "http://localhost:8000" },
      },
    });
  return specs;
}

export type McpClient = "opencode" | "claude" | "codex";

/** Per-client MCP specs: OpenCode owns cuthol too; Claude/Codex get cuthol
 * from `cuthol setup --agent`, so vidagent only registers agentcut/kinocut/yabbe. */
export function mcpSpecFor(
  client: McpClient,
  selected: Set<string>,
  platform: string,
  opts: { includeCuthol?: boolean } = {}
): Array<{ id: string; entry: McpServerEntry }> {
  const specs = mcpSpecsFor(selected, platform);
  if (client === "opencode") return specs;
  return specs.filter((s) => s.id !== "cuthol" || opts.includeCuthol === true);
}

/**
 * V2 MCP wiring: REBUILD mcp.servers with exactly the kept specs.
 * Rebuild (not mutate) because PS5.1-era Remove() taught us JSON-derived objects bite;
 * also drops V1-style stray entries (mcp.<name>) and unselected servers in one pass.
 */
export function wireMcpServers(
  cfg: OpenCodeConfig,
  specs: Array<{ id: string; entry: McpServerEntry }>
): OpenCodeConfig {
  cfg.mcp = cfg.mcp ?? {};
  const keptIds = new Set(specs.map((s) => s.id));
  const old = (cfg.mcp.servers ?? {}) as Record<string, McpServerEntry>;
  const servers: Record<string, McpServerEntry> = {};
  for (const [id, entry] of Object.entries(old)) {
    if (keptIds.has(id)) servers[id] = entry;
  }
  for (const { id, entry } of specs) servers[id] = entry;
  cfg.mcp.servers = servers;
  // drop V1-style direct entries (mcp.<name> for known ids)
  for (const id of V2_SERVER_IDS) delete (cfg.mcp as Record<string, unknown>)[id];
  return cfg;
}

export function setProvider(cfg: OpenCodeConfig, baseURL: string, apiKey?: string): OpenCodeConfig {
  cfg.provider = cfg.provider ?? {};
  cfg.provider.openai = { ...(cfg.provider.openai ?? {}), baseURL };
  if (apiKey) cfg.provider.openai.apiKey = apiKey;
  return cfg;
}

export async function probeProvider(url: string, key?: string): Promise<boolean> {
  try {
    const r = await fetch(url.replace(/\/$/, "") + "/models", {
      headers: key ? { Authorization: `Bearer ${key}` } : undefined,
      signal: AbortSignal.timeout(8000),
    });
    return r.ok;
  } catch {
    return false;
  }
}

// ── cross-shell env activation (sh/bash/zsh · fish · win32 setx · macOS) ─────
// Canonical store = managedEnv in config.json; env.sh/env.fish are GENERATED.
// macOS note: shells get env.sh sourced; GUI-launched apps need launchctl setenv
// (printed as a hint, not auto-run).

export function envShPath(): string {
  return join(MANAGED_DIR(), "env.sh");
}
export function envFishPath(): string {
  return join(MANAGED_DIR(), "env.fish");
}

function shBody(env: Record<string, string>): string {
  return [
    "# generated by vidagent — driver env (do not edit; managed in config.json)",
    ...Object.entries(env).map(([k, v]) => `export ${k}=${JSON.stringify(v)}`),
    "",
  ].join("\n");
}

function fishBody(env: Record<string, string>): string {
  return [
    "# generated by vidagent — driver env (do not edit; managed in config.json)",
    ...Object.entries(env).map(([k, v]) => `set -gx ${k} ${JSON.stringify(v)}`),
    "",
  ].join("\n");
}

/** write env.sh + env.fish from managedEnv; win32 additionally uses setx (persistent). */
export function activateShellEnv(
  env: Record<string, string>,
  opts: { win32Setx?: boolean } = {}
): { sh: string; fish: string | null; setxCount: number; rcUpdated: string | null; hints: string[] } {
  mkdirSync(MANAGED_DIR(), { recursive: true });
  writeFileSync(envShPath(), shBody(env));

  let setxCount = 0;
  const hints: string[] = [];
  let fish: string | null = null;
  let rcUpdated: string | null = null;

  if (process.platform === "win32") {
    if (opts.win32Setx) {
      for (const [k, v] of Object.entries(env)) {
        try {
          const p = Bun.spawnSync(["setx", k, v], { stdout: "pipe", stderr: "pipe" });
          if (p.exitCode === 0) setxCount++;
        } catch {}
      }
      hints.push("open a NEW terminal - setx made the vars persistent");
    } else {
      hints.push("win32 persistent env needs --yes (setx)");
    }
  } else {
    // POSIX: env.sh covers sh/bash/zsh via the rc source line; fish gets its own
    // file only when fish is actually present/respected
    const shell = userShell();
    const hasFishRc = existsSync(join(homedir(), ".config", "fish", "config.fish"));
    if (shell.includes("fish") || hasFishRc) {
      writeFileSync(envFishPath(), fishBody(env));
      fish = envFishPath();
      ensureFishSource();
      hints.push("fish: env.fish sourced from config.fish");
    }
    rcUpdated = ensureRcSource();
    if (rcUpdated) hints.push(`${shell}: sourced from ${rcUpdated}`);
    else hints.push(`${shell}: env.sh already sourced`);
  }

  return { sh: envShPath(), fish, setxCount, rcUpdated, hints };
}

const RC_MARK = "# >>> vidagent driver env >>>";
const RC_MARK_END = "# <<< vidagent driver env <<<";

function ensureRcSource(): string | null {
  const sourceLine = `. "${envShPath()}"`;
  // darwin: .zshrc is the default shell since Catalina; linux: .bashrc; win32: setx handles env
  const candidates = process.platform === "darwin"
    ? ["~/.zshrc", "~/.profile"]
    : ["~/.bashrc", "~/.zshrc", "~/.profile", "~/.shrc"];
  for (const rc of candidates) {
    const rcPath = rc.replace("~", homedir());
    if (!existsSync(rcPath)) continue;
    const content = readFileSync(rcPath, "utf8");
    if (content.includes(RC_MARK) || content.includes(envShPath())) continue;
    writeFileSync(rcPath, `${content.trimEnd()}\n\n${RC_MARK}\n${sourceLine}\n${RC_MARK_END}\n`);
    return rcPath;
  }
  return null;
}

/** fish: source env.fish from ~/.config/fish/config.fish (idempotent, marker). */
export function ensureFishSource(): string | null {
  const fishConfig = join(homedir(), ".config", "fish", "config.fish");
  const sourceLine = `source "${envFishPath()}"`;
  const mark = "# vidagent driver env";
  if (!existsSync(fishConfig)) return null;
  const content = readFileSync(fishConfig, "utf8");
  if (content.includes(mark) || content.includes(envFishPath())) return null;
  writeFileSync(fishConfig, `${content.trimEnd()}\n\n${mark}\n${sourceLine}\n`);
  return fishConfig;
}

export async function probeProvider(url: string, key?: string): Promise<boolean> {
  try {
    const r = await fetch(url.replace(/\/$/, "") + "/models", {
      headers: key ? { Authorization: `Bearer ${key}` } : undefined,
      signal: AbortSignal.timeout(8000),
    });
    return r.ok;
  } catch {
    return false;
  }
}
