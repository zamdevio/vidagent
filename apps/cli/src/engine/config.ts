// apps/cli/src/engine/config.ts - OpenCode config read/write + MCP wiring (V2 shape).
// Parity target: platforms/win32/core/lib/config.ps1. Global config only for now
// (project-local configs are OpenCode's own discovery, not ours to manage).
// Path per platform:
//   linux/mac: ~/.config/opencode/opencode.json
//   win32:     %USERPROFILE%\.config\opencode\opencode.json  (yes, .config on Windows too)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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

const V2_SERVER_IDS = ["cuthol", "agentcut", "kinocut", "yabbe"] as const;

export function readConfig(path = OPENCODE_CONFIG_PATH()): OpenCodeConfig {
  if (existsSync(path)) {
    try {
      return JSON.parse(readFileSync(path, "utf8")) as OpenCodeConfig;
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
